"""Bind public saved-life catalogue references to pinned source evidence.

No player database/input, network, migration, ownership grant or map activation.
The complete source audit is produced separately; this verifies its fingerprints
and compares the runtime home contours, named aliases and explicit native IDs.
"""
import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import os
import tempfile
import subprocess

spec = importlib.util.spec_from_file_location('source_audit', Path(__file__).with_name('audit-map-candidate.py'))
source_audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(source_audit)


def sha(file):
    with Path(file).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def read(file, limit=8 * 1024 * 1024):
    if Path(file).stat().st_size > limit:
        raise ValueError('Public reference input exceeds the byte budget')
    return json.loads(Path(file).read_bytes())


def require(condition, message):
    if not condition:
        raise ValueError(message)


def grid_id(row):
    # Match Math.round, including negative half ties, in existing grid aliases.
    return 'g_' + str(math.floor(row['lng'] * 10000 + .5)) + '_' + str(math.floor(row['lat'] * 10000 + .5))


def footprint_clearance(position, ring):
    require(len(position) == 2 and len(ring) >= 4 and ring[0] == ring[-1]
            and all(len(p) == 2 and all(type(v) in (int, float) and math.isfinite(v) for v in p) for p in [position] + ring), 'Invalid home anchor or closed footprint')
    scale = 111320 * math.cos(position[1] * math.pi / 180)
    points = [((p[0] - position[0]) * scale, (p[1] - position[1]) * 111320) for p in ring]
    inside, distance = False, math.inf
    for a, b in zip(points, points[1:]):
        if (a[1] > 0) != (b[1] > 0) and 0 < a[0] - a[1] * (b[0] - a[0]) / (b[1] - a[1]):
            inside = not inside
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = dx * dx + dy * dy
        t = max(0, min(1, -(a[0] * dx + a[1] * dy) / length)) if length else 0
        distance = min(distance, math.hypot(a[0] + t * dx, a[1] + t * dy))
    return {'insideOwnFootprint': inside, 'ownFootprintEdgeDistanceMetres': round(distance, 4),
            'ownFootprintCircleClear': not inside and distance >= .6,
            'completePositionAccessAccepted': False}


def audit(catalog_file, home_file, active, candidate, bundle, pin_file):
    inputs = {'catalogue': Path(catalog_file), 'homeSourceAudit': Path(home_file),
              'activeManifest': active/'manifest.json', 'activePlaces': active/'places.json',
              'candidateSource': candidate/'source.json', 'candidatePlaces': candidate/'places.json',
              'bundleManifest': bundle/'manifest.json', 'sourcePin': Path(pin_file),
              'lineageRecipe': Path(__file__), 'comparisonRecipe': Path(source_audit.__file__)}
    hashes = {key: sha(file) for key, file in inputs.items()}
    envelope, source_review = read(catalog_file), read(home_file)
    catalog = envelope['catalog']
    # Use the exact JS canonical encoder: Python's Unicode/float JSON spelling
    # differs. This subprocess receives public catalogue data only, never life.
    code = """import {transitionDigest} from './scripts/city/saved-map-transition.mjs';
let input='';for await(const part of process.stdin)input+=part;
const {catalogSha256,...body}=JSON.parse(input);
if(transitionDigest(body)!==catalogSha256)process.exit(1);"""
    checked = subprocess.run(['node', '--input-type=module', '-e', code], input=json.dumps(catalog), text=True, capture_output=True, timeout=15)
    require(checked.returncode == 0, 'Public catalogue integrity mismatch')
    current, metadata, release, pin = (read(inputs[key]) for key in ('activeManifest', 'candidateSource', 'bundleManifest', 'sourcePin'))
    require(envelope['playerDataRead'] is False and envelope['mapActivationAccepted'] is False, 'Only a public catalogue is accepted')
    require(catalog['mapRelease']['id'] == 'accra-v1' and catalog['mapRelease']['sourceSha256'] == current['sourceSha256'], 'Catalogue uses another active source')
    require(metadata['sha256'] == release['sourceSha256'] == pin['sha256'] == source_review['candidateSource']['sha256'], 'Candidate source identity differs')
    require(metadata['source'] == release['source'] == pin['url'] and 'latest' not in pin['url'], 'Exact dated candidate required')
    require(release['inputSha256']['source.json'] == hashes['candidateSource']
            and release['inputSha256']['places.json'] == hashes['candidatePlaces'], 'Catalogue lookup uses a different bundle input')
    require(source_review['mapActivationAccepted'] is False, 'Source comparison must not claim activation')
    # Verify the expensive audit's complete inputs, never merely its status flag.
    verified_sources = {}
    for name, expected in source_review['sourceHashes'].items():
        file = Path(name).resolve()
        allowed = file == (candidate/'layers.json').resolve() or (file.parent == active.resolve() and file.name.startswith('source-') and file.name.endswith('.geojson.gz'))
        require(allowed and sha(file) == expected, 'Source audit fingerprint differs')
        verified_sources[name] = expected
    require(str(candidate/'layers.json') in source_review['sourceHashes'], 'Candidate geometry fingerprint is absent')
    require(release['inputSha256']['layers.json'] == source_review['sourceHashes'][str(candidate/'layers.json')], 'Audit geometry differs from packaged source')
    for name, expected in envelope['sourceSha256'].items():
        file = Path(name)
        require(not file.is_absolute() and '..' not in file.parts and (str(file).startswith('public/game/') or str(file).startswith('scripts/city/')), 'Unexpected catalogue source path')
        require(sha(file) == expected, 'Runtime catalogue source changed: ' + name)
    rows = {row['featureId']: row for row in source_review['sources']}
    homes = []
    require(len(rows) == len(catalog['homes']) == 4, 'Home comparison inventory differs')
    for home in catalog['homes']:
        row = rows.get(str(home['buildingId']))
        require(row is not None and row['sites'] == ['saved-home:' + home['id']], 'Home source identity differs')
        geometry_sha = source_audit.digest(source_audit.canonical_geometry({'type': 'Polygon', 'coordinates': [home['footprint']]}))
        active_match = row['activeGeometrySha256'] == [geometry_sha]
        target_match = row['candidateGeometrySha256'] == [geometry_sha]
        homes.append({'id': home['id'], 'buildingId': home['buildingId'], 'nativeReference': home['nativeReference'],
                      'sourceStatus': row['status'], 'runtimeContourSha256': geometry_sha,
                      'runtimeMatchesActiveContour': active_match, 'runtimeMatchesTargetContour': target_match,
                      'position': home['position'], 'ownFootprintClearance': footprint_clearance(home['position'], home['footprint']),
                      'accepted': False})
    before, after = read(inputs['activePlaces']), read(inputs['candidatePlaces'])
    require(len(before) <= 100000 and len(after) <= 100000, 'Place lookup exceeds the record budget')
    def index(rows):
        result = {}
        for row in rows:
            result.setdefault((grid_id(row), row['name']), []).append(row)
        return result
    old_index, new_index = index(before), index(after)
    aliases = []
    for place in catalog['places']:
        if not place['id'].startswith('g_'):
            continue
        old, new = old_index.get((place['id'], place['name']), []), new_index.get((place['id'], place['name']), [])
        lineage = {'id': place['id'], 'name': place['name'], 'activeNamedMatches': len(old), 'targetNamedMatches': len(new), 'accepted': False}
        if len(old) == len(new) == 1:
            target = new[0]
            native = target.get('osm_type') in ('node', 'way', 'relation') and type(target.get('osm_id')) is int and target['osm_id'] > 0
            unchanged = [old[0]['lng'], old[0]['lat']] == [target['lng'], target['lat']]
            lineage.update({'status': 'named-position-retained-legacy-namespace-unproven' if native and unchanged else 'reference-review-required',
                            'targetNativeReference': {'type': target.get('osm_type'), 'id': target.get('osm_id')},
                            'exactSourcePositionRetained': unchanged})
        else:
            lineage['status'] = 'ambiguous-named-alias' if len(old) > 1 or len(new) > 1 else 'authored-or-missing-alias-review-required'
        aliases.append(lineage)
    for key, file in inputs.items():
        require(sha(file) == hashes[key], 'Reference input changed during review')
    return {'schemaVersion': 1, 'status': 'saved-reference-lineage-witnessed-not-accepted', 'mapActivationAccepted': False,
            'playerDataRead': False, 'catalogSha256': catalog['catalogSha256'], 'inputSha256': hashes,
            'sourceAuditInputsVerified': verified_sources, 'targetSourceSha256': pin['sha256'], 'targetDataThrough': pin['providerDataThrough'],
            'homes': homes, 'namedGridAliases': aliases,
            'limitations': ['Own-footprint clearance is not a complete collision, public approach, fence, water, terrain or property access review.',
                           'The old named search has no native namespaces. A unique named/grid/position match cannot prove historical native identity.',
                           'Game homes, assignments and air terminals are fictional systems. No ownership/invite, current-photo, actual saved position, journey or migration acceptance is issued.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('catalog', 'home-audit', 'active', 'candidate', 'bundle', 'pin', 'output'):
        parser.add_argument('--' + name, required=True, type=Path)
    args = parser.parse_args()
    result = audit(args.catalog, args.home_audit, args.active, args.candidate, args.bundle, args.pin)
    target = args.output.resolve()
    protected = [Path('public/maps').resolve(), Path('public/game').resolve(), Path('scripts').resolve(), args.active.resolve(), args.candidate.resolve(), args.bundle.resolve()]
    require(not any(target == p or p in target.parents for p in protected), 'Report cannot replace code or map assets')
    require(target not in [args.catalog.resolve(), args.home_audit.resolve(), args.pin.resolve()], 'Report cannot replace its input')
    require(not args.output.is_symlink(), 'Report cannot be a symlink')
    encoded = json.dumps(result, indent=2) + '\n'
    require(len(encoded.encode()) <= 2 * 1024 * 1024, 'Reference report exceeds the byte budget')
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile('w', dir=target.parent, prefix=target.name + '.tmp-', delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(encoded)
        os.replace(temporary, target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    print(json.dumps({'status': result['status'], 'homes': len(result['homes']), 'retainedHomeContours': sum(h['runtimeMatchesActiveContour'] and h['runtimeMatchesTargetContour'] for h in result['homes']),
                      'namedGridAliases': len(result['namedGridAliases']), 'playerDataRead': False, 'mapActivationAccepted': False}))


if __name__ == '__main__':
    main()
