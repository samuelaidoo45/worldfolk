"""Join source-gap evidence into a resumable, unaccepted city review queue."""
import argparse
from collections import Counter
import csv
import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile

from shapely.geometry import Point, shape


def sha(file):
    with Path(file).open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def read_csv(file):
    with file.open() as source:
        return list(csv.DictReader(source))


def iter_csv(file):
    with file.open() as source:
        yield from csv.DictReader(source)


def build(args, temporary_csv):
    root = Path(__file__).resolve().parents[2]
    inputs = {name: getattr(args, name) for name in ('comparison', 'changes', 'diagnostic', 'native_details', 'spatial', 'spatial_details', 'boundaries', 'localities', 'ownership', 'candidate_metadata')}
    inputs['recipe'] = Path(__file__)
    inputs.update({name: root/file for name, file in {'runtimeClosureSource': 'public/game/airport-access-data.js', 'runtimeClosureFrame': 'public/game/airport-t3-space.js', 'runtimeMotion': 'public/game/motion.js'}.items()})
    hashes = {key: sha(file) for key, file in inputs.items()}
    # Import the actual static contract instead of duplicating its source IDs.
    result = subprocess.run(['node', '--input-type=module', '-e', "import {T3_CLOSED_ROAD_IDS} from './public/game/airport-access-data.js';process.stdout.write(JSON.stringify([...T3_CLOSED_ROAD_IDS]));"], cwd=root, capture_output=True, text=True, check=True, timeout=10)
    if len(result.stdout) > 65536:
        raise ValueError('Runtime closure contract exceeds bounded export')
    closure_ids = set(json.loads(result.stdout))
    if any(type(number) is not int or number <= 0 for number in closure_ids):
        raise ValueError('Invalid runtime closure source IDs')
    comparison, diagnostic, spatial = (json.loads(inputs[key].read_text()) for key in ('comparison', 'diagnostic', 'spatial'))
    if hashes['changes'] != comparison['detailsSha256'] or hashes['native_details'] != diagnostic['detailsSha256'] or hashes['spatial_details'] != spatial['detailsSha256'] or diagnostic['inputSha256']['comparison'] != hashes['comparison'] or spatial['inputSha256']['comparison'] != hashes['comparison']:
        raise ValueError('Review evidence belongs to different comparison runs')
    boundaries = json.loads(args.boundaries.read_text())
    metadata, ownership = json.loads(args.candidate_metadata.read_text()), json.loads(args.ownership.read_text())
    if hashes['candidate_metadata'] != comparison['inputSha256']['candidateMetadata'] or metadata['accountingRegionSha256'] != hashes['boundaries'] or ownership['candidateSource']['sha256'] != comparison['candidateSourceSha256']:
        raise ValueError('Planning boundary, ownership and candidate metadata must match the compared source')
    districts = [(row['id'], row['properties']['name'], shape(row['geometry'])) for row in boundaries['districts']]
    invalid = [identity for identity, _, polygon in districts if not polygon.is_valid]
    localities = read_csv(args.localities)
    if any(row.get('source_data_through') != comparison['candidateDataThrough'] for row in localities):
        raise ValueError('Locality labels are from a different dated source')
    owners = {str(row['featureId']): row['sites'] for row in ownership['sources']}
    native = {(row['layer'], row['published_id']): row for row in read_csv(args.native_details)}
    successor = {(row['layer'], row['legacy_published_id']): row for row in read_csv(args.spatial_details)}
    counts, district_counts, rows, closures = Counter(), Counter(), [], 0
    for entry in iter_csv(args.changes):
        if entry['status'] != 'missing-published-id':
            continue
        if len(rows) >= 10000:
            raise ValueError('Review queue exceeds bounded 10000-target batch')
        key = entry['layer'], entry['published_id']
        witness = native[key]
        match = successor.get(key, {})
        sites = owners.get(entry['published_id'], []) if entry['layer'] == 'building' else []
        bounds = json.loads(entry['active_clipped_bounds'])
        midpoint = [(bounds[0]+bounds[2])/2, (bounds[1]+bounds[3])/2]
        planning = [(identity, name) for identity, name, polygon in districts if polygon.is_valid and polygon.covers(Point(midpoint))]
        nearest = min(localities, key=lambda row: math.hypot((float(row['longitude'])-midpoint[0])*math.cos(math.radians(midpoint[1])), float(row['latitude'])-midpoint[1])) if localities else None
        band = match.get('coverage_band', 'point-namespace-review')
        existing_closure = entry['layer'] == 'road' and int(entry['published_id']) in closure_ids
        closures += existing_closure
        priority = 'P1-authored-source-disposition' if sites else 'P3-existing-closure-contract' if existing_closure else 'P1-road-without-spatial-overlap' if entry['layer'] == 'road' and band == 'no-overlap' else 'P3-overlap-candidate-validation' if band in ('at-least-99-percent-overlap', '95-to-99-percent-overlap') else 'P2-current-reference-and-source-review'
        next_action = 'Retain authored geometry pending current component/works evidence; do not infer demolition.' if sites else 'Preserve existing T3 work-zone closure and public detour; verify current works evidence before changing access.' if existing_closure else 'Review current street/parcel imagery and fresh native successors; test access and route connectivity before any migration.'
        counts[priority] += 1
        for identity, _ in planning:
            district_counts[str(identity)] += 1
        rows.append({'review_id': f"MAP-{entry['layer']}-{entry['published_id']}", 'priority': priority, 'layer': entry['layer'], 'legacy_published_id': entry['published_id'],
                     'native_status': witness['status'], 'spatial_band': band, 'target_overlap_fraction': match.get('target_overlap_fraction', ''),
                     'authored_sites': '|'.join(sites), 'existing_runtime_disposition': 't3:closed-car-park' if existing_closure else '', 'planning_district_ids': '|'.join(str(identity) for identity, _ in planning),
                     'planning_district_names': '|'.join(name for _, name in planning), 'nearest_mapped_locality': nearest['name'] if nearest else '',
                     'planning_location_method': 'Legacy bounds midpoint and nearest map-label point; approximate, not a parcel/community boundary.',
                     'legacy_bounds': entry['active_clipped_bounds'], 'current_reference_status': 'Needed; source overlap alone is not image verification.',
                     'acceptance': 'unaccepted', 'next_action': next_action})
    if len(rows) != diagnostic['missingRecordsExamined']:
        raise ValueError('Review queue dropped or duplicated source-gap records')
    fields = list(rows[0]) if rows else ['review_id', 'priority', 'acceptance']
    with temporary_csv.open('w', newline='') as source:
        writer = csv.DictWriter(source, fields, lineterminator='\n'); writer.writeheader()
        writer.writerows(sorted(rows, key=lambda row: (row['priority'], row['layer'], int(row['legacy_published_id']))))
    for key, file in inputs.items():
        if sha(file) != hashes[key]:
            raise ValueError('Review inputs changed: '+key)
    return {'schemaVersion': 1, 'status': 'review-queue-prepared-not-disposed', 'mapActivationAccepted': False, 'rows': len(rows), 'priorities': dict(counts),
            'approximatePlanningDistrictCounts': dict(district_counts), 'invalidPlanningPolygons': invalid, 'inputSha256': hashes, 'queueSha256': sha(temporary_csv),
            'missingRoadsCoveredByExistingClosureContract': closures,
            'acceptedRecords': 0, 'note': 'Queue preserves every missing published record. Midpoint/locality labels are approximate work planning, not official boundaries, source replacement identity, current imagery or gameplay acceptance.'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('comparison', 'changes', 'diagnostic', 'native-details', 'spatial', 'spatial-details', 'boundaries', 'localities', 'ownership', 'candidate-metadata', 'output', 'queue'):
        parser.add_argument('--'+name, type=Path, required=True)
    args = parser.parse_args()
    inputs = {file.resolve() for key, file in vars(args).items() if key not in ('output', 'queue')}
    outputs = {args.output.resolve(), args.queue.resolve()}
    root = Path(__file__).resolve().parents[2]
    if len(outputs) != 2 or inputs & outputs or any(file.is_relative_to(root/'public') or file.is_relative_to(root/'scripts') for file in outputs):
        raise ValueError('Review outputs cannot overwrite input geography or code')
    for file in outputs:
        file.parent.mkdir(parents=True, exist_ok=True)
    temporary_csv, temporary_output = None, None
    try:
        with tempfile.NamedTemporaryFile(dir=args.queue.parent, delete=False) as source:
            temporary_csv = Path(source.name)
        result = build(args, temporary_csv)
        result['queueFile'] = str(args.queue)
        with tempfile.NamedTemporaryFile(mode='w', dir=args.output.parent, delete=False) as source:
            temporary_output = Path(source.name); json.dump(result, source, indent=2); source.write('\n')
        os.replace(temporary_csv, args.queue); os.replace(temporary_output, args.output)
        print(json.dumps({'rows': result['rows'], 'priorities': result['priorities'], 'acceptedRecords': 0, 'mapActivationAccepted': False}))
    finally:
        for file in (temporary_csv, temporary_output):
            if file and file.exists():
                file.unlink()


if __name__ == '__main__':
    main()
