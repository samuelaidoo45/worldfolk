"""Find geometry near missing legacy IDs without asserting replacement identity."""
import argparse
from collections import Counter, defaultdict
import csv
import gzip
import hashlib
import json
import math
import os
from pathlib import Path
import tempfile

from shapely.affinity import affine_transform
from shapely.geometry import box, shape
from shapely.strtree import STRtree
from shapely.ops import unary_union
from json_layers import JsonStream

MATCH_LIMIT = 256


def sha(file):
    with Path(file).open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def geometry_bounds(geometry):
    if geometry['type'] == 'GeometryCollection':
        parts = [geometry_bounds(g) for g in geometry['geometries']]
        return [min(b[0] for b in parts), min(b[1] for b in parts), max(b[2] for b in parts), max(b[3] for b in parts)]
    bounds, stack = [math.inf, math.inf, -math.inf, -math.inf], [geometry['coordinates']]
    while stack:
        item = stack.pop()
        if item and isinstance(item[0], (int, float)):
            x, y = item[:2]
            bounds = [min(bounds[0], x), min(bounds[1], y), max(bounds[2], x), max(bounds[3], y)]
        else:
            stack.extend(item)
    if not all(math.isfinite(v) for v in bounds):
        raise ValueError('Empty/invalid candidate bounds')
    return bounds


def coverage_band(value):
    return 'at-least-99-percent-overlap' if value >= .99 else '95-to-99-percent-overlap' if value >= .95 else '50-to-95-percent-overlap' if value >= .5 else 'less-than-50-percent-overlap' if value > 0 else 'no-overlap'


def find(active, candidate, comparison_file, changes, details):
    report = json.loads(comparison_file.read_text())
    inputs = {'comparison': comparison_file, 'changes': changes, 'candidateLayers': candidate/'layers.json',
              'candidateMetadata': candidate/'source.json', 'recipe': Path(__file__), 'decoder': Path(__file__).with_name('json_layers.py')}
    hashes = {key: sha(file) for key, file in inputs.items()}
    if hashes['changes'] != report['detailsSha256'] or hashes['candidateLayers'] != report['inputSha256']['candidateLayers'] or hashes['candidateMetadata'] != report['inputSha256']['candidateMetadata']:
        raise ValueError('Spatial review inputs do not match the completed comparison')
    with changes.open() as file:
        wanted = {(row['layer'], int(row['published_id'])) for row in csv.DictReader(file) if row['status'] == 'missing-published-id' and row['layer'] not in ('poi', 'place')}
    if len(wanted) > 10000:
        raise ValueError('Spatial review exceeds bounded 10000-target batch')
    bounds = report['comparisonBounds']
    cx, cy = (bounds[0]+bounds[2])/2, (bounds[1]+bounds[3])/2
    sx, sy = 111320*math.cos(math.radians(cy)), 111320
    matrix = [sx, 0, 0, sy, -cx*sx, -cy*sy]
    window = box(*bounds)
    targets, per_layer = [], defaultdict(list)
    for name, expected in report['sourceArchivesSha256'].items():
        file = active/name
        if Path(name).name != name or sha(file) != expected:
            raise ValueError('Legacy archive path/hash differs from the comparison')
        layer = name.split('-')[1]
        with gzip.open(file, 'rt') as source:
            collection = json.load(source)
        if len(collection['features']) > 50000:
            raise ValueError('Legacy archive exceeds bounded chunk limit')
        for feature in collection['features']:
            if (layer, feature['id']) not in wanted:
                continue
            g = shape(feature['geometry']).intersection(window)
            if g.is_empty or not g.is_valid:
                raise ValueError('Missing legacy target has empty/invalid geometry')
            metric = affine_transform(g, matrix)
            index = len(targets)
            targets.append({'layer': layer, 'id': feature['id'], 'geometry': metric, 'properties': feature['properties'], 'pieces': [], 'matches': [], 'overflow': False})
            per_layer[layer].append(index)
    if len(targets) != len(wanted):
        raise ValueError('Missing target IDs are absent or duplicated in legacy archives')
    trees = {layer: STRtree([targets[i]['geometry'].buffer(2 if layer in ('road', 'waterway') else 0).envelope for i in ids]) for layer, ids in per_layer.items()}
    shaped, scanned = 0, 0
    with inputs['candidateLayers'].open() as source:
        decoder = JsonStream(source)
        for layer, feature in decoder.features():
            scanned += 1
            if layer not in trees:
                continue
            w, s, e, n = geometry_bounds(feature['geometry'])
            nearby = trees[layer].query(box((w-cx)*sx, (s-cy)*sy, (e-cx)*sx, (n-cy)*sy))
            if not len(nearby):
                continue
            current = affine_transform(shape(feature['geometry']), matrix)
            if current.is_empty or not current.is_valid:
                raise ValueError('Invalid candidate geometry in successor review')
            shaped += 1
            p = feature['properties']
            for hit in nearby:
                target = targets[per_layer[layer][int(hit)]]
                if len(target['matches']) >= MATCH_LIMIT:
                    target['overflow'] = True
                    continue
                if layer == 'road' and any(target['properties'].get(key, 0 if key == 'layer' else 'none') != p.get(key, 0 if key == 'layer' else 'none') for key in ('structure', 'layer')):
                    continue  # A crossing bridge is not a replacement ground street.
                line = layer in ('road', 'waterway')
                piece = target['geometry'].intersection(current.buffer(2) if line else current)
                amount = piece.length if line else piece.area
                total = target['geometry'].length if line else target['geometry'].area
                if amount <= 0 or total <= 0:
                    continue
                target['pieces'].append(piece)
                target['matches'].append({'publishedId': feature['id'], 'osmType': p.get('osm_type'), 'osmId': p.get('osm_id'), 'class': p.get('class'),
                                          'accountingScope': p.get('accounting_scope'), 'targetOverlapFraction': min(1, amount/total)})
    counts, examples = defaultdict(Counter), defaultdict(list)
    with details.open('w', newline='') as file:
        fields = ['layer', 'legacy_published_id', 'coverage_band', 'target_overlap_fraction', 'candidate_count', 'candidate_limit_reached', 'top_native_candidates']
        writer = csv.DictWriter(file, fields, lineterminator='\n'); writer.writeheader()
        for target in targets:
            line = target['layer'] in ('road', 'waterway')
            total = target['geometry'].length if line else target['geometry'].area
            merged = unary_union(target['pieces']) if target['pieces'] else None
            fraction = min(1, (merged.length if line else merged.area)/total) if merged is not None and total > 0 else 0
            band = coverage_band(fraction)
            counts[target['layer']][band] += 1
            top = sorted(target['matches'], key=lambda value: -value['targetOverlapFraction'])[:8]
            for item in top:
                item['targetOverlapFraction'] = round(item['targetOverlapFraction'], 6)
            writer.writerow({'layer': target['layer'], 'legacy_published_id': target['id'], 'coverage_band': band, 'target_overlap_fraction': round(fraction, 6),
                             'candidate_count': len(target['matches']), 'candidate_limit_reached': target['overflow'], 'top_native_candidates': json.dumps(top, separators=(',', ':'))})
            key = target['layer']+':'+band
            if len(examples[key]) < 6:
                examples[key].append({'legacyPublishedId': target['id'], 'targetOverlapFraction': round(fraction, 6), 'candidates': top, 'candidateLimitReached': target['overflow']})
    for key, file in inputs.items():
        if sha(file) != hashes[key]:
            raise ValueError('Spatial review inputs changed: '+key)
    for name, expected in report['sourceArchivesSha256'].items():
        if sha(active/name) != expected:
            raise ValueError('Legacy source changed during spatial review')
    return {'schemaVersion': 1, 'status': 'spatial-successor-candidates-not-identity-or-route-acceptance', 'mapActivationAccepted': False,
            'candidateSourceSha256': report['candidateSourceSha256'], 'inputSha256': hashes, 'reviewedTargets': len(targets),
            'candidateRecordsScanned': scanned, 'candidateGeometriesShaped': shaped, 'coverageCounts': {key: dict(value) for key, value in counts.items()},
            'lineToleranceMetres': 2, 'areaToleranceMetres': 0, 'metricApproximation': {'longitudeScaleMetres': sx, 'latitudeScaleMetres': sy, 'origin': [cx, cy]},
            'maxCandidatesPerTarget': MATCH_LIMIT, 'targetsAtCandidateLimit': sum(t['overflow'] for t in targets), 'candidateDecoderPeakCharacters': decoder.peak_buffer_chars,
            'examples': dict(examples), 'detailsSha256': sha(details),
            'limitations': ['Overlap nominates review candidates; it does not prove identical real-world objects or native lineage.',
                            'Road coverage uses approximate local metric coordinates and a 2 m tolerance; it does not prove legal access, connectivity, direction or vehicle clearance.',
                            'Road structures/layers must agree; crossing bridges do not count as ground road coverage.',
                            'Area coverage can combine split/new footprints and says nothing about facades, interiors, height or current photographs.',
                            'A truncated candidate set gives a lower-bound overlap; zero overlap is not demolition evidence.',
                            'No source geometry, save, selector or terrain was changed.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('active', 'candidate', 'comparison', 'changes', 'output', 'details'):
        parser.add_argument('--'+name, type=Path, required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    outputs = {args.output.resolve(), args.details.resolve()}
    if len(outputs) != 2 or any(file.is_relative_to(args.active.resolve()) or file.is_relative_to(args.candidate.resolve()) or file.is_relative_to(root/'public') or file.is_relative_to(root/'scripts') or file in (args.comparison.resolve(), args.changes.resolve()) for file in outputs):
        raise ValueError('Spatial review outputs cannot overwrite sources or each other')
    for file in outputs:
        file.parent.mkdir(parents=True, exist_ok=True)
    lock = Path(str(args.output)+'.lock')
    with lock.open('x') as file:
        file.write(str(os.getpid()))
    temporary_details, temporary_output = None, None
    try:
        with tempfile.NamedTemporaryFile(dir=args.details.parent, delete=False) as file:
            temporary_details = Path(file.name)
        result = find(args.active, args.candidate, args.comparison, args.changes, temporary_details)
        result['detailsFile'] = str(args.details)
        with tempfile.NamedTemporaryFile(mode='w', dir=args.output.parent, delete=False) as file:
            temporary_output = Path(file.name); json.dump(result, file, indent=2); file.write('\n')
        os.replace(temporary_details, args.details); os.replace(temporary_output, args.output)
        print(json.dumps({'status': result['status'], 'coverageCounts': result['coverageCounts'], 'targetsAtCandidateLimit': result['targetsAtCandidateLimit'], 'mapActivationAccepted': False}))
    finally:
        for file in (temporary_details, temporary_output, lock):
            if file and file.exists():
                file.unlink()


if __name__ == '__main__':
    main()
