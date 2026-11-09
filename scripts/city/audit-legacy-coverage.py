"""Classify released source geometry against a staged region without player data."""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import os
import tempfile

from shapely.geometry import shape
from shapely.prepared import prep


def sha(file):
    with file.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def classify(geometry, prepared):
    if geometry.is_empty:
        return 'empty'
    if not geometry.is_valid:
        return 'invalid'
    if prepared.covers(geometry):
        return 'inside-region'
    return 'crosses-region' if prepared.intersects(geometry) else 'outside-region'


def audit(active, boundaries):
    region_bytes = boundaries.read_bytes()
    region = shape(json.loads(region_bytes)['region']['geometry'])
    if not region.is_valid:
        raise ValueError('Invalid candidate accounting polygon')
    prepared = prep(region)
    manifest_bytes = (active/'manifest.json').read_bytes()
    names_bytes = (active/'downloads.json').read_bytes()
    manifest = json.loads(manifest_bytes)
    names = json.loads(names_bytes)
    counts, examples, sources = defaultdict(Counter), defaultdict(list), {}
    for name in names:
        if not isinstance(name, str) or Path(name).name != name or not name.startswith('source-') or not name.endswith('.geojson.gz'):
            raise ValueError('Unexpected source archive path')
        layer = name.split('-')[1]
        file = active/name
        sources[name] = sha(file)
        with gzip.open(file, 'rt') as source:
            collection = json.load(source)
        if len(collection['features']) > 50000:
            raise ValueError('Released source archive exceeds the 50000-feature audit chunk limit')
        for feature in collection['features']:
            geometry = shape(feature['geometry'])
            status = classify(geometry, prepared)
            counts[layer][status] += 1
            key = layer+':'+status
            if status not in ('inside-region', 'empty') and len(examples[key]) < 8:
                examples[key].append({'publishedId': feature.get('id'), 'name': feature.get('properties', {}).get('name', ''), 'bounds': list(geometry.bounds)})
    for name, expected in sources.items():
        if sha(active/name) != expected:
            raise ValueError('Released source changed during coverage audit')
    if boundaries.read_bytes() != region_bytes:
        raise ValueError('Region changed during coverage audit')
    if (active/'manifest.json').read_bytes() != manifest_bytes or (active/'downloads.json').read_bytes() != names_bytes:
        raise ValueError('Released source manifest changed during coverage audit')
    return {'schemaVersion': 1, 'status': 'legacy-source-coverage-classified-not-migrated', 'mapActivationAccepted': False,
            'activeSourceSha256': manifest['sourceSha256'], 'activeBounds': manifest['bounds'], 'nativeRegionBounds': list(region.bounds),
            'nativeRegionInputSha256': hashlib.sha256(region_bytes).hexdigest(), 'sourceArchivesSha256': sources,
            'auditRecipeSha256': sha(Path(__file__)),
            'counts': {layer: dict(rows) for layer, rows in counts.items()}, 'examples': dict(examples),
            'note': 'Counts classify legacy source features, not current buildings, accepted places or saved players. Outside/crossing features require fresh source support review, not copying stale geometry or automatic player relocation.'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('active', 'boundaries', 'output'):
        parser.add_argument('--'+name, type=Path, required=True)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(args.active.resolve()) or args.output.resolve() == args.boundaries.resolve():
        raise ValueError('Coverage report cannot overwrite its source geography')
    result = audit(args.active, args.boundaries)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', dir=args.output.parent, delete=False) as target:
            temporary = Path(target.name)
            json.dump(result, target, indent=2)
            target.write('\n')
        os.replace(temporary, args.output)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()
    print(json.dumps({'status': result['status'], 'counts': result['counts'], 'mapActivationAccepted': False}))


if __name__ == '__main__':
    main()
