# Public entry and source-binding review

**24 October 2026 — local/offline evidence; v1 remains active.**

This closes two bounded WF-027/CITY-004 review tasks: inspecting current public
entry locations against the target's collision geometry, and establishing explicit
source bindings for the 11 curated aliases that a named/grid search could not
resolve. It does not approve a map release, physical admission or private property
access. No player accounts, saved positions or provider services are inputs.

## Entry cohort and results

[The generated report](public-entry-clearance.json) covers **143 anchors**:
136 actual public arrivals, four home entrances and three fictional game air
terminals. The generic `home` marker is excluded: it is not a player's property
door. Public arrivals use the existing authored arrival or active walking-graph
snap, exactly as intentional entry does today. These retained positions are
tested in both active and target packaged tile contexts; they are not re-snapped
to make the target pass.

All 143 endpoints are clear under the current flat-ground native-building,
authored and precinct collision contract, with a conservative 0.6 m player radius.
There are 130 clear straight approaches. Eleven more have bounded geometric
paths around existing obstacles, replayed segment by segment with refreshed
collision contexts. Two require other existing foot-allowed graph nodes:

| Entry | Alternate mapped approach node | Meaning |
| --- | --- | --- |
| Mahama / Airport Bypass railway bridge | `[-0.172002, 5.6188367]` | The nearest node is across the retaining wall; this node has a clear ground approach. |
| Unknown Soldier Memorial | `[-0.1921655, 5.5481501]` | The first ground-only curve fails at a precinct surface; this approach stays clear. |

These alternate nodes are **offline witnesses**. Runtime nearest-node selection,
player spawns and saved positions have not changed. A failed direct segment does
not imply that a gate is closed or that an obstacle should be removed. A geometric
route does not establish admission rights or an observed public pavement.

## Collision and work budgets

The probe calls the actual building/precinct physics. It retains native holes,
overhang rules, authored source ownership, walls, shelters and parked scenery.
The unreviewed target does not use the v1-only tile-envelope decoding shortcut.
Missing tile context, changed hashes and geometry refresh failures stay held;
the small runtime `refreshError` diagnostic prevents an audit from calling stale
collision data clear. Existing gameplay fallback behavior is unchanged.

Each source has a 24-tile decoded LRU. The cohort reads 131 distinct tiles per
map (416 disk reads with bounded eviction). Target tile and graph bytes must
match the immutable inventory. Inputs and tile hashes are rechecked before atomic
report publication. No GPU contexts or network requests are created.

Straight paths are sampled at at most 0.28 m intervals. Candidate curves use a
0.75 m grid, 24 m margins, an 80 m discovery window, at most 20,000 visited states
and a 100 m endpoint-distance cap. Every returned curve is rechecked using
refreshed runtime snapshots; discovery alone cannot pass. Alternative starts use
24 bounded walking-node queries and at most eight distinct candidates. They are
actual graph nodes, never arbitrary replacement points on open land.

The final cohort took **4.082 s**, with peak process RSS **556,122,112 bytes**
under a 768 MiB Node heap cap. These are offline costs, not browser frame times,
phone-memory acceptance or proof of continuous geometric clearance at every
possible timestep. The tools are not imported by the game frame loop.

## Explicit alias source bindings

[The alias report](saved-reference-alias-bindings.json) witnesses all 11 declared
bindings against both complete source snapshots, retaining 13 distinct native
shapes: 12 building shapes and the Polo land-use field. Two cathedral aliases
intentionally share the same building. Polo's field remains a land-use source;
it is not falsely claimed as an owned building extrusion.

[Declarations](../../scripts/city/save-reference-aliases.mjs) name the exact
curated ID and existing model package. The audit rebuilds those declarations from
maintained code, rejects empty/invalid source lists, validates typed target IDs
and compares normalized full contours including holes. It never chooses a nearby
name or rewrites a marker. Historical search namespaces remain unavailable; this
is explicit curated lineage, not recovered historical POI identity.

## Reproduce

Prepare the retained map bundle using the existing
[city pipeline](city-production.md). Then, from the repository root:

```sh
mkdir -p .cache/saved-map-transition
node scripts/city/build-save-alias-claims.mjs \
  > .cache/saved-map-transition/alias-claims.json
python3 scripts/city/audit-save-aliases.py \
  --claims .cache/saved-map-transition/alias-claims.json \
  --active public/maps/accra-v1 \
  --candidate .cache/city-production/accra-20261022-retained-candidate \
  --bundle .cache/city-production/bundles/accra-20261022-v3 \
  --output docs/realism/saved-reference-alias-bindings.json
node --max-old-space-size=768 scripts/city/audit-entry-clearance.mjs \
  --active public/maps/accra-v1 \
  --target .cache/city-production/bundles/accra-20261022-v3 \
  --output docs/realism/public-entry-clearance.json
node --test tests/entry-clearance.test.mjs tests/native-tile-bounds.test.mjs \
  tests/saved-reference-catalog.test.mjs
```

Thirteen new regressions cover courtyard holes, neighbours, overhangs, blocked
direct/curved approaches, sealed courtyards, refreshed-context replay failure,
missing/corrupt contexts, immutable inventory changes, bounded graph-node queries
and explicit/nonempty source bindings. Together with native-query and reference
tests, 25 focused checks pass. All **292 repository smoke tests**, maintained-doc
links, file safety, whitespace and production build pass. Restored local preview
serves the game and exact collision-module source on3002 (HTTP200/hash match).
No new browser frame-time or physical-phone capture is claimed.

## Remaining acceptance

The cohort does not inspect actual private saved positions, ownership/invites,
moving traffic, environmental trunks, water traversal, shared DEM grounding,
current street imagery or every possible approach. Target source ownership and
T3 cover dispositions remain separate. D1/operator/checkpoint coordination,
recovery UI, shared journeys, actual regional gameplay and physical phones are
still required. See the [migration contract](map-version-migration.md).
