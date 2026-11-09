"""Compare every released source record with a pinned candidate, without activation.

SQLite holds signatures on disk; source geometry is read in bounded chunks. Raw
snapshot/extractor differences are not a survey, demolition evidence or approval.
"""
import argparse
from collections import Counter, defaultdict
import csv
import gzip
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import resource
import sqlite3
import sys
import tempfile

from shapely.geometry import box, mapping, shape
from json_layers import JsonStream

spec = importlib.util.spec_from_file_location('city_ownership_audit', Path(__file__).with_name('audit-map-candidate.py'))
ownership = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ownership)
canonical_geometry, digest, validate_native_identity = ownership.canonical_geometry, ownership.digest, ownership.validate_native_identity


FIELDS = {
    'building': ['height', 'min_height', 'class', 'name', 'amenity', 'shop', 'religion'],
    'road': ['class', 'name', 'surface', 'oneway', 'structure', 'layer'],
    'landuse': ['class', 'name'], 'water': ['class', 'name'],
    'waterway': ['class', 'name'], 'poi': ['name', 'class', 'type'],
    'place': ['name', 'class', 'type'],
}
LAYERS = set(FIELDS) | {'vegetation', 'surface'}
META = {'osm_type', 'osm_id', 'accounting_scope', 'coverage_scope'}


def sha(file):
    with Path(file).open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def signature(geometry, window):
    g = shape(geometry)
    if not g.is_valid:
        raise ValueError('Invalid source geometry; do not silently repair during comparison')
    # Compare both snapshots within the same old gameplay envelope. Connector
    # extensions outside that envelope cannot alone make an old road look moved.
    if not window.covers(g):
        g = g.intersection(window)
    if g.is_empty:
        return None, None, None
    data = mapping(g)
    kind, coords = data['type'], data.get('coordinates')
    if kind in ('Polygon', 'MultiPolygon'):
        normalized = canonical_geometry(data)
        direction = None
    elif kind in ('LineString', 'MultiLineString'):
        lines = [coords] if kind == 'LineString' else coords
        directed = sorted(tuple(tuple(p) for p in line) for line in lines)
        normalized = sorted(min(line, tuple(reversed(line))) for line in directed)
        direction = bytes.fromhex(digest(directed))
    elif kind == 'Point':
        normalized, direction = tuple(coords), None
    elif kind == 'GeometryCollection':
        # A clipping touch may produce a point plus line. Keep all components;
        # never drop a small remnant just to make the comparison look compatible.
        normalized = sorted(json.dumps(v, sort_keys=True) for v in data['geometries'])
        direction = bytes.fromhex(digest(data))
    else:
        raise ValueError('Unsupported comparison geometry: '+kind)
    return bytes.fromhex(digest(normalized)), direction, list(g.bounds)


def properties(layer, feature):
    p = feature.get('properties', {})
    return {key: p.get(key) for key in FIELDS.get(layer, [])}


def archives(active, names):
    for name in names:
        layer = name.split('-')[1]
        with gzip.open(active/name, 'rt') as source:
            collection = json.load(source)
        if collection.get('type') != 'FeatureCollection' or len(collection['features']) > 50000:
            raise ValueError('Legacy source chunk is invalid or exceeds 50000 records')
        for feature in collection['features']:
            if feature.get('type') != 'Feature' or type(feature.get('id')) is not int:
                raise ValueError('Invalid legacy feature identity')
            if set(feature.get('properties', {})) - set(FIELDS[layer]):
                raise ValueError('Unexpected legacy property; extend the comparison contract: '+layer)
            yield layer, feature


def compare(active, candidate, pin_file, details):
    inputs = {'activeManifest': active/'manifest.json', 'activeDownloads': active/'downloads.json',
              'candidateMetadata': candidate/'source.json', 'candidateLayers': candidate/'layers.json',
              'sourcePin': pin_file, 'comparisonRecipe': Path(__file__),
              'geometryRecipe': Path(__file__).with_name('audit-map-candidate.py'),
              'decoderRecipe': Path(__file__).with_name('json_layers.py')}
    hashes = {key: sha(file) for key, file in inputs.items()}
    manifest = json.loads(inputs['activeManifest'].read_text())
    metadata = json.loads(inputs['candidateMetadata'].read_text())
    pin = json.loads(pin_file.read_text())
    if metadata['sha256'] != pin['sha256'] or metadata['source'] != pin['url'] or 'latest' in pin['url']:
        raise ValueError('Candidate does not match the exact dated source pin')
    names = json.loads(inputs['activeDownloads'].read_text())
    if len(set(names)) != len(names):
        raise ValueError('Duplicate archive names')
    for name in names:
        if not isinstance(name, str) or Path(name).name != name or not name.startswith('source-') or not name.endswith('.geojson.gz') or name.split('-')[1] not in FIELDS:
            raise ValueError('Unexpected legacy source archive path')
    archive_hashes = {name: sha(active/name) for name in names}
    bounds = manifest['bounds']
    if len(bounds) != 4 or not all(type(v) in (int, float) and math.isfinite(v) for v in bounds) or bounds[0] >= bounds[2] or bounds[1] >= bounds[3]:
        raise ValueError('Invalid legacy comparison envelope')
    window = box(*bounds)
    counts, candidate_counts, scopes = Counter(), Counter(), defaultdict(Counter)
    statuses, examples, added_keys = defaultdict(Counter), defaultdict(list), defaultdict(Counter)
    property_changes, orientation_changes = defaultdict(Counter), Counter()
    details_count, sqlite_bytes = 0, 0
    with tempfile.TemporaryDirectory(prefix='worldfolk-map-comparison-') as scratch:
        db_file = Path(scratch)/'signatures.sqlite'
        db = sqlite3.connect(db_file)
        try:
            db.executescript('''PRAGMA page_size=4096; PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;
              PRAGMA temp_store=FILE; PRAGMA cache_size=-8192; PRAGMA max_page_count=131072;
              CREATE TABLE legacy(layer TEXT, id INTEGER, records INTEGER NOT NULL, PRIMARY KEY(layer,id)) WITHOUT ROWID;
              CREATE TABLE candidate(layer TEXT, id INTEGER, native TEXT, geometry BLOB, direction BLOB, properties TEXT, bounds TEXT, scope TEXT);
              CREATE INDEX candidate_identity ON candidate(layer,id);''')
            for layer, f in archives(active, names):
                counts[layer] += 1
                db.execute('INSERT INTO legacy VALUES(?,?,1) ON CONFLICT(layer,id) DO UPDATE SET records=records+1', (layer, f['id']))
            db.commit()
            with inputs['candidateLayers'].open() as source:
                decoder = JsonStream(source)
                for layer, f in decoder.features():
                    if layer not in LAYERS:
                        raise ValueError('Unexpected candidate layer: '+layer)
                    validate_native_identity(layer, f)
                    p = f['properties']
                    candidate_counts[layer] += 1
                    scopes[layer][p.get('accounting_scope', 'unclassified')] += 1
                    added_keys[layer].update(key for key, value in p.items() if key not in META and key not in FIELDS.get(layer, []) and value not in ('', None, 0))
                    geom, direction, clipped_bounds = signature(f['geometry'], window)
                    db.execute('INSERT INTO candidate VALUES(?,?,?,?,?,?,?,?)',
                               (layer, f['id'], f"{p.get('osm_type')}:{p.get('osm_id')}", geom, direction,
                                json.dumps(properties(layer, f), sort_keys=True, separators=(',', ':')),
                                json.dumps(clipped_bounds), p.get('accounting_scope', 'unclassified')))
            db.commit()
            if metadata.get('accountingCounts') is not None and {key: dict(value) for key, value in scopes.items()} != metadata['accountingCounts']:
                raise ValueError('Streamed candidate accounting differs from its source metadata')
            fields = ['layer', 'published_id', 'status', 'active_records_for_id', 'candidate_records_for_id',
                      'candidate_native_ids', 'changed_legacy_fields', 'line_orientation_changed', 'legacy_native_namespace',
                      'active_clipped_bounds', 'candidate_clipped_bounds']
            with details.open('w', newline='') as output:
                writer = csv.DictWriter(output, fields, lineterminator='\n'); writer.writeheader()
                for layer, f in archives(active, names):
                    old_count = db.execute('SELECT records FROM legacy WHERE layer=? AND id=?', (layer, f['id'])).fetchone()[0]
                    matches = db.execute('SELECT native,geometry,direction,properties,bounds FROM candidate WHERE layer=? AND id=? LIMIT 65', (layer, f['id'])).fetchall()
                    if len(matches) > 64:
                        raise ValueError('Candidate identity multiplicity exceeds bounded review limit')
                    geom, direction, old_bounds = signature(f['geometry'], window)
                    changes, reversed_line = [], False
                    if old_count != 1:
                        status = 'ambiguous-legacy-published-id'
                    elif not matches:
                        status = 'missing-published-id'
                    elif len(matches) != 1:
                        status = 'ambiguous-candidate-published-id'
                    else:
                        new = matches[0]
                        old_props, new_props = properties(layer, f), json.loads(new[3])
                        changes = [key for key in old_props if digest(old_props[key]) != digest(new_props[key])]
                        same_geometry = geom == new[1]
                        reversed_line = same_geometry and direction != new[2]
                        status = 'geometry-and-properties-differ' if not same_geometry and changes else 'geometry-differs' if not same_geometry else 'legacy-properties-differ' if changes else 'line-orientation-differs' if reversed_line else 'legacy-baseline-compatible'
                        property_changes[layer].update(changes)
                        orientation_changes[layer] += reversed_line
                    statuses[layer][status] += 1
                    # Legacy point labels lack a native namespace, even when only
                    # one candidate currently has the same numeric published ID.
                    namespace = 'unresolved-point-namespace' if layer in ('poi', 'place') else 'encoded-area' if layer in ('building', 'landuse', 'water') else 'native-way'
                    if status != 'legacy-baseline-compatible' or namespace == 'unresolved-point-namespace':
                        row = {'layer': layer, 'published_id': f['id'], 'status': status,
                               'active_records_for_id': old_count, 'candidate_records_for_id': len(matches),
                               'candidate_native_ids': '|'.join(m[0] for m in matches), 'changed_legacy_fields': '|'.join(changes),
                               'line_orientation_changed': reversed_line, 'legacy_native_namespace': namespace,
                               'active_clipped_bounds': json.dumps(old_bounds), 'candidate_clipped_bounds': '|'.join(m[4] for m in matches)}
                        writer.writerow(row); details_count += 1
                        key = layer+':'+status
                        if len(examples[key]) < 6:
                            examples[key].append({'publishedId': f['id'], 'name': f.get('properties', {}).get('name', ''),
                                                  'candidateNativeIds': [m[0] for m in matches], 'changedFields': changes, 'bounds': old_bounds})
            additions = [dict(zip(['layer', 'accountingScope', 'withinLegacyEnvelope', 'records'], row)) for row in db.execute('''
              SELECT c.layer,c.scope,c.geometry IS NOT NULL,count(*) FROM candidate c
              LEFT JOIN legacy l ON l.layer=c.layer AND l.id=c.id WHERE l.id IS NULL
              GROUP BY c.layer,c.scope,c.geometry IS NOT NULL ORDER BY c.layer,c.scope''')]
            duplicate_old = {layer: count for layer, count in db.execute('SELECT layer,count(*) FROM legacy WHERE records>1 GROUP BY layer')}
            duplicate_new = {layer: count for layer, count in db.execute('SELECT layer,count(*) FROM (SELECT layer,id FROM candidate GROUP BY layer,id HAVING count(*)>1) GROUP BY layer')}
            sqlite_bytes = db_file.stat().st_size
        finally:
            db.close()
    for name, expected in archive_hashes.items():
        if sha(active/name) != expected:
            raise ValueError('Legacy source changed during comparison')
    for key, file in inputs.items():
        if sha(file) != hashes[key]:
            raise ValueError('Comparison inputs or recipe changed during audit: '+key)
    peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * (1 if sys.platform == 'darwin' else 1024)
    return {'schemaVersion': 1, 'status': 'source-differences-classified-not-accepted', 'mapActivationAccepted': False,
            'activeSourceSha256': manifest['sourceSha256'], 'candidateSourceSha256': pin['sha256'], 'candidateDataThrough': pin['providerDataThrough'],
            'comparisonBounds': bounds, 'geometryComparison': 'Both snapshots clipped to legacy envelope; exact normalized contours/holes, no tolerance rounding. Line orientation tracked separately.',
            'activeRecordCounts': dict(counts), 'candidateRecordCounts': dict(candidate_counts),
            'legacyStatusCounts': {key: dict(value) for key, value in statuses.items()},
            'changedLegacyFields': {key: dict(value) for key, value in property_changes.items()},
            'lineOrientationChangeCounts': dict(orientation_changes), 'additionalCandidateFields': {key: dict(value) for key, value in added_keys.items()},
            'candidateRecordsWithNoLegacyPublishedKey': additions, 'duplicateLegacyPublishedKeys': duplicate_old,
            'duplicateCandidatePublishedKeys': duplicate_new, 'legacyPointNamespaceUnresolvedRecords': counts['poi']+counts['place'],
            'inputSha256': hashes, 'sourceArchivesSha256': archive_hashes,
            'examples': dict(examples), 'detailRows': details_count, 'detailsSha256': sha(details),
            'boundedResources': {'legacyChunkLimit': 50000, 'candidateDecoderPeakCharacters': decoder.peak_buffer_chars,
                                 'sqliteCacheBytes': 8*1024*1024, 'sqlitePageLimit': 131072, 'sqliteBytes': sqlite_bytes, 'processPeakRssBytes': peak},
            'limitations': ['Published-key matches are not photographic or gameplay acceptance.', 'A missing ID is not demolition evidence; retain explicit dispositions.',
                            'Point-label numeric IDs lack legacy native namespace evidence.', 'Surface/default/tag differences may reflect extractor changes, not physical works.',
                            'Native routing edge/coast witness and authored ownership audits remain separate.', 'No saved profile, runtime selector, source asset or terrain was changed.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('active', 'candidate', 'source-pin', 'output', 'details'):
        parser.add_argument('--'+key, type=Path, required=True)
    args = parser.parse_args()
    targets = [args.output.resolve(), args.details.resolve()]
    root = Path(__file__).resolve().parents[2]
    if targets[0] == targets[1] or any(target.is_relative_to(args.active.resolve()) or target.is_relative_to(args.candidate.resolve()) or target.is_relative_to(root/'public') or target.is_relative_to(root/'scripts') or target == args.source_pin.resolve() for target in targets):
        raise ValueError('Comparison outputs cannot overwrite source geography or each other')
    for target in targets:
        target.parent.mkdir(parents=True, exist_ok=True)
    lock = Path(str(args.output)+'.lock')
    with lock.open('x') as source:
        source.write(str(os.getpid()))
    temporary_details, temporary_output = None, None
    try:
        with tempfile.NamedTemporaryFile(dir=args.details.parent, delete=False) as source:
            temporary_details = Path(source.name)
        result = compare(args.active, args.candidate, args.source_pin, temporary_details)
        result['detailsFile'] = str(args.details)
        with tempfile.NamedTemporaryFile(mode='w', dir=args.output.parent, delete=False) as source:
            temporary_output = Path(source.name)
            json.dump(result, source, indent=2); source.write('\n')
        os.replace(temporary_details, args.details)
        os.replace(temporary_output, args.output)
        print(json.dumps({'status': result['status'], 'legacyStatusCounts': result['legacyStatusCounts'], 'boundedResources': result['boundedResources'], 'mapActivationAccepted': False}))
    finally:
        for file in [temporary_details, temporary_output, lock]:
            if file and file.exists():
                file.unlink()


if __name__ == '__main__':
    main()
