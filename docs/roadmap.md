# Roadmap and contributor task backlog

**Updated 24 October 2026.** This is a source-controlled planning backlog. IDs below are not GitHub issue numbers. Claim a task by opening/linking an issue and identifying its scope; acceptance is verified in a PR. No task is assigned automatically.

Worldfolk remains a playable prototype. The immediate priority is sequential, reference-guided construction of complete playable areas, with ordinary buildings, infrastructure, environment and everyday life. Dedicated performance optimization follows world construction. Million-player operation and city-wide photorealism are not verified capabilities.

## Priorities

**23 October update:** the maintainer authorized ongoing whole-city production,
with current imagery/map evidence and real terrain. Follow the
[production state and gates](realism/city-production.md); indexed buildings,
generated vegetation and prepared DEMs do not close city or gameplay acceptance.

1. **Complete the active area:** Osu, starting with the unfinished Independence/civic/Castle coast precinct, then its ordinary neighbourhood blocks. Build infrastructure, environment, appropriate interiors and daily life with current references. Follow [town-by-town construction](realism/town-by-town-construction.md) and `npm run city:production -- next`.
2. **Advance sequentially:** reconcile the next adjacent locality after the active area's construction review. Preserve all existing airport/mall work; do not open unrelated districts in parallel.
3. **Keep basic playability:** fix only construction-blocking crashes, loading/input failures, save corruption or route/collision defects; respect existing package/resource bounds.
4. **Dedicated optimization after construction:** retain the performance, phone, cold-load and multiplayer acceptance backlog below. These tasks no longer choose the next world-building item. Construction completion does not certify performance.

## Deferred gameplay acceptance — recorded 23 October 2026

The maintainer reaffirmed construction-first, one-area-at-a-time work on
24 October. These verification items remain deferred except blocking failures. The 23 October release is not accepted as smooth gameplay.
Run the following before closing WF-001 / WF-002 / WF-003:

- **WF-023 — prepared entry and resume:** exercise Enter World and Continue Story
  with cold/warm assets, failed loads, Retry, Back to City and a saved resting
  home. The cover must stay opaque until the selected scene has rendered;
  controls must unlock once, with profile/location/rest preserved.
- **WF-024 — repeatable gameplay route:** record three uninterrupted captures per
  build, walking/running/turning at Independence Square and driving from Accra
  Mall toward the airport. Keep device, route, camera, cache and power settings
  fixed; compare p50/p95/p99/max, long tasks and input response. Optimize the
  largest measured stalls, then repeat that route.
- **WF-002 — real phones:** run separate portrait/landscape and warm-device
  sessions on a named Android phone and iPhone after desktop route verification.
  Viewport emulation does not satisfy this item.

## Open engineering tasks

| ID | Priority / lane | Scope | Acceptance criteria |
| --- | --- | --- | --- |
| WF-001 | P1 · performance · partial | Trace remaining main-thread stalls and repeat a fixed gameplay route | [Simulation CPU tuning](realism/simulation-performance.md) and [main-thread/worker tuning](realism/browser-main-thread-performance.md) record isolated gains and bounded NPC construction. A valid 23 October local gameplay capture fails acceptance: p95 65.9 ms, p99 522.9 ms, 43 settled intervals over 100 ms. LoAF attributes 27.38 s to the gameplay callback. Schema-4 operation evidence identified collision refresh and vehicle movement; local indexed ownership/terrace fixes preserve fixture results. A local prepared-arrival cover now waits for selected scene readiness before revealing entry; visual acceptance remains open. Latest 24 October valid square retest: p95 16.2 → 12.8 ms after safety-query pruning; maxima 109.6 → 127.9 ms, so spikes persist. District refresh (84 ms), road surface (62.1 ms) and stadium near construction (123.5 ms) remain targets. Auto-drive and home transport arrival work locally; full multiplayer, controlled comparisons, cold-load, GPU/memory and phone evidence remain required. |
| WF-002 | P1 · QA | Run physical-phone portrait/landscape benchmark | Complete the [benchmark protocol](realism/mobile-performance-benchmark.md) on a named real device; record thermals/resolution/input/route and failures. Prepared protocol is not a completed phone test. |
| WF-003 | P1 · controls | Reproduce remaining shaking, control loss or position reset reports | Capture a current reproduction, network/camera state and regression; verify reconnect, resume and explicit travel stay distinct. |
| WF-023 | P1 · QA · deferred | Verify prepared world entry and saved-story resume | Cold/warm entry, retry/failure/cancel and saved-home rest; opaque cover until rendered, correct control unlock, no reset. |
| WF-024 | P1 · performance · partial | Fixed-route gameplay capture and stall repair | 24 October: stadium/civic construction runs in the worker, camera WF-029 is locally repaired, and native building/facade refresh rejects distant clipped tiles before coordinate decoding. All2,614 active tiles pass the buffer audit; exact nearby geometry and original movement hashes match. Valid warm desktop walk/turn/drive capture: p95 13.9 / max70.2 ms, one over50; physics refresh max25.6 ms, no new errors. 243 smoke checks and build pass. Continue cold entry, residual simulation/facade/minimap/road stalls, other routes and phone acceptance. No full smoothness or city completion claim. See [native-query evidence](realism/native-building-performance.md). Local only. |
| WF-028 | P1 · transport · locally repaired | Repair Lokko Street public-transport obstruction | Replaced the centreline recovery clamp with bounded, mapped-carriageway passing and swept return. Native full-route bus/minibus/car regressions and an actual unskipped El Cabrón→State House 4× ride pass. Unknown/narrow roads and oncoming traffic still block passing. Valid pickup/early-transit desktop capture p95 13.6 ms / max98.9 ms; later arrival is functional evidence only. Stadium construction572.1 ms, residual spikes and broader/device acceptance remain. See [clearance evidence](realism/transport-clearance.md). |
| WF-029 | P1 · camera · locally repaired | Preserve the collision-tested camera eye | 24 October: zoom/pitch post-clamping displaced the eye into the stadium fence. Native MapLibre transform/tile regressions now preserve the eye within 1 mm across modes, elevations and portrait/landscape/4K sizes. Actual desktop mode switches, close contraction and recovery pass. Broader routes, full expiry/re-auth and phone acceptance remain open; settled p95 20.9 / max72.7 ms is not smoothness acceptance. See [inspection](realism/browser-main-thread-performance.md#24-october--collision-limited-camera-placement-local). Local only. |
| WF-004 | P1 · tests | Migrate legacy API fixtures | Convert hard-coded origins/old guest joins to registered accounts and `GAME_TEST_URL`; use isolated fixtures and demonstrate cleanup. Add them to the wrapper only after review. |
| WF-005 | P1 · multiplayer | Two-player voice/message acceptance | Incoming notification, answer/decline/hangup/reconnect, friendship checks and restrictive-network TURN evidence; no private content in logs. |
| WF-006 | P1 · maintainer | Publish private reporting channels | Apache 2.0 is now selected for original source; enable private security reporting or publish an approved private contact while preserving third-party terms. |
| WF-007 | P2 · refactor | Extract one bounded responsibility from `app.js` | Document module contract, preserve behavior/session lifecycle and focused tests; no mass formatting or broad state rewrite. |
| WF-008 | P2 · tests | Establish repository-wide lint/typecheck baseline | Inventory existing findings, separate vendored/generated files appropriately, fix scoped errors, then add a reliable gate without blanket rule disablement. |
| WF-009 | P2 · data | Support incremental local schema migration safely | Detect direct-SQL versus ledger setups; test fresh and existing player state, partial failure/retry and backups; never delete state silently. Fresh `db:setup` is intentionally not this migration tool. |
| WF-010 | P2 · assets | Audit model/material/logo redistribution records | Trace each asset family to its rights/source and optimization notes; flag unclear rights instead of substituting unverifiable claims. |
| WF-011 | P2 · rendering | Measure distant-model quality and residency | Preserve landmark silhouettes/native ownership; compare geometry, compressed bytes, resident resources and frame time; verify disposal and camera transitions. |
| WF-012 | P2 · scale | Load-test scoped presence/rooms and storage | Controlled staging-only workload, cost/error/latency/room-allocation evidence; define a capacity boundary before raising public claims. |
| WF-013 | P2 · documentation · first task | Verify setup on a clean second operating system | Follow the guide without existing runtime state, report exact versions/commands, correct documentation and retain local-only operation. |
| WF-014 | P2 · research · first task | Date and credit one missing place reference | Link exact source, separate capture/publication dates, describe what is visible/unverified, update register and derived audit. |
| WF-022 | P2 · tooling | Bound preview file watching | Reproduce asset-tree `EMFILE` on a named platform, reduce unnecessary watchers without breaking rebuilds, and verify one fresh Worker preview without watcher errors. |
| WF-015 | P2 · QA · first task | File one reproducible mobile UI issue | Device/orientation/viewport, steps, expected result and privacy-safe capture; fix a bounded overlap or input defect if feasible. |
| WF-025 | P1 · city production · partial | Resumable whole-Accra build / evidence pipeline | Native grid/source pins, current candidate extraction and inferred environment are local and tested. Bounded 3D streaming, shared preparation, atomic trunk collision publication, entry readiness and cleanup are wired; public fixture lifecycle/GPU evidence passes. A 115-package / 494-ID staged-map audit now records 490 matching building contours, newly retained tags and two absent T3 covers; typed source identity and provenance are preserved. Native PBF witness now validates 674,143 represented edges and coastal sides; all 29 planning/OSM/GSS census identities crosswalk, with polygon disagreements and one invalid original GSS district left explicit. Complete actual regional/device verification, missing-source reconciliation, version migration, current component evidence, current boundaries/address reconciliation and explicit acceptance accounting; do not infer full completion from generated records. A local [street-block pilot](realism/block-production.md) now has complete native intersection accounting and nine resumable hash-checked stages; 18 properties / 7 roads assigned, not accepted. Complete reference-backed construction, spatial package partition and connected visits. See [production state](realism/city-production-state.json). |
| WF-027 | P1 · persistence · partial | Reversible saved-map transition | Internal D1 atomic adapter and additive0012 schema prepared;13 actual disposable workerd/D1 tests and14 offline transaction checks pass. Exact-state independent reviews, failed/ignored writes, races, retry/inverse and recovery choice are covered. Public143-entry and11-alias source witnesses remain local evidence. No shared schema, endpoint, save rewrite or v3 activation. Finish operator/private evidence authorization, live sessions/shared rides, recovery UI and regional/device gates. See [migration](realism/map-version-migration.md). |
| WF-026 | P1 · terrain · partial | Shared real elevation / grounded world | 112 checksum-pinned DEM chunks, seams, bounded height sampling and review LODs prepared locally. Resolve source artifacts, vertical datum and shoreline controls; integrate the same ground into roads/bridges, buildings, actors, vegetation, camera, collision, server and prepared entry. Preserve saved elevations and prove gameplay/device budgets. Terrain is not yet enabled. |

Road-wear follow-up (24 October): the Mahama approach retest still records65.1 ms
road-surface updates. Conservative segment envelopes preserve wear output while
reducing the1,409-road offline CPU p95 from5.5–6.0 ms to0.4–0.5 ms. Browser
frame tails, first-draw variants, other routes and real phones remain open; see
[the retest](realism/native-building-performance.md#bridge-driving-and-road-wear-filtering--24-october-2026).

Local graphics follow-up (24 October): all 12 interior controller families have
asset/outer-render/shader readiness and opaque entry gates.300 smoke checks pass;
14 current-source GPU variants pass and deliberate shader failure is held.
The earlier65/66 failure is superseded: WF-021 now passes unchanged after
local animated-crowd batching (see the follow-up below). Final-build home
restart/continue entry and synthetic desktop context loss/restore pass. Other
integrated venue/replacement/recovery paths, intermittent startup cause and
full device/frame-time acceptance remain open. See [interior entry](realism/interior-render-readiness.md).

Crowd follow-up (24 October): original fallback396→18 draws; real22-person
GPU scene177→16 including floor, unchanged382,054 triangles. Shared skeleton
updates and texture cleanup reduce ordinary submission work; the paired warm
sample does not improve p95/max frame times. Cold construction/shader submission
still spikes. Retain prepared entry, investigate startup and verify full venues /
physical devices before any smoothness claim. See
[crowd performance](realism/animated-crowd-performance.md).

Startup follow-up (24 October): crowd construction and interior texture/shader
preparation are staged behind the opaque gate, with immediate input hold for
late rebuilds. Named-venue NPC cohorts also batch without changing poses or
visibility. Final-built14-room correctness passes, including rejected bad
shaders, context recovery and disposal; first full draws35.8–76.4 ms remain.
Address geometry/VAO and driver/reflection tails, actual area/activity transitions
and real devices. See [startup evidence](realism/interior-startup-preparation.md).

## Broad test baseline (21 October 2026)

The contributor smoke suite passes 75 tests and the build passes, but the broader offline suite passes 507 of 513 tests, with six failing assertions in existing feature tests. These remain visible failures, not quarantined successes. They need investigation before making the entire suite a required CI gate:

| Task | Test file | Failing expectation to investigate |
| --- | --- | --- |
| WF-016 | `tests/airport-t3.test.mjs` | Overview camera distance threshold. |
| WF-017 | `tests/airport-view.test.mjs` | Canonical search/visit count (three versus two). |
| WF-018 | `tests/city-experience.test.mjs` | Traffic recovery queue intersects a blocking wall. |
| WF-019 | `tests/city-exploration.test.mjs` | Searchable Airport View expectation. |
| WF-020 | `tests/city-landmarks.test.mjs` | Accra Sports Stadium height assertion. |
| WF-021 | `tests/venue-scenes.test.mjs` | Resolved locally24 October: original `<20` assertion passes unchanged;22 real rigs use15 crowd colour draws. Startup costs, integrated venue/phone acceptance and frame-time tails remain separate work. |

Compare intended behavior/current models with each assertion; do not simply relax thresholds or remove tests. The legacy live capacity test was also discovered outside the API naming convention and is now explicitly excluded from offline discovery; its fixture migration belongs to WF-004.

## City implementation queue

The authoritative detailed location list is [coverage-work-items.csv](realism/coverage-work-items.csv), navigated through the [coverage tracker](realism/accra-coverage-tracker.md). It currently distinguishes reference, exterior, interior, ground/access, activities/people, physics and performance acceptance. These dimensions must not collapse into a single “done” checkbox.

| Next scope | Inventory / evidence | Next action |
| --- | --- | --- |
| Osu Castle exterior and verified approach | ACC-009; [exterior brief](realism/osu-castle.md) | Partial local reconstruction now replaces the generic model on three native plates. Obtain current dated gate/stair/approach views and verify the visit in gameplay; do not infer private interior access. |
| Asomdwe / Castle Drive refinement | ACC-013 / ACC-292; [eastern frontage](realism/castle-drive-east.md) | Eastern batch now adds eight native plates, open canopies, divided islands and a tested 602 m player walk to the castle. Obtain current facades/access evidence and verify live visits, measured memorial proportions and devices. Local implementation remains Partial. |
| Separate Geese leisure park | ACC-293; [frontage and evidence](realism/geese-park.md) | Local Partial: closed grey entrance/plaque/booth at a maintainer-authorised estimated position, connected public apron and 154 m roadside frontage. Obtain a located current view and separate as-built facility/access evidence before opening the interior; retain device/live-visit checks. |
| Northern conference-centre connection | ACC-019; [AICC exterior](realism/aicc.md) | Partial local native-contour exterior, twin lanterns, stepped windows, open canopy, walkable stairs and outdoor activities. Current post-renovation/access details remain unverified. State House / Parliament now has a separate Partial package (ACC-018). |
| State House / Parliament connection | ACC-018; [four-plate exterior](realism/state-house.md) | Local Partial: distinct colonnade, Job 600 and chamber; closed gate pavilion, public viewpoints and shared stairs. Current facade/access and live/device acceptance open. Next survey: separate Banquet Hall / Grand Arena and remaining Castle Road frontage. |
| Independence surroundings completion | [Neighbourhood](realism/independence-neighbourhood.md), [public spaces](realism/independence-public-spaces.md) | Current facade/access gaps, restaurant location only if verified, connected routes and device acceptance. |
| Mall–Airport / Residential / Shangri-La / Opeibea | [Corridor plan](realism/mall-airport-corridor-plan.md), [focus record](realism/airport-mall-focus.md) | Close existing roadside/environment/reference gaps before expanding deep interiors or new districts. |

The [implementation log](realism/implementation-progress.md) records local verification separately from deployment. A source entry or generated mesh is not proof the feature is live.

## How to turn a row into a task

Use the feature or place issue template. State a bounded outcome, relevant `WF-*`/`ACC-*` ID, likely modules, reference requirements, test/device plan and explicit exclusions. Split research, exterior, access/physics, activities and optimization into reviewable PRs where necessary. Update status/evidence after verification; do not rewrite old implementation records to imply they were tested more broadly.
