# Accra city production pipeline

**Local implementation checkpoint, 23 October 2026. Not a city completion or deployment claim.**

The maintainer authorized autonomous, ongoing construction of the complete city,
including ordinary properties, roads, vegetation, waterways, ground and playable
systems. Current photos, Street View and fresh native map data must guide the
work. Terrain should represent real hills, valleys, slopes and plains. Routine
implementation decisions are delegated; publishing releases and changing account
access are not.

## Current priority — 24 October 2026

**Construct one complete area, then the next.** World structures, infrastructure,
environment and everyday life come before dedicated optimization. Active area:
**Osu**, starting with the unfinished Independence/civic/Castle coast batch.
Read [the sequential workflow](town-by-town-construction.md);
`npm run city:production -- next` selects this construction batch ahead of older
performance/preparation phases. Keep basic budgets and repair blocking failures.
Construction completion and later performance acceptance remain separate.

## Resume here

- [Production state](city-production-state.json): ordered phases, next action,
  last completed generation run and explicit unknown acceptance counts.
- [Source policy](city-source-policy.json): photo currency, native IDs, surfaces,
  height data, provenance and acceptance. Upload/copyright dates do not establish
  when a photograph was captured.
- [Native production index](city-production-index.json): accounting cells and
  source checksums. Indexing a building does not verify its architecture.
- [Locality planning register](accra-town-progress.csv): 630 maintained planning
  records, with names/aliases/fringe gaps; not an exhaustive address census.
- [Fresh regional candidate](regional-map-candidate-summary.json): staged map
  extraction and current locality points, not activated runtime geography.

The hourly **Build Worldfolk Accra city** continuation is attached to the current
maintainer task. Its schedule is local app state, not a repository credential or
a release mechanism. Runs should report meaningful batches and preserve ongoing
edits. Do not create overlapping production jobs.

For bounded multi-property construction, use the [block-production workflow](block-production.md)
and [Finance Drive–Finance Close pilot](block-production-pilot.md). `npm run city:block -- plan`
accounts for every native feature in that pilot; `build` resumes hash-checked
construction stages, and `verify` rechecks their real outputs. These commands
prepare construction and do not accept a block, activate geography or deploy.

```sh
npm run city:production -- status
npm run city:production -- next
npm run city:production -- refresh
npm run city:production -- verify
```

`refresh` regenerates the current offline index/environment and runs focused
checks. `verify` checks prepared outputs without network access. Both acquire
`.cache/city-production/run.lock` exclusively and write atomic checkpoints; a
lease is never silently stolen. An interrupted run requires inspecting its PID
and work before removing a stale lease. These commands do not infer that every
phase is complete or download/activate a new map automatically.

## Current prepared batches

### Existing map: production index and inferred environment

The released map input remains the existing October extract. The production
index covers 1,546 accounting cells and 664,218 building records, 99,969 roads,
2,744 landuse records, 682 water areas and 2,638 waterways. The 492 source IDs
owned by authored scenery are an ownership count, not accepted buildings.

Offline sampling within mapped wood/scrub/grass has produced 629 bounded chunks:
15,411 estimated trees, 1,636 shrubs and 1,355 grass clumps, totalling 271,853 gzip
bytes. It excludes building/road/water geometry, polygon holes and protected
authored scenery. Individual positions, species and heights remain inferred.
The original instanced model, bounded decoder and matching trunk collider
records are tested. The local 3D world now streams this environment with two
concurrent requests, up to nine desktop / four mobile selected chunks, and an
18 / eight chunk decoded cache. This wiring is local and undeployed.

CITY-003 now wires cancellation, reuse/disposal, trunk collisions, shared
construction/shader preparation and prepared-entry readiness into the actual
world. CPU construction runs through the existing render preparation queue.
Visual models and physics publish together on the render pump; travel, exit
and stale promises cannot publish old trees. Trunks remain non-door obstacles
and do not block elevated decks above their height. Loading excludes a small
player/vehicle safety bubble, including length-based clearance for long vehicles.
A final current-body check rejects stale candidates whose trunks would appear
inside a player or vehicle that moved during loading. Trees have branching trunks and irregular crowns,
still an inferred baseline rather than species-specific surveyed models.

The four-draw cap and up to 100,000 / 35,000 instance vertices are reserved
inside the unchanged static landmark-stream budget. These limits do not measure
the full scene cost: generic map geometry, actors and other existing furniture
still need complete frame-time/draw evidence. Local instantiated maximum costs
are 84,864 / 29,664 instance vertices and 49,152 / 18,432 matrix bytes.
Chunk cache accounting reports decompressed JSON payload bytes, not measured
JavaScript heap. Cached rows are bounded at 4,608 / 2,048 by the entry/count caps;
actual device heap remains a separate measurement.
Actual player-session entry, continuous visits, 2D/3D transitions and real-phone
acceptance remain open. Terrain has not been enabled.
The [vegetation review](../../public/game/benchmarks/environment-visual.html)
uses the actual stream/preparation/physics modules in an isolated original-geometry fixture, not a realistic forest acceptance or
gameplay/physical-phone benchmark.

### Fresh native map candidate: 22 October 2026

[Source pin](map-source-candidate.json): Geofabrik's immutable
`ghana-261022.osm.pbf`, data through **22 October 2026 20:21:33 UTC**. Downloaded
116,552,765 bytes; provider MD5 and recorded SHA-256 checked. Raw data and pinned
build-only Python tools live in ignored `.cache/`.

Native Greater Accra extraction identifies 29 district polygons and bounds
`[-0.5197049, 5.4706519, 0.6722593, 6.1076145]`. The candidate contains:

| Layer | Records |
| --- | ---: |
| Buildings | 689,952 |
| Roads / paths | 107,497 (including connector context) |
| Landuse | 4,087 |
| Water areas / waterways | 816 / 2,843 (including derived ocean) |
| Mapped trees / tree rows / hedges | 7,195 / 15 / 5 |
| Explicit surface polygons | 283 |
| Named locality points | 532 |

Only 67 road records have a mapped width and 1,048 have sidewalk tags. Missing
surface data stays unknown: a road class is not proof of asphalt, and a park or
residential zone is not proof of uniform grass or paving. Preserve these gaps
and obtain dated component references rather than silently paint defaults as
verified surfaces.

The candidate has **not** replaced published tiles, the routing graph, search
data, generic building ownership or saved lives. Before versioned activation,
diff native IDs/contours against authored ownership, reconcile official district
coverage, review cross-boundary connectors and retain offshore/coastal geometry.
The old and new extract extents differ; count differences are not new buildings.

Builders (explicit preparation only):

```sh
node scripts/city/fetch-map-source.mjs
.cache/city-map-tools/bin/python scripts/city/extract-region.py
.cache/city-map-tools/bin/python scripts/maps/extract.py \
  .cache/city-production/sources/ghana-261022.osm.pbf \
  .cache/city-production/accra-20261022-retained-candidate \
  --region-json .cache/city-production/regional-boundaries.json \
  --source-url https://download.geofabrik.de/africa/ghana-261022.osm.pbf \
  --source-pin docs/realism/map-source-candidate.json \
  --legacy-manifest public/maps/accra-v1/manifest.json
python3 scripts/city/summarize-map-candidate.py \
  --candidate .cache/city-production/accra-20261022-retained-candidate
npm run city:map-audit -- --candidate .cache/city-production/accra-20261022-retained-candidate
# The build-only tools are osmium==4.3.1 and shapely==2.2.0.
```

### Native identity and authored compatibility — 24 October 2026

The rebuilt candidate preserves published feature IDs and adds `osm_type` /
`osm_id` lineage. Area IDs in the released extract use **osmium area IDs**:
`2 × native ID`, plus one for a relation. A raw OSM way ID is a different
identifier; never substitute it in an authored ownership list. Road and node
IDs retain their native namespaces. Search records now use typed native keys,
so unrelated nodes and areas with the same numeric feature ID cannot overwrite
one another. Source metadata pins the dated provider URL, not `ghana-latest`.

[Compatibility audit](regional-map-compatibility.json) compares **115 packages
and 494 claimed IDs** against the active extract. Ring start/winding and
polygon ordering are normalized; holes and every coordinate value remain part
of the comparison. `16` versus `16.0` is not a physical height change.

- **490 present building IDs retain identical footprints**: 466 have compatible
  physical fields and 24 expose newly retained roof/material/level fields.
  Newly retained tags do not establish when a structure changed or override
  photographs without review.
- **Two T3 parking-cover records are absent**: feature IDs `2420018458/60`
  (native ways `1210009229/30`). Direct inspection also did not find those ways
  in the pinned country snapshot. This is not proof of physical demolition.
  Review current T3/closed-parking references before changing the authored
  covers or their collision.
- Two claims are not active building records: Unknown Soldier
  `1055196850` is a POI anchor; City Galleria `1137453837` is a documented raw-way
  compatibility alias, with actual area `2274907674` present in both extracts.
  Keep these dispositions distinct from a missing building.
- 29 packages have no claimed building IDs (including roads, parks and outdoor
  objects). Their appropriate road/point/land ownership and acceptance still
  need review; absence of a building claim does not mean complete coverage.

Both candidate summary and audit stream the regional layer arrays. Their
observed decoder buffer peaked at **132,518 characters** for the roughly
436 MiB uncompressed candidate document. This measures the decoder buffer,
not total process memory, runtime transfer, GPU cost or gameplay performance.
The audit also validates every typed native ID against the published ID scheme.
An 8 Mi-character feature cap rejects unexpectedly large inputs. Active source
archives remain processed in their existing bounded 50,000-record chunks.

`npm run city:map-audit` is read-only for active maps and writes an audit report;
it **does not activate the candidate**. Source URL/hash mismatches fail before
writing reports. It does not establish current facade appearance or resolve absent
T3 source records. No compatibility result is a city completion percentage.

### Independent native road/coast witness — 24 October 2026

The connected candidate preserves complete consecutive native edges at district
boundaries. Its 107,497 road records include 105,912 wholly within the legal
region, 249 spanning region/context and 1,336 context-only records. The legal
building denominator is not expanded by the connector/offshore display envelope.

Run the independent native witness with the pinned build-only environment:

```sh
.cache/city-map-tools/bin/python scripts/city/audit-regional-context.py \
  --candidate .cache/city-production/accra-20261022-retained-candidate \
  --native-source .cache/city-production/sources/ghana-261022.osm.pbf \
  --source-pin docs/realism/map-source-candidate.json \
  --controls scripts/city/coast-audit-controls.json \
  --output .cache/city-production/native-context-audit.json
node --test tests/city-regional-geometry.test.mjs
```

This tool rehashes the actual country source, checks retained node coordinates,
consecutive native edge multiplicity, access/one-way flags, retained turn rules,
render/graph agreement and display bounds. Two OSM streaming passes avoid a
complete-country location cache. Regional graph/provenance tables remain in
build-time memory; this is not a frame-loop operation. Native coastline sides
are sampled independently against the produced ocean. Named dry/sea controls
are sanity checks, not current imagery or survey evidence. Input hashes are
checked again before atomically replacing a report; failed audits preserve the
previous report.

The fixture rejects altered coordinates/bounds, invented segments, wrong access,
fake restrictions, mismatched rendering, incorrect coastal water and a bad source
pin. These Python/osmium/Shapely fixtures skip when the explicit build environment
is unavailable; a skipped fixture is not successful geographic validation.
The [native witness report](regional-map-native-context-audit.json) records the
actual full-candidate run. It does not prove completeness of omitted OSM roads
or exact private/non-routing geometry. Official MMDA/locality reconciliation,
missing T3 references, saved-life/client/server migration, shared terrain and
actual regional gameplay/device acceptance remain separate gates.

The [immutable bundle](regional-map-bundle-summary.json) is prepared locally,
with all inventory hashes verified. See the [map build guide](../../scripts/maps/README.md)
for batch sizes, heap/disk constraints, output locks and activation separation.

### Official census identity crosswalk — 24 October 2026

The [GSS reconciliation](district-reconciliation.md) now matches all 29 planning,
OSM and official census district identities. Original WGS84 shapefile metrics
compare 28 valid pairs; Ada East has an original GSS self-intersection and is
not repaired. Quantized TopoJSON introduces two additional invalidities, so it
is retained as a diagnostic rather than the comparison geometry. Tema, Ablekuma
West, Tema West and Ga Central show substantial source disagreements. Neither
identity matching nor overlap ratios prove current legal boundaries, exhaustive
community coverage or city completion. Raw GSS geometry stays in research cache.
The [crosswalk CSV](district-reconciliation.csv) keeps stable planning/native IDs.

### Shared release contract and migration coverage — 24 October 2026

Client tiles/search/routing, server services and movement bounds now share one
build-selected release definition. HTTP/socket compatibility checks stop mixed
map versions before movement/checkpoint writes; exact untagged v1 clients still
work. The active release remains v1. See the
[migration guide](map-version-migration.md) and [generated plan](map-migration-plan.json).
The historical v2 excluded a southern display strip; prepared v3 now contains the
legacy envelope. The [legacy source audit](legacy-source-coverage.json) separates
old outside-region features from fresh support. V3 has 689,952 region-intersecting
plus 2,226 legacy-only buildings, 110,178 total roads and 10,855 tiles. All 10,884
inventory hashes verify; this does not accept every changed native ID or route. Persistent position/trip
versioning, expanded-area rollback, T3 references and actual regional acceptance
are not completed by this protocol change.

### Real terrain preparation

[Terrain summary](terrain-generation-summary.json) and
[local manifest](../../public/game/assets/terrain/manifest.json) describe 112
DEM chunks covering the candidate regional envelope. There are 135 pinned
provider source tiles including edge samples. The prepared data occupy
**3,601,654 gzip bytes** at approximately **38.02 m sample spacing**.

Source: [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/),
using the documented [Terrarium encoding](https://github.com/tilezen/joerd/blob/master/docs/formats.md).
Retain [provider attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md),
per-tile URLs, checksums and provider modification dates. Tile modification and
our review date do not establish acquisition date. This merged historical DEM
is not a current ground survey; the exact per-tile vertical datum remains a
control/acceptance gap. SRTM/GMTED2010 and NOAA ETOPO1 have separate source terms;
the original code licence does not replace them.

The source contains an implausible deep negative stripe at a Greenwich tile
seam. An independent Sharp PNG decode confirmed the input artifact. Preserve
the pinned raw samples; the output flags heights outside a conservative regional
review range `[-250,1500] m` as no-data. The 2,722 flagged samples include shared
edges, not 2,722 distinct surveyed points. This catches the observed stripe, but
is **not** an exhaustive accuracy/shoreline check or permission to invent repairs.

Terrain output uses 257 × 257 signed integer grids with a shared east/south
sample, in decimetres. Quantization to 0.1 m is storage precision, not positional
or elevation accuracy. Bilinear sampling agrees at borders; missing data returns
`null`, not a fabricated flat height. The sampler is capped at 12 tiles
(3,170,352 decoded bytes). Narrower device budgets can be selected. GPU review
meshes use 4,225 vertices per tile on desktop or 1,089 in the lower-detail mode,
without an extra renderer, lighting or shadow pass in the model itself.

```sh
npm run city:terrain               # explicit bounded public-data download/build
npm run city:terrain -- --offline   # rebuild from verified local source pins
node --test tests/city-terrain.test.mjs
```

The [terrain review fixture](../../public/game/benchmarks/terrain-visual.html)
uses true vertical scale and height colours, **not** reference-verified grass or
bare-ground textures. It is separate from gameplay. Terrain is deliberately
not enabled in the real world until one shared height contract covers:

1. Ground mesh / map terrain, coastline, water levels and no-data handling.
2. Generic and authored footprints/foundations and sloping approaches.
3. Road profiles, bridge clearance, tunnels, kerbs, drains and stairs.
4. Trees, props, people, vehicles, camera target and multiplayer height rules.
5. Collision, prepared entry, bounded streaming and comparable gameplay captures.

Small kerbs, gutters, road cuts, stairs and every minor mound are below this
DEM's useful resolution. Build those separately from verified geometry and
references. Do not exaggerate city hills or make scenery float to demonstrate
terrain quickly.

## Completion and next work

CITY-001/002 preparation has tests. CITY-003/004/006 is in progress; CITY-005/007/008
is outstanding. No whole-city percentage or accepted-building denominator is
established. All-area signoff remains open, alongside WF-023 entry/resume,
WF-024 fixed gameplay captures, social/persistence acceptance and WF-002 real
phones. The earlier runtime release is unchanged by this local work.

## Whole-area candidate accounting

Use `npm run city:area -- status osu`, `build osu` and `verify osu` for the
[source-pinned area ledger](areas/osu-inventory.md). Build/verify share the
production lease and preserve the active map, Osu and Finance pilot. The current
municipal enclosure is a reconciliation context, not an accepted Osu boundary
or completion denominator. The linked four-cell civic packet is a review queue,
not construction authorization or area sign-off.
