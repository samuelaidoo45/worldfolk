"""Build a lossless place-planning snapshot, not a claim of exhaustive city coverage.

The maintained area inventory owns area-wide acceptance. Explicit links identify
scoped work but never turn one model into a surveyed neighbourhood. Unknown whole
area denominators remain blank, rather than assigning arbitrary Partial = 50%.
"""
import csv
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOC = ROOT / 'docs/realism'
DATE = '2026-10-23'
GATES = ['homes', 'shops_food', 'workplaces', 'schools_worship', 'health_services',
         'transport', 'streets_paths', 'ground_water', 'people_activities', 'performance_sync']

def read(name):
    with (DOC / name).open(newline='') as f:
        return list(csv.DictReader(f))

def write(name, rows):
    with (DOC / name).open('w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        w.writeheader()
        w.writerows(rows)

areas = read('neighbourhood-coverage.csv')
supplements = read('accra-town-supplements.csv')
links = read('accra-town-work-links.csv')
work = {r['id']: r for r in read('coverage-work-items.csv')}
assert len({r['id'] for r in areas}) == len(areas)
assert len({r['id'] for r in supplements}) == len(supplements)
area_names = {r['name'] for r in areas + supplements}
for link in links:
    assert link['area_name'] in area_names, link
    assert link['work_id'] in work, link
assert len({(r['area_name'], r['work_id']) for r in links}) == len(links)
# Do not silently count nearby Eastern Region places as Greater Accra towns.
fringe_review = {'Nsawam', 'Adoagyiri', 'Sakyikrom', 'Berekuso', 'Kitase', 'Peduase',
                 'Gyankama', 'Adamorobe', 'Fotobi', 'Obodan', 'Nsumia'}
rows = []
for a in areas + supplements:
    is_map = a['id'].startswith('AREA-')
    applicable = [k for k in GATES if a.get(k) != 'Not applicable']
    accepted = sum(a.get(k) == 'Verified' for k in applicable)
    scoped = [r for r in links if r['area_name'] == a['name']]
    ids = sorted({r['work_id'] for r in scoped})
    active = [i for i in ids if work[i]['status'] == 'In progress']
    complete = [i for i in ids if work[i]['status'] == 'Complete']
    status = ('Scoped Partial implementation linked; area-wide survey pending' if active
              else 'No active scoped work linked; area-wide survey pending')
    if a['name'] == 'Dzorwulu':
        status = 'Aggregate parent scope only; detailed Dzorwulu implementation not established'
    same_name = [p['id'] for p in areas + supplements if p['name'].casefold() == a['name'].casefold() and p['id'] != a['id']]
    rows.append(dict(
        id=a['id'], name=a['name'], record_kind=a.get('map_type', a.get('kind', 'community')),
        source_set='Existing map-label inventory' if is_map else 'Supplement / production scope; reconciliation pending',
        group_context=a.get('group_context', 'Resolve production boundary and MMDA'),
        longitude=a.get('longitude', ''), latitude=a.get('latitude', ''),
        geography_status=('Regional-fringe boundary check; do not assume Accra proper' if a['name'] in fringe_review
                          else a.get('geography_status', 'Map point only; municipal and survey boundary unverified')),
        aliases=a.get('aliases', ''), same_name_records='; '.join(same_name),
        whole_area_completion_percent='',
        percentage_status='Not measurable: complete area/address/road denominator and acceptance evidence unavailable',
        verified_area_gates=accepted, applicable_area_gates=len(applicable),
        verified_area_signoff_percent=round(100 * accepted / len(applicable), 1) if applicable else '',
        signoff_definition='Share of applicable whole-area checklist gates Verified; not share of buildings, land or work completed',
        implementation_status=status, linked_work_items='; '.join(ids),
        active_work_items=len(active), completed_linked_work_items=len(complete),
        link_scope_notes='; '.join(sorted({r['basis'] for r in scoped})),
        pending_scope='Boundary + complete address/block/road inventory; homes; shops/food; workplaces; schools/worship; health/services; transport; paths/streets; terrain/water; people/activities; physics/performance/sync',
        next_action=a.get('next_action', 'Survey every street/address and reconcile neighbouring boundaries.'),
        source_url=a.get('source_url', 'docs/realism/neighbourhood-coverage.csv'),
        source_period=a.get('source_period', 'Committed map extract / maintained area record'),
        reviewed=DATE,
    ))
rows.sort(key=lambda r: (r['name'].casefold(), r['id']))
assert len(rows) == len(areas) + len(supplements), 'Never drop a source record during reconciliation'
assert {r['id'] for r in rows if r['id'].startswith('AREA-')} == {r['id'] for r in areas}
write('accra-town-progress.csv', rows)
linked = {r['work_id'] for r in links}
summary = dict(
    as_of=DATE, exhaustive=False,
    limitation='All source records retained; neither the map extract nor supplementary community lists establish every current Greater Accra settlement or boundary.',
    map_area_records=len(areas), supplement_records=len(supplements), planning_records=len(rows),
    unique_names=len({r['name'].casefold() for r in rows}),
    distinct_places='Unknown; aliases, same-name locations, overlapping areas and production zones need geographic reconciliation',
    map_type_counts=dict(Counter(r['map_type'] for r in areas)),
    administrative_checkpoints=len(read('accra-administrative-coverage.csv')),
    map_areas_with_verified_whole_area_gates=sum(any(a[k] == 'Verified' for k in GATES) for a in areas),
    whole_area_percentages_measurable=0,
    scoped_work_items=len(work), work_status_counts=dict(Counter(r['status'] for r in work.values())),
    work_items_started_percent=round(100 * sum(r['status'] == 'In progress' for r in work.values()) / len(work), 1),
    work_items_started_definition='In progress inventory entries / all inventory entries; not city or town completion, land area or construction coverage',
    active_work_not_linked=sorted(r['id'] for r in work.values() if r['status'] == 'In progress' and r['id'] not in linked),
    area_scope_fields=GATES,
    next_checks=['Obtain current MMDA boundaries and complete community registers for all 29 checkpoints',
                 'Separate Greater Accra from Central/Eastern fringe and retain connector coverage explicitly',
                 'Resolve spelling aliases and same-name settlements by stable source ID/coordinates',
                 'Survey all named and unnamed blocks, roads, plots, water/coast/infrastructure and public approaches',
                 'Attach atomic implementation units, acceptance evidence and deployed/local versions before calculating coverage'],
)
(DOC / 'accra-town-progress-summary.json').write_text(json.dumps(summary, indent=2) + '\n')
# A readable export accompanies the sortable CSV. Numbering is records, not towns.
lines = [
    'WORLDFOLK — ACCRA TOWN / NEIGHBOURHOOD / SETTLEMENT COVERAGE',
    'Reviewed: ' + DATE,
    '',
    'SCOPE: Broad Greater Accra planning, plus explicitly flagged regional fringe.',
    f"{len(rows)} planning records = {len(areas)} existing map-area labels + {len(supplements)} supplementary source/production records.",
    'This is NOT a certified exhaustive locality census or a count of distinct towns.',
    'Aliases, same-name settlements, city parents and overlapping production areas are retained for reconciliation.',
    '',
    'PERCENTAGES',
    '- Whole-area completion: NOT MEASURED. A complete boundary/address/block/road denominator is missing.',
    '- Verified area sign-off: applicable whole-area checklist gates marked Verified / applicable gates.',
    '- 0% sign-off does NOT mean there are no buildings, map data, shared systems or scoped models.',
    '- Partial work is described separately; no invented Partial=50% or area-wide estimates.',
    f"- {summary['work_status_counts'].get('In progress', 0)} / {summary['scoped_work_items']} work packages are In progress ({summary['work_items_started_percent']}% started). This is NOT the percentage of Accra built.",
    '',
    'ALL 29 ADMINISTRATIVE COVERAGE CHECKPOINTS',
]
for a in read('accra-administrative-coverage.csv'):
    lines.append(f"{a['id']} | {a['name']} | capital/context: {a['capital_context']} | whole-area %: not measured | verified sign-off: {a['verified_area_signoff_percent']}%")
lines += ['', 'ALL RETAINED PLANNING RECORDS — ALPHABETICAL',
          'Full coordinates, source URLs, aliases, remaining scope and work IDs are in accra-town-progress.csv.', '']
for number, r in enumerate(rows, 1):
    lines.append(f"{number:03}. {r['name']} [{r['id']}; {r['record_kind']}]")
    lines.append(f"     Whole-area completion: NOT MEASURED | verified area sign-off: {r['verified_area_signoff_percent']}% ({r['verified_area_gates']}/{r['applicable_area_gates']} gates)")
    lines.append('     Work: ' + r['implementation_status'])
    if r['linked_work_items']:
        lines.append('     Scoped inventory links: ' + r['linked_work_items'])
    if r['same_name_records']:
        lines.append('     Same-name record(s), do not merge without location: ' + r['same_name_records'])
    lines.append('     Geography: ' + r['geography_status'])
    lines.append('')
lines += ['KNOWN COMPLETENESS GAPS', *['- ' + text for text in summary['next_checks']], '',
          'Game code/assets were not changed by this tracker. Existing local and deployed work remain distinct.']
(DOC / 'accra-town-progress.txt').write_text('\n'.join(lines) + '\n')
print(json.dumps({k: summary[k] for k in ['map_area_records', 'supplement_records', 'planning_records', 'administrative_checkpoints', 'whole_area_percentages_measurable', 'work_items_started_percent', 'active_work_not_linked']}, indent=2))
