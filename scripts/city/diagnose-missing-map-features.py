"""Witness missing published keys against the exact pinned native snapshot."""
import argparse
from collections import Counter, defaultdict
import csv
import hashlib
import json
import os
from pathlib import Path
import tempfile

import osmium

TAGS = {'name', 'highway', 'construction', 'proposed', 'access', 'motor_vehicle', 'vehicle', 'foot',
        'layer', 'bridge', 'tunnel', 'oneway', 'building', 'landuse', 'natural', 'water', 'amenity', 'leisure', 'type', 'source:date'}


def sha(file):
    with Path(file).open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def references(row):
    number = int(row['published_id'])
    if row['layer'] in ('road', 'waterway'):
        return [('way', number)]
    area = ('relation' if number % 2 else 'way', number//2)
    return [('node', number), area] if row['layer'] in ('poi', 'place') else [area]


def classification(layer, found):
    if not found:
        return 'absent-from-examined-pinned-native-keys'
    if layer in ('poi', 'place'):
        return 'legacy-point-native-lineage-unresolved'
    tags = found[0]['tags']
    if layer == 'road':
        if tags.get('highway') in ('construction', 'proposed', 'raceway'):
            return 'native-highway-tag-excluded-from-playable-road-layer'
        return 'native-highway-still-tagged-needs-geometry-review' if tags.get('highway') else 'native-highway-tag-absent'
    if layer == 'building':
        return 'native-building-still-tagged-needs-area-review' if tags.get('building') not in (None, 'no') else 'native-building-tag-absent-or-no'
    return 'native-tags-or-area-extraction-needs-review'


def diagnose(comparison, changes, pin_file, source, details):
    inputs = {'comparison': comparison, 'changes': changes, 'sourcePin': pin_file, 'nativeSource': source, 'recipe': Path(__file__)}
    hashes = {key: sha(file) for key, file in inputs.items()}
    report, pin = json.loads(comparison.read_text()), json.loads(pin_file.read_text())
    if hashes['nativeSource'] != pin['sha256'] or report['candidateSourceSha256'] != pin['sha256'] or hashes['changes'] != report['detailsSha256'] or 'latest' in pin['url']:
        raise ValueError('Native source, comparison, details and dated pin must agree')
    with changes.open() as file:
        missing = [row for row in csv.DictReader(file) if row['status'] == 'missing-published-id']
    if len(missing) > 100000:
        raise ValueError('Missing-feature review exceeds bounded batch; split the source scope')
    wanted = {reference for row in missing for reference in references(row)}
    objects, ways = {}, {}

    class Native(osmium.SimpleHandler):
        def retain(self, kind, value):
            key = kind, value.id
            if key not in wanted:
                return None
            item = {'type': kind, 'id': value.id, 'version': value.version,
                    'tags': {tag.k: tag.v for tag in value.tags if tag.k in TAGS}}
            objects[key] = item
            return item

        def node(self, value):
            item = self.retain('node', value)
            if item is not None and value.location.valid():
                item['bounds'] = [value.location.lon, value.location.lat, value.location.lon, value.location.lat]

        def way(self, value):
            item = self.retain('way', value)
            if item is not None:
                refs = [node.ref for node in value.nodes]
                ways[value.id] = refs
                item['nodeCount'], item['closed'] = len(refs), len(refs) > 1 and refs[0] == refs[-1]

        def relation(self, value):
            item = self.retain('relation', value)
            if item is not None:
                item['memberCount'] = len(value.members)

    if wanted:
        Native().apply_file(str(source), filters=[osmium.filter.IdFilter({number for _, number in wanted})])
    node_ids = {node for refs in ways.values() for node in refs}
    locations = {}

    class Locations(osmium.SimpleHandler):
        def node(self, value):
            if value.id in node_ids and value.location.valid():
                locations[value.id] = [value.location.lon, value.location.lat]

    if node_ids:
        Locations().apply_file(str(source), filters=[osmium.filter.EntityFilter(osmium.osm.NODE), osmium.filter.IdFilter(node_ids)])
    for way, refs in ways.items():
        item = objects['way', way]
        if refs and all(node in locations for node in refs):
            coords = [locations[node] for node in refs]
            item['bounds'] = [min(p[0] for p in coords), min(p[1] for p in coords), max(p[0] for p in coords), max(p[1] for p in coords)]
        else:
            item['geometryGap'] = 'Native node references incomplete; no approximate bounds substituted.'
    counts, tag_counts, examples = defaultdict(Counter), defaultdict(Counter), defaultdict(list)
    fields = ['layer', 'published_id', 'status', 'examined_native_keys', 'found_native_objects', 'legacy_bounds']
    with details.open('w', newline='') as file:
        writer = csv.DictWriter(file, fields, lineterminator='\n'); writer.writeheader()
        for row in missing:
            refs = references(row)
            found = [objects[key] for key in refs if key in objects]
            status = classification(row['layer'], found)
            counts[row['layer']][status] += 1
            for item in found:
                if item['tags'].get('highway'):
                    tag_counts[row['layer']][item['tags']['highway']] += 1
            writer.writerow({'layer': row['layer'], 'published_id': row['published_id'], 'status': status,
                             'examined_native_keys': '|'.join(f'{kind}:{number}' for kind, number in refs),
                             'found_native_objects': json.dumps(found, separators=(',', ':')), 'legacy_bounds': row['active_clipped_bounds']})
            key = row['layer']+':'+status
            if len(examples[key]) < 8:
                examples[key].append({'publishedId': int(row['published_id']), 'examinedNativeKeys': [f'{kind}:{number}' for kind, number in refs], 'found': found})
    for key, file in inputs.items():
        if sha(file) != hashes[key]:
            raise ValueError('Missing-feature diagnostic inputs changed: '+key)
    return {'schemaVersion': 1, 'status': 'missing-source-keys-witnessed-not-disposed', 'mapActivationAccepted': False,
            'candidateSourceSha256': pin['sha256'], 'dataThrough': pin['providerDataThrough'], 'inputSha256': hashes,
            'missingRecordsExamined': len(missing), 'nativeKeysExamined': len(wanted), 'nativeObjectsFound': len(objects),
            'nativeNodeReferencesExamined': len(node_ids), 'statusCounts': {key: dict(value) for key, value in counts.items()},
            'foundHighwayTagCounts': {key: dict(value) for key, value in tag_counts.items()}, 'examples': dict(examples),
            'detailsSha256': sha(details),
            'limitations': ['Snapshot absence is not evidence of demolition or a current closed street.',
                            'Legacy point aliases are probes, not proof of their historical native lineage.',
                            'Source construction/proposed/raceway tags require distinct representation and route rules, not a normal public drivable road.',
                            'Still-tagged missing areas require geometry/topology/extraction review; do not copy old geometry as current.',
                            'No source, selector, authored model, terrain or saved life was changed.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('comparison', 'changes', 'source-pin', 'source', 'output', 'details'):
        parser.add_argument('--'+name, type=Path, required=True)
    args = parser.parse_args()
    outputs = {args.output.resolve(), args.details.resolve()}
    inputs = {getattr(args, key).resolve() for key in ('comparison', 'changes', 'source_pin', 'source')}
    root = Path(__file__).resolve().parents[2]
    if len(outputs) != 2 or outputs & inputs or any(file.is_relative_to(root/'public') or file.is_relative_to(root/'scripts') for file in outputs):
        raise ValueError('Diagnostic outputs cannot replace inputs or each other')
    for file in outputs:
        file.parent.mkdir(parents=True, exist_ok=True)
    temporary_details, temporary_output = None, None
    lock = Path(str(args.output)+'.lock')
    with lock.open('x') as source:
        source.write(str(os.getpid()))
    try:
        with tempfile.NamedTemporaryFile(dir=args.details.parent, delete=False) as file:
            temporary_details = Path(file.name)
        result = diagnose(args.comparison, args.changes, args.source_pin, args.source, temporary_details)
        result['detailsFile'] = str(args.details)
        with tempfile.NamedTemporaryFile(mode='w', dir=args.output.parent, delete=False) as file:
            temporary_output = Path(file.name); json.dump(result, file, indent=2); file.write('\n')
        os.replace(temporary_details, args.details); os.replace(temporary_output, args.output)
        print(json.dumps({'status': result['status'], 'statusCounts': result['statusCounts'], 'mapActivationAccepted': False}))
    finally:
        for file in (temporary_details, temporary_output, lock):
            if file and file.exists():
                file.unlink()


if __name__ == '__main__':
    main()
