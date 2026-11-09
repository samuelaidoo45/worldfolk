"""Audit a staged current-region extract without activating it in gameplay."""
import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path
from json_layers import JsonStream

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--candidate', default='.cache/city-production/accra-20261022-connected-candidate')
parser.add_argument('--source-pin', default='docs/realism/map-source-candidate.json')
parser.add_argument('--boundaries', default='.cache/city-production/regional-boundaries.json')
parser.add_argument('--output', default='docs/realism/regional-map-candidate-summary.json')
parser.add_argument('--localities-output', default='docs/realism/current-region-localities.csv')
args = parser.parse_args()
candidate = root / args.candidate
source = json.loads((root / args.source_pin).read_text())
metadata = json.loads((candidate / 'source.json').read_text())
if metadata['sha256'] != source['sha256'] or metadata['source'] != source['url']:
    raise ValueError('Candidate provenance differs from the pinned provider source; regenerate it with the exact --source-url')
boundaries = json.loads((root / args.boundaries).read_text())
counts, surfaces, vegetation = Counter(), Counter(), Counter()
widths = sidewalks = 0
road_scopes, raw_surfaces = Counter(), Counter()
accounting = defaultdict(Counter)
localities = []
with (candidate / 'layers.json').open() as file:
    decoder = JsonStream(file)
    for layer, feature in decoder.features():
        counts[layer] += 1
        p = feature['properties']
        accounting[layer][p.get('accounting_scope') or 'UNCLASSIFIED'] += 1
        if layer == 'road':
            surfaces[p.get('surface') or 'UNKNOWN'] += 1
            raw_surfaces[p.get('surface_raw') or 'UNKNOWN'] += 1
            road_scopes[p.get('coverage_scope') or 'UNCLASSIFIED'] += 1
            widths += bool(p.get('width'))
            sidewalks += any(p.get(key) for key in ['sidewalk', 'sidewalk:left', 'sidewalk:right', 'sidewalk:both'])
        elif layer == 'vegetation':
            vegetation[p['class']] += 1
        elif layer == 'place' and feature['geometry']['type'] == 'Point':
            localities.append({'feature_id': feature['id'], 'osm_type': p.get('osm_type', ''), 'osm_id': p.get('osm_id', ''), 'name': p['name'], 'type': p['type'], 'longitude': feature['geometry']['coordinates'][0], 'latitude': feature['geometry']['coordinates'][1], 'accounting_scope': p.get('accounting_scope', 'UNCLASSIFIED'), 'source_data_through': source['providerDataThrough'], 'survey_status': 'Map label point; boundary and detailed implementation unverified', 'completion_percent': ''})
accounting_counts = {layer: dict(rows) for layer, rows in accounting.items()}
if metadata.get('accountingCounts') is not None and metadata['accountingCounts'] != accounting_counts:
    raise ValueError('Candidate accounting counts differ from streamed source features')
summary = {'schemaVersion': 2, 'status': 'staged-not-activated', 'dataThrough': source['providerDataThrough'], 'sourceSha256': source['sha256'], 'candidateDirectory': args.candidate, 'candidateSource': metadata, 'bounds': boundaries['bounds'], 'nativeDistrictCount': len(boundaries['districts']), 'districts': [{'id': f['id'], 'name': f['properties']['name']} for f in boundaries['districts']], 'featureCounts': dict(counts), 'featureAccountingScopes': accounting_counts, 'regionIntersectingFeatureCounts': {layer: None if rows['UNCLASSIFIED'] else rows['region'] + rows['crosses-region'] for layer, rows in accounting.items()}, 'legacyOnlyFeatureCounts': {layer: None if rows['UNCLASSIFIED'] else rows['legacy-support'] for layer, rows in accounting.items()}, 'roadCoverageScopes': dict(road_scopes), 'roadRawSurfaceTags': dict(raw_surfaces), 'roadSurfaceTags': dict(surfaces), 'roadsWithMappedWidth': widths, 'roadsWithSidewalkTags': sidewalks, 'vegetationClasses': dict(vegetation), 'surfacePolygons': counts['surface'], 'decoderPeakBufferCharacters': decoder.peak_buffer_chars, 'note': 'Native map tags are evidence, not proof of current photographic condition. Unknown surfaces remain unknown. Wider extent and changed extraction prevent interpreting count differences as new construction. Existing map URLs, graph and saved lives remain unchanged.'}
(root / args.output).write_text(json.dumps(summary, indent=2) + '\n')
with (root / args.localities_output).open('w', newline='') as file:
    fields = ['feature_id', 'osm_type', 'osm_id', 'name', 'type', 'longitude', 'latitude', 'accounting_scope', 'source_data_through', 'survey_status', 'completion_percent']
    writer = csv.DictWriter(file, fieldnames=fields, lineterminator='\n'); writer.writeheader(); writer.writerows(sorted(localities, key=lambda row: (row['name'].casefold(), row['feature_id'])))
print(json.dumps({key: summary[key] for key in ['dataThrough', 'nativeDistrictCount', 'featureCounts', 'roadsWithMappedWidth', 'roadsWithSidewalkTags', 'vegetationClasses', 'surfacePolygons', 'decoderPeakBufferCharacters']}))
