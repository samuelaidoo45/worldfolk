"""Compare authored source ownership before a staged map can replace active geography.

Streams the candidate layer arrays; never loads the regional document into RAM.
This audits data compatibility, not current visual accuracy or city acceptance.
"""
import argparse
import collections
import gzip
import hashlib
import json
import math
from pathlib import Path
import sys


from json_layers import JsonStream


def canonical_ring(ring):
    points = []
    for p in ring:
        if len(p) != 2 or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in p):
            raise ValueError('Invalid source coordinate')
        point = tuple(p)
        if not points or point != points[-1]:
            points.append(point)
    if len(points) < 4 or points[0] != points[-1]:
        raise ValueError('Invalid or unclosed source ring')
    points.pop()
    # Winding, start vertex and polygon order do not change a footprint.
    choices = []
    for sequence in [points, list(reversed(points))]:
        smallest = min(sequence)
        for i, point in enumerate(sequence):
            if point == smallest:
                choices.append(tuple(sequence[i:] + sequence[:i]))
    return min(choices)


def canonical_geometry(geometry):
    kind = geometry['type']
    if kind not in ['Polygon', 'MultiPolygon']:
        raise ValueError('A claimed building must be a polygon')
    polygons = [geometry['coordinates']] if kind == 'Polygon' else geometry['coordinates']
    return tuple(sorted((canonical_ring(p[0]), tuple(sorted(canonical_ring(r) for r in p[1:]))) for p in polygons))


def digest(value):
    def numeric(v):
        if isinstance(v, float) and v.is_integer():
            return int(v)
        if isinstance(v, dict):
            return {key: numeric(item) for key, item in v.items()}
        if isinstance(v, (list, tuple)):
            return [numeric(item) for item in v]
        return v
    return hashlib.sha256(json.dumps(numeric(value), separators=(',', ':'), sort_keys=True).encode()).hexdigest()


def physical_properties(feature):
    p = feature.get('properties', {})
    return {key: p.get(key, '') for key in ['height', 'min_height', 'class', 'roof:shape', 'roof:height', 'roof:direction', 'building:levels', 'building:material', 'building:colour', 'roof:colour']}


def validate_native_identity(layer, feature):
    p = feature.get('properties', {})
    if layer == 'water' and feature.get('id') == 0 and p.get('class') == 'ocean':
        return 'synthetic-ocean'
    kind, native_id = p.get('osm_type'), p.get('osm_id')
    if kind not in ['node', 'way', 'relation'] or type(native_id) is not int or native_id <= 0:
        raise ValueError('Missing native identity in ' + layer + ':' + str(feature.get('id')))
    area = layer in ['building', 'landuse', 'water', 'surface'] or layer in ['poi', 'place'] and kind != 'node'
    if area and kind == 'node':
        raise ValueError('An area cannot use a node identity')
    expected = native_id * 2 + (kind == 'relation') if area else native_id
    if feature.get('id') != expected:
        raise ValueError('Native/published ID mismatch in ' + layer + ':' + str(feature.get('id')))
    return 'validated'


def property_changes(old, new):
    changes = []
    for key in physical_properties({}):
        a = {digest(f.get('properties', {}).get(key, '')): f.get('properties', {}).get(key, '') for f in old}
        b = {digest(f.get('properties', {}).get(key, '')): f.get('properties', {}).get(key, '') for f in new}
        if a.keys() != b.keys():
            changes.append({'property': key, 'active': list(a.values()), 'candidate': list(b.values()),
                            'kind': 'newly-retained-tag' if all(key not in f.get('properties', {}) for f in old) else 'value-changed'})
    return changes


def compare_sources(owners, active, candidate):
    rows = []
    for source_id in sorted({str(i) for site in owners for i in site['sourceIds']}, key=int):
        old, new = active.get(source_id, []), candidate.get(source_id, [])
        old_buildings = [f for layer, f in old if layer == 'building']
        new_buildings = [f for layer, f in new if layer == 'building']
        sites = [site['id'] for site in owners if source_id in map(str, site['sourceIds'])]
        changed_properties = property_changes(old_buildings, new_buildings) if old_buildings and new_buildings else []
        if not old_buildings:
            status = 'not-an-active-building'
        elif not new_buildings:
            status = 'missing-candidate-building'
        elif {digest(canonical_geometry(f['geometry'])) for f in old_buildings} != {digest(canonical_geometry(f['geometry'])) for f in new_buildings}:
            status = 'geometry-changed'
        elif changed_properties:
            status = 'enriched-physical-tags' if all(c['kind'] == 'newly-retained-tag' for c in changed_properties) else 'physical-tags-changed'
        else:
            status = 'source-compatible'
        # Published area IDs use osmium's area encoding. They are not raw way
        # IDs, and must remain stable until an explicit versioned migration.
        encoded = int(source_id)
        rows.append({'featureId': source_id, 'sites': sites, 'status': status,
                     'activeLayers': sorted({layer for layer, _ in old}),
                     'candidateLayers': sorted({layer for layer, _ in new}),
                     'activeBuildingRecords': len(old_buildings), 'candidateBuildingRecords': len(new_buildings),
                     'physicalTagChanges': changed_properties,
                     'osmReference': None if not old_buildings else {'type': 'relation' if encoded % 2 else 'way', 'id': encoded // 2, 'derivedFrom': 'osmium area ID'},
                     'activeGeometrySha256': sorted({digest(canonical_geometry(f['geometry'])) for f in old_buildings}),
                     'candidateGeometrySha256': sorted({digest(canonical_geometry(f['geometry'])) for f in new_buildings})})
    counts = dict(collections.Counter(row['status'] for row in rows))
    return {'sourceStatusCounts': counts, 'sources': rows, 'siteCount': len(owners),
            'uniqueClaimedSourceIds': len(rows), 'sitesWithoutClaimedSourceIds': [s['id'] for s in owners if not s['sourceIds']],
            'sharedSourceClaims': [{'featureId': r['featureId'], 'sites': r['sites']} for r in rows if len(r['sites']) > 1],
            'authoredGeometryCompatible': not any(r['status'] in ['missing-candidate-building', 'geometry-changed'] for r in rows),
            'authoredPackageReviewRequired': any(r['status'] != 'source-compatible' for r in rows),
            'mapActivationAccepted': False,
            'remainingGates': ['Review non-building/unknown claims and shared ownership', 'Reconcile changed/missing geometry and tags with place packages', 'Offshore water and cross-boundary road connector audit', 'Official district/locality reconciliation', 'Versioned graph/search/tile activation, saved-location and actual gameplay/device verification'],
            'identityNote': 'Keep published feature IDs. Building/area IDs use osmium area.id (2 × native ID plus 1 for relations); road/node IDs use their own native namespaces. Derived native references are lineage, not new ownership.',
            'limitations': ['Compatible means these claimed source polygons/tags match; it does not accept their models or current appearance.', 'This comparison does not prove all unclaimed regional features, coastlines, routing, private access, references, terrain or city completeness.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--candidate', default='.cache/city-production/accra-20261022-connected-candidate')
    parser.add_argument('--active', default='public/maps/accra-v1')
    parser.add_argument('--source-pin', default='docs/realism/map-source-candidate.json')
    parser.add_argument('--output', default='docs/realism/regional-map-compatibility.json')
    args = parser.parse_args()
    metadata = json.loads((Path(args.candidate) / 'source.json').read_text())
    source_pin = json.loads(Path(args.source_pin).read_text())
    if metadata['sha256'] != source_pin['sha256'] or metadata['source'] != source_pin['url']:
        raise ValueError('Candidate provenance differs from the pinned source; regenerate with the exact --source-url')
    owners = json.load(sys.stdin)
    wanted = {str(i) for site in owners for i in site['sourceIds']}
    active, candidate = collections.defaultdict(list), collections.defaultdict(list)
    source_hashes, counts, identities = {}, collections.Counter(), collections.Counter()
    for path in sorted(Path(args.active).glob('source-*.geojson.gz')):
        layer = path.name[len('source-'):].rsplit('-', 1)[0]
        raw = path.read_bytes()
        source_hashes[str(path)] = hashlib.sha256(raw).hexdigest()
        for feature in json.loads(gzip.decompress(raw))['features']:
            if str(feature['id']) in wanted:
                active[str(feature['id'])].append((layer, feature))
    layers_file = Path(args.candidate) / 'layers.json'
    with layers_file.open() as source:
        decoder = JsonStream(source)
        for layer, feature in decoder.features():
            counts[layer] += 1
            if metadata.get('native_identity_properties'):
                identities[validate_native_identity(layer, feature)] += 1
            if str(feature['id']) in wanted:
                candidate[str(feature['id'])].append((layer, feature))
    with layers_file.open('rb') as source:
        source_hashes[str(layers_file)] = hashlib.file_digest(source, 'sha256').hexdigest()
    report = compare_sources(owners, active, candidate)
    report.update({'schemaVersion': 1, 'status': 'audit-only-not-activated', 'candidateSource': metadata,
                   'sourceDataThrough': source_pin['providerDataThrough'],
                   'candidateFeatureCounts': dict(counts), 'sourceHashes': source_hashes,
                   'nativeIdentityValidation': dict(identities) if identities else 'unavailable-in-legacy-candidate',
                   'ownershipSha256': digest(owners), 'decoderPeakBufferCharacters': decoder.peak_buffer_chars})
    Path(args.output).write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({key: report[key] for key in ['siteCount', 'uniqueClaimedSourceIds', 'sourceStatusCounts', 'authoredGeometryCompatible', 'mapActivationAccepted', 'decoderPeakBufferCharacters']}))


if __name__ == '__main__':
    main()
