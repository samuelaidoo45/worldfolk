# Connected civic frontage: complete released-source survey

**Reviewed4November 2026. Source-reconciled construction preparation; estimates are not accepted properties.**

The [full native survey](osu-civic-frontage-survey.json), [component queue](osu-civic-frontage-work.csv)
and [north-up source diagram](osu-civic-frontage-native.svg) reconcile the next
larger civic frontage envelope. They retain all **133 released building** and
**93 released road/path** identities that actually intersect it. All rings,
courtyard holes, unequal fragments, whole crossing geometry, source properties
and published/raw native IDs remain preserved. These are not accepted properties,
finished infrastructure or a legal Osu/address denominator.

The [earlier municipal cell packet](osu-civic-candidate-batch.json) grouped home
cells and both source versions (128 building /71 road candidates). It was not a
whole-geometry survey. This new preparation uses the **released v1 geometry**,
actual intersection and all crossing records, instead of treating that home-cell
list or the narrower authored context as the construction denominator. Prepared
v3 records remain separately queued; no map version or saved geography changes.

## Reconciled findings

The envelope is approximately512m square, derived from accounting cells
`87_64`, `88_64`, `87_65`, `88_65`, with exact longitude/latitude bounds in the
JSON. The choice is a construction review scope, not a legal boundary. It retains:

- **31 Finance pilot links**, including their exact dispositions, context reasons,
  original native geometry and declared component work. Main Finance parcel
  `16546541` stays a separate unfinished/context assignment. Nothing is reset to
  planned or counted complete because it has an existing model.
- **156 records** already in the authored civic-context map:96buildings/60roads.
  All their native geometry hashes match the complete released sources.
- **70 additional records outside that authored context**:37buildings/33roads.
  These may still appear as generic map geometry in other game views. The audit
  does not assert they are absent from the whole game, demolished or new builds.
- **1,560 declared component slots** for records outside the existing pilot,
  covering structure/roof/facade/boundary/ground/access/activity/persistence and
  road/pavement/drain/crossing/transport/utilities/vegetation/ground. The current queue retains1,408 wholly planned slots;152 have explicit partial-estimate or open-review bindings. These are tasks and scoped records, not accepted properties or a whole-town completion percentage.

Ordinary unnamed properties remain explicit alongside snapshot names such as
Ministry of Women & Children's Affairs (`10518689`), Ministry of Lands and Natural
Resources (`413669996`) and Ministry of trade and industry (`1275502154`). Names,
heights and use labels are source fields; none establish a present occupant or
surveyed appearance. The legacy snapshot lacks per-building mapped/default
height provenance. Preserve its numeric height value without calling it measured
or assuming recurring4.5m values are verified architectural heights.

Only existing native-matched model/pilot reference IDs are retained as declared
leads. New components stay unbound/planned; no reference is applied merely because
an institution has the same name. [Official research leads](osu-civic-source-leads.json)
record exact URLs, unknown capture/publication/upload dates, inspection limits
and rights. Search metadata and the May2025Finance newsletter text are not inspected
current exterior photography. No photograph pixels, tenants, doors or private
admission are fabricated. Existing current-image gaps remain open.

## Reproduce

```sh
node scripts/city/prepare-civic-frontage.mjs prepare
node scripts/city/prepare-civic-frontage.mjs verify
node --test tests/civic-frontage-survey.test.mjs tests/city-area-inventory.test.mjs
```

The trusted recipe uses Node22 and the existing production lease. It scans all
664,218 released building and99,969road source records, using actual polygon and
segment intersections. Matching IDs remain separate by layer/native type;
a road never inherits a same-number building's owner. Duplicate records and
unequal source fragments remain accounted for. Polygon and MultiPolygon holes
are preserved, and roads with both endpoints outside the review rectangle are
included when they cross it. No source bounds, native rings or routes are altered.

Source bytes and declared ownership are checked before preparation and all pinned
files are rehashed after the scan. Outputs are staged and the JSON is renamed
last; a failed initial preparation leaves the previous report intact. Verify
independently rebuilds all three outputs into a temporary folder and requires
byte-for-byte matches. Component queue and SVG are derived views of the JSON;
use verify to detect interrupted/stale outputs. The SVG is a source diagram,
**not a game screenshot or photographic comparison**. OSM-derived data retains
OSM contributors / ODbL attribution and separate research-source rights.

## Verification and next construction

Fourteen focused checks (five new survey checks plus nine area-inventory checks)
pass without skips, and the existing600smoke checks pass. A separate Shapely2.2 /
GEOS scan independently finds exactly226keys and checks every original geometry
and source-properties object against the report, with no missing/extra records.
The native source is not merely inferred from generated civic files. No runtime
assets, ownership, actor/input/loading/save/access code or DEM is changed; no
browser/device/phone performance or current visual acceptance is claimed.

Next, construct native-matched adjoining frontages in connected groups using this
complete source inventory. Prioritize the37building/33road gaps with dated
Street View/photos/video and exact original plate/approach matching; source
names alone are insufficient. Keep all31pilot links and held/current/private
component work open. Terrain, exact pavement/soil/grass extents, drains, vegetation,
utilities and playable life need their own geometry/source and connected reviews.
Use bounded spatial assets and existing limits, including the current675vertex
connected headroom, rather than raising gates or placing everything into the
old civic package. Finish the active Osu civic/coastal work before another locality.
No construction completion, runtime activation, release, purchase or login occurs
through this survey tool.

## 31 October construction update — separate Lands frontage

[Native413669996](../lands-starlets-frontage.md) now has a separate historical
south-frontage exterior, two-draw near/distant models and solid native-footprint
collision. Existing civic context remains96buildings/60roads; the37building/33road
outside-context count is not erased, but this separate estimate is recorded
explicitly. The source scan retains1,560outside-pilot component slots:1,556planned,
two built estimates and two review-open entries. All31pilot links stay unchanged.
The August 2024source does not certify current condition or complete the property.

## Native wing / selected fence correction

The [updated Lands package](../lands-selected-boundary.md) assigns the visible
portal/facade to southern413669876and retains northern413669996as neutral context.
Both source outlines and prior owners are preserved; only the previously unowned
southern source gets the existing package owner. The first northern-only facade
binding is superseded. The selected fence does not complete a perimeter or grant
admission. Native source counts are unchanged; separate authored work and component
review states in the machine ledger are authoritative. Whole Osu/current-condition
and property/connected acceptance remain open.

## Existing Starlets ensemble reconciliation —4November 2026

[Four native records and loading repair](../starlets-ensemble-accounting-and-loading.md) recover13 already authored historical component estimates and19 open reviews from32 planned placeholders. This adds no building, owner or accepted property. The226native records / 1,560 component slots stay fixed; 1,408 slots remain wholly planned. Complete geometry and all other records remain unchanged. The low-confidence Liberia window candidates remain held.
