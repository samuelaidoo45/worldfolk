"""Witness explicit curated aliases against both source snapshots, without activation."""
import argparse
from collections import defaultdict
import gzip
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import subprocess
from json_layers import JsonStream

spec = importlib.util.spec_from_file_location('ownership', Path(__file__).with_name('audit-map-candidate.py'))
ownership = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ownership)


def sha(file):
    with Path(file).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def require(value, message):
    if not value:
        raise ValueError(message)


def validate_claims(rows):
    require(isinstance(rows, list) and len(rows) == 11 and len({row['id'] for row in rows}) == len(rows), 'Explicit alias inventory differs')
    for row in rows:
        ids = row.get('sourceIds')
        require(row.get('layer') in ('building', 'landuse') and isinstance(ids, list) and 0 < len(ids) <= 256
                and all(type(value) is int and value > 0 for value in ids) and len(set(ids)) == len(ids), 'Alias requires nonempty typed native sources')


def audit(claims_file, active, candidate, bundle):
    files = {'claims': Path(claims_file), 'activeManifest': active/'manifest.json',
             'candidateSource': candidate/'source.json', 'candidateLayers': candidate/'layers.json',
             'bundleManifest': bundle/'manifest.json', 'recipe': Path(__file__),
             'geometryRecipe': Path(ownership.__file__), 'decoderRecipe': Path(__file__).with_name('json_layers.py')}
    hashes = {key: sha(file) for key, file in files.items()}
    require(files['claims'].stat().st_size < 2 * 1024 * 1024, 'Claims exceed budget')
    claims = json.loads(files['claims'].read_text())
    validate_claims(claims.get('claims'))
    # Do not trust a cache packet's declaration or checksum by itself. Rebuild
    # the exact explicit bindings from the maintained current runtime catalogue.
    rebuilt = subprocess.run(['node', 'scripts/city/build-save-alias-claims.mjs'], text=True, capture_output=True, timeout=30)
    require(rebuilt.returncode == 0 and json.loads(rebuilt.stdout) == claims, 'Declared aliases differ from maintained source bindings')
    a, meta, target = (json.loads(files[key].read_text()) for key in ('activeManifest', 'candidateSource', 'bundleManifest'))
    require(claims['playerDataRead'] is False and claims['mapRelease']['sourceSha256'] == a['sourceSha256'], 'Active claims identity mismatch')
    require(meta['sha256'] == target['sourceSha256'] and hashes['candidateSource'] == target['inputSha256']['source.json']
            and hashes['candidateLayers'] == target['inputSha256']['layers.json'], 'Target source differs from packaged inputs')
    for name, expected in claims['sourceSha256'].items():
        p = Path(name)
        require(not p.is_absolute() and '..' not in p.parts and (name.startswith('public/game/') or name.startswith('scripts/city/')) and sha(p) == expected, 'Declared source changed')
    rows = claims['claims']
    wanted = {(row['layer'], str(i)) for row in rows for i in row['sourceIds']}
    old, new, old_hashes = defaultdict(list), defaultdict(list), {}
    for file in sorted(active.glob('source-*.geojson.gz')):
        layer = file.name[len('source-'):].rsplit('-', 1)[0]
        if layer not in ('building', 'landuse'):
            continue
        old_hashes[str(file)] = sha(file)
        with gzip.open(file, 'rt') as stream:
            batch = json.load(stream)
        require(len(batch['features']) <= 50000, 'Legacy archive exceeds batch limit')
        for feature in batch['features']:
            key = (layer, str(feature['id']))
            if key in wanted:
                old[key].append(feature)
    with files['candidateLayers'].open() as stream:
        decoder = JsonStream(stream)
        for layer, feature in decoder.features():
            key = (layer, str(feature.get('id')))
            if key in wanted:
                ownership.validate_native_identity(layer, feature)
                new[key].append(feature)
    result = []
    for alias in rows:
        sources = []
        for source_id in alias['sourceIds']:
            key = (alias['layer'], str(source_id))
            before = sorted({ownership.digest(ownership.canonical_geometry(f['geometry'])) for f in old[key]})
            after = sorted({ownership.digest(ownership.canonical_geometry(f['geometry'])) for f in new[key]})
            exact = bool(before) and before == after
            sources.append({'publishedId': source_id, 'layer': alias['layer'], 'activeContourSha256': before, 'targetContourSha256': after,
                            'nativeReference': {'type': 'relation' if source_id % 2 else 'way', 'id': source_id // 2}, 'sourceGeometryRetained': exact})
        result.append({**alias, 'status': 'declared-source-binding-witnessed' if all(s['sourceGeometryRetained'] for s in sources) else 'source-review-required',
                       'sources': sources, 'physicalAccessAccepted': False})
    for key, file in files.items():
        require(sha(file) == hashes[key], 'Alias input changed during audit')
    for file, expected in old_hashes.items():
        require(sha(file) == expected, 'Legacy source changed during audit')
    return {'schemaVersion': 1, 'status': 'explicit-save-alias-bindings-witnessed-not-accepted', 'mapActivationAccepted': False,
            'playerDataRead': False, 'catalogSha256': claims['catalogSha256'], 'inputSha256': hashes, 'activeArchiveSha256': old_hashes,
            'targetSourceSha256': meta['sha256'], 'aliases': result,
            'counts': {'aliases': len(result), 'sourceBindingsWitnessed': sum(r['status'] == 'declared-source-binding-witnessed' for r in result),
                       'sourceReviewsRequired': sum(r['status'] != 'declared-source-binding-witnessed' for r in result)},
            'decoderPeakBufferCharacters': decoder.peak_buffer_chars,
            'limitations': ['Bindings are explicit authored aliases; historical search namespaces are not recovered.',
                           'Marker IDs/coordinates and ownership remain unchanged. Source contour agreement is not current imagery, physical/public access or saved-player migration acceptance.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('claims', 'active', 'candidate', 'bundle', 'output'):
        parser.add_argument('--' + name, required=True, type=Path)
    args = parser.parse_args()
    result = audit(args.claims, args.active, args.candidate, args.bundle)
    target = args.output.resolve()
    protected = [Path('public/maps').resolve(), Path('public/game').resolve(), Path('scripts').resolve(), args.active.resolve(), args.candidate.resolve(), args.bundle.resolve()]
    require(not any(target == p or p in target.parents for p in protected) and target != args.claims.resolve(), 'Report cannot overwrite inputs, code or assets')
    require(not args.output.is_symlink(), 'Report cannot be a symlink')
    target.parent.mkdir(parents=True, exist_ok=True)
    encoded = json.dumps(result, indent=2) + '\n'
    require(len(encoded.encode()) < 2 * 1024 * 1024, 'Alias report exceeds budget')
    temporary = None
    try:
        with tempfile.NamedTemporaryFile('w', dir=target.parent, prefix=target.name + '.tmp-', delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(encoded)
        os.replace(temporary, target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    print(json.dumps({'status': result['status'], **result['counts'], 'mapActivationAccepted': False}))


if __name__ == '__main__':
    main()
