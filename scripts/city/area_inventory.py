"""Offline native-feature accounting; a municipal enclosure is NOT an Osu boundary."""
import csv
import gzip
import hashlib
import json
import math
import io
import os
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

from shapely.geometry import shape
from shapely.prepared import prep
from json_layers import JsonStream


def digest(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False)


def identity(layer, feature, legacy=False):
    published = feature['id']
    if type(published) is int and published == 0 and layer == 'water' and feature.get('properties', {}).get('class') == 'ocean':
        return 'water:derived:0', None, None, 'derived-coastline-water-not-a-native-entity'
    if type(published) is not int or published <= 0:
        raise ValueError(f'Positive published native ID required: {layer}/{published!r}')
    props = feature.get('properties', {})
    kind, native = props.get('osm_type'), props.get('osm_id')
    provenance = 'explicit-source-identity'
    if legacy and kind is None and native is None:
        if layer in ('building', 'landuse', 'water'):
            kind, native = ('relation' if published % 2 else 'way'), published // 2
            provenance = 'documented-osmium-area-encoding'
        elif layer in ('road', 'waterway'):
            kind, native, provenance = 'way', published, 'documented-native-way-encoding'
        else:
            # Point locations can be area-derived POI centroids; do not guess node IDs.
            return f'{layer}:unresolved-published:{published}', None, None, 'legacy-point-identity-unresolved'
    if kind not in ('node', 'way', 'relation') or type(native) is not int or native <= 0:
        raise ValueError('Explicit candidate identity is missing or invalid')
    if layer in ('building', 'landuse', 'water') and published != 2 * native + (kind == 'relation'):
        raise ValueError('Area encoding conflicts with native identity')
    return f'{layer}:{kind}:{native}', kind, native, provenance


class Inventory:
    def __init__(self, enclosure, owners=None, pilot=None, cell_metres=256):
        self.enclosure = shape(enclosure)
        if not self.enclosure.is_valid or self.enclosure.is_empty or self.enclosure.geom_type not in ('Polygon', 'MultiPolygon'):
            raise ValueError('Valid municipal source enclosure required')
        self.prepared = prep(self.enclosure)
        if cell_metres != 256:
            raise ValueError('Production accounting grid must retain the 256 m frame')
        self.rows, self.totals, self.outside = {}, Counter(), Counter()
        self.owners, self.pilot = owners or {}, pilot or {}
        self.lon_scale = 111320 * math.cos(math.radians(5.615))
        self.cell_metres = cell_metres

    def add(self, version, layer, feature, legacy=False, source=None):
        count_key = f'{version}:{layer}'
        self.totals[count_key] += 1
        geometry = shape(feature['geometry'])
        # Reject source defects within the enclosure; never silently repair or omit them.
        if geometry.is_empty or not all(math.isfinite(n) for n in geometry.bounds):
            raise ValueError('Empty/non-finite source geometry')
        west, south, east, north = geometry.bounds
        bw, bs, be, bn = self.enclosure.bounds
        if east < bw or west > be or north < bs or south > bn:
            self.outside[count_key] += 1
            return
        if not geometry.is_valid:
            raise ValueError(f'Invalid source geometry in municipal envelope: {layer}/{feature["id"]}')
        if not self.prepared.intersects(geometry):
            self.outside[count_key] += 1
            return
        key, kind, native, provenance = identity(layer, feature, legacy)
        if provenance == 'derived-coastline-water-not-a-native-entity':
            key += ':' + version  # Different derived coast geometries are not the same native entity.
        point = geometry.intersection(self.enclosure).representative_point()
        cell = f'{math.floor((point.x + .4) * self.lon_scale / self.cell_metres)}_{math.floor((point.y - 5.4) * 111320 / self.cell_metres)}'
        row = self.rows.setdefault(key, {
            'key': key, 'layer': layer, 'osmType': kind, 'osmId': native,
            'versions': {}, 'constructionAccepted': False,
        })
        part = row['versions'].setdefault(version, {
            'records': 0, 'publishedIds': set(), 'geometryHashes': set(),
            'sourceFiles': set(), 'names': set(), 'classes': set(),
            'surfaceTags': set(), 'accessTags': set(), 'identityProvenance': set(),
            'candidateCells': set(), 'crossesEnclosure': False, 'bounds': list(geometry.bounds),
            'ownerIds': set(), 'pilotRecords': [],
        })
        part['records'] += 1
        part['publishedIds'].add(feature['id'])
        part['geometryHashes'].add(hashlib.sha256(canonical(feature['geometry']).encode()).hexdigest())
        part['sourceFiles'].add(source)
        props = feature.get('properties', {})
        for target, field in [('names', 'name'), ('classes', 'class'), ('surfaceTags', 'surface'), ('accessTags', 'access')]:
            part[target].add(props.get(field) or 'unknown' if field != 'name' else props.get(field, ''))
        part['identityProvenance'].add(provenance)
        part['candidateCells'].add(cell)
        part['crossesEnclosure'] |= not self.enclosure.covers(geometry)
        old = part['bounds']
        part['bounds'] = [min(old[0], west), min(old[1], south), max(old[2], east), max(old[3], north)]
        if layer == 'building':
            part['ownerIds'].update(self.owners.get(str(feature['id']), []) if legacy else [])
        if legacy and (layer, feature['id']) in self.pilot:
            entry = self.pilot[(layer, feature['id'])]
            if entry not in part['pilotRecords']:
                part['pilotRecords'].append(entry)

    def finish(self):
        cells = {}
        selected = Counter()
        output = []
        for key, row in sorted(self.rows.items()):
            for version, part in sorted(row['versions'].items()):
                selected[f'{version}:{row["layer"]}'] += part['records']
                for name, value in list(part.items()):
                    if isinstance(value, set):
                        part[name] = sorted(value)
                part['pilotRecords'].sort(key=lambda x: x['sourceId'])
            primary = row['versions'].get('released-v1') or row['versions']['prepared-v3']
            row['homeCell'] = primary['candidateCells'][0]
            row['candidateCells'] = sorted({c for v in row['versions'].values() for c in v['candidateCells']})
            row['pilotLinked'] = bool(primary['pilotRecords'])
            row['status'] = 'existing-pilot-partial' if row['pilotLinked'] else 'boundary-review-not-assigned'
            # A layer record is not necessarily a property or a new physical building.
            row['versionPresence'] = sorted(row['versions'])
            cell = cells.setdefault(row['homeCell'], {'id': row['homeCell'], 'candidateFeatures': 0, 'layers': Counter(), 'existingPilotLinks': 0, 'wholeBlockAccepted': False})
            cell['candidateFeatures'] += 1
            cell['layers'][row['layer']] += 1
            cell['existingPilotLinks'] += row['pilotLinked']
            output.append(row)
        for key, count in self.totals.items():
            if selected[key] + self.outside[key] != count:
                raise ValueError('Native source accounting partition failed: ' + key)
        return output, sorted(cells.values(), key=lambda c: (-c['existingPilotLinks'], c['id'])), {
            key: {'scanned': count, 'intersectingRecords': selected[key], 'outsideRecords': self.outside[key]}
            for key, count in sorted(self.totals.items())
        }


def checked_inputs(root, config):
    for name, expected in config['inputSha256'].items():
        if not (root / name).resolve().is_relative_to(root.resolve()):
            raise ValueError('Area source must stay within the checkout')
        if digest(root / name) != expected:
            raise ValueError('Pinned area input changed: ' + name)


def build(root, config, output):
    checked_inputs(root, config)
    boundaries = json.loads((root / config['boundaryFile']).read_text())
    enclosure = next(x for x in boundaries['districts'] if x['id'] == config['municipalRelationId'])
    # The region container cannot substitute for the intended municipal enclosure.
    if enclosure['properties'].get('admin_level') != '6':
        raise ValueError('Unexpected municipal boundary level')
    owners = json.loads((root / config['ownershipFile']).read_text())
    pilot_data = json.loads((root / config['pilotFile']).read_text())
    pilot = {}
    for layer, plural in [('building', 'buildings'), ('road', 'roads')]:
        for row in pilot_data['inventory'][plural]:
            pilot[(layer, row['sourceId'])] = {
                'sourceId': row['sourceId'], 'disposition': row['disposition'],
                'reason': row.get('reason'),
                'components': [{k: c[k] for k in ['kind', 'status', 'referenceIds'] if k in c} for c in (row.get('work') or {}).get('components', [])],
                'wholePropertyAccepted': False,
            }
    inventory = Inventory(enclosure['geometry'], owners, pilot)
    for name in sorted(config['releasedFiles']):
        layer = Path(name).name.split('-')[1]
        with gzip.open(root / name, 'rt') as stream:
            data = json.load(stream)
        for feature in data['features']:
            inventory.add('released-v1', layer, feature, legacy=True, source=name)
    with (root / config['preparedLayers']).open() as stream:
        decoder = JsonStream(stream)
        for layer, feature in decoder.features():
            inventory.add('prepared-v3', layer, feature, source=config['preparedLayers'])
    rows, cells, counts = inventory.finish()
    released = json.loads((root / config['releasedManifest']).read_text())['layers']
    staged = json.loads((root / config['preparedSource']).read_text())['accountingCounts']
    for layer, expected in released.items():
        if inventory.totals[f'released-v1:{layer}'] != expected:
            raise ValueError('Released layer omitted or counted differently: ' + layer)
    for layer, scopes in staged.items():
        if inventory.totals[f'prepared-v3:{layer}'] != sum(scopes.values()):
            raise ValueError('Prepared layer omitted or counted differently: ' + layer)
    # A second full-source check detects concurrent edits during streaming.
    checked_inputs(root, config)
    summaries = Counter(row['layer'] for row in rows)
    unresolved = sum(row['osmId'] is None and row['layer'] != 'water' for row in rows)
    duplicated = sum(v['records'] - len(v['geometryHashes']) for r in rows for v in r['versions'].values())
    report = {
        'schemaVersion': 1, 'areaId': config['areaId'], 'areaName': 'Osu', 'reviewed': config['reviewed'],
        'scope': 'All intersecting features of the pinned municipal candidate enclosure; not a full Osu boundary or address denominator.',
        'municipalRelationId': config['municipalRelationId'], 'boundaryAccepted': False,
        'candidateFeatureCounts': dict(sorted(summaries.items())),
        'resolvedNativeFeatureCounts': dict(sorted(Counter(row['layer'] for row in rows if row['osmId'] is not None).items())),
        'derivedWaterFeatures': sum(row['layer'] == 'water' and row['osmId'] is None for row in rows),
        'sourceRecordPartition': counts,
        'candidateCells': len(cells), 'existingPilotLinkedFeatures': sum(r['pilotLinked'] for r in rows),
        'unresolvedLegacyPointIdentities': unresolved, 'repeatedIdenticalGeometryRecords': duplicated,
        'decoderPeakBufferCharacters': decoder.peak_buffer_chars,
        'completionPercent': None, 'fullTownAccepted': False, 'currentAppearanceAccepted': False,
        'mapActivated': False, 'runtimeAssetsChanged': False,
        'sourceDates': config['sourceDates'], 'inputSha256': config['inputSha256'],
        'configSha256': digest(root / 'docs/realism/areas/osu.scope.json'),
        'builderSha256': digest(Path(__file__)),
        'gaps': config['gaps'], 'attribution': 'OpenStreetMap contributors / ODbL 1.0. Research planning sources retain their separate rights.',
        'cells': cells,
    }
    output.mkdir(parents=True, exist_ok=True)
    write_outputs(output, rows, cells, report, config['nextCivicCellIds'])
    return {k: report[k] for k in ['candidateFeatureCounts', 'candidateCells', 'existingPilotLinkedFeatures', 'unresolvedLegacyPointIdentities', 'completionPercent']}


def write_outputs(output, rows, cells, report, next_cells=()):
    # Stream compression instead of allocating extra copies of the entire ledger.
    # A failed write leaves the previous report intact; report hashes are the
    # commit marker if interruption happens between the final atomic renames.
    with tempfile.TemporaryDirectory(prefix='.osu-inventory-stage-', dir=output) as temporary:
        stage = Path(temporary)
        with (stage / 'osu-native-candidates.json.gz').open('wb') as raw:
            with io.TextIOWrapper(gzip.GzipFile(filename='', mode='wb', fileobj=raw, mtime=0), encoding='utf-8') as stream:
                json.dump({'schemaVersion': 1, 'records': rows}, stream, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
                stream.write('\n')
        report['ledgerSha256'] = digest(stage / 'osu-native-candidates.json.gz')
        with (stage / 'osu-block-queue.csv').open('w', newline='') as stream:
            writer = csv.writer(stream, lineterminator='\n')
            writer.writerow(['cell_id', 'candidate_features', 'buildings', 'roads', 'existing_pilot_links', 'status', 'completion_percent'])
            for cell in cells:
                writer.writerow([cell['id'], cell['candidateFeatures'], cell['layers'].get('building', 0), cell['layers'].get('road', 0), cell['existingPilotLinks'], 'existing-pilot-partial' if cell['existingPilotLinks'] else 'boundary-review-not-assigned', ''])
        report['queueSha256'] = digest(stage / 'osu-block-queue.csv')
        by_cell = {cell['id']: cell for cell in cells}
        if len(set(next_cells)) != len(next_cells) or any(cell not in by_cell for cell in next_cells):
            raise ValueError('Civic batch contains duplicate or missing accounting cells')
        batch_rows = [row for row in rows if row['homeCell'] in next_cells and row['layer'] in ('building', 'road')]
        packet = {
            'schemaVersion': 1, 'reviewed': report.get('reviewed'), 'areaId': 'AREA-0fdc669012ca',
            'parentBatch': 'OSU-01', 'status': 'candidate-reconciliation-only', 'cellIds': list(next_cells),
            'cellScope': '256 m accounting cells touching the existing Finance pilot; not legal Osu boundaries, surveyed street-block polygons or construction authorization. Long/crossing source geometry must be reviewed whole.',
            'counts': {
                'buildings': sum(by_cell[cell]['layers'].get('building', 0) for cell in next_cells),
                'roads': sum(by_cell[cell]['layers'].get('road', 0) for cell in next_cells),
                'existingPilotLinkedFeatures': sum(by_cell[cell]['existingPilotLinks'] for cell in next_cells),
            },
            'records': [{name: row[name] for name in ('key', 'homeCell', 'candidateCells', 'pilotLinked', 'status', 'versionPresence')} for row in batch_rows],
            'ledgerSha256': report['ledgerSha256'], 'constructionAuthorizedByThisFile': False,
            'wholeBlockAccepted': False, 'fullTownAccepted': False,
            'nextSteps': [
                'Review whole native geometry and existing owners before assigning the adjoining civic block; a home-cell group is not a frontage survey.',
                'Preserve every Finance pilot/context link and all held component work; main Finance parcel16546541 remains a separate partial/context assignment.',
                'Attach native-matched current/historical references with exact capture/publication/upload/review dates, visible component extents, rights and missing/private access.',
                'Create a source-backed connected property/road manifest before construction; retain unresolved Osu boundary/address gaps and do not open another locality.',
            ],
        }
        (stage / 'osu-civic-candidate-batch.json').write_text(json.dumps(packet, indent=2) + '\n')
        report['nextCivicPacketSha256'] = digest(stage / 'osu-civic-candidate-batch.json')
        (stage / 'osu-inventory.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
        for name in ['osu-native-candidates.json.gz', 'osu-block-queue.csv', 'osu-civic-candidate-batch.json', 'osu-inventory.json']:
            os.replace(stage / name, output / name)


if __name__ == '__main__':
    import argparse
    import tempfile
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['build', 'verify'])
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    config = json.loads((root / 'docs/realism/areas/osu.scope.json').read_text())
    destination = root / 'docs/realism/areas'
    if args.command == 'build':
        print(json.dumps(build(root, config, destination)))
    else:
        with tempfile.TemporaryDirectory(prefix='worldfolk-area-') as temporary:
            directory = Path(temporary)
            result = build(root, config, directory)
            for name in ['osu-inventory.json', 'osu-native-candidates.json.gz', 'osu-block-queue.csv', 'osu-civic-candidate-batch.json']:
                if digest(directory / name) != digest(destination / name):
                    raise ValueError('Area output differs from full source rebuild: ' + name)
            print(json.dumps({'reproducedOutputs': 4, **result}))
