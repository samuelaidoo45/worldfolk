# Browser main-thread performance — 21 October 2026

Related task: **WF-001, partial**. Deployed on 21 October 2026 at 17:46 UTC as Worker version `2d9b2cb9-e773-429f-9342-cd5c7c90d94c`; source changes were subsequently committed and released as `ea08a78` on 23 October 2026. This follows the [simulation CPU work](simulation-performance.md) and addresses both entry/loading stalls and repeated gameplay CPU work. Full-game GPU/frame timing and physical-phone acceptance remain open. See the [release handoff](../project-context.md) for build identity, verification and rollback.

## Local road-safety retest — 24 October 2026

Two valid, uninterrupted 60-second desktop Chrome captures at Independence Square
exercise running, reverse/strafe and camera turning at the same 1728 × 902 viewport
(DPR 2, renderer ratio 1.25). Before: settled p95 **16.2 ms**, p99 52.2, max 109.6,
58 intervals >50 ms and three >100 ms. After conservative segment bounds/width
preparation: p95 **12.8 ms**, p99 48.5, max 127.9, 43 >50 ms and two >100 ms.
The same initial input sequence was repeated, with different idle gaps and live
NPC state; this is a useful comparison, not a deterministic controlled experiment.

The profiler's district update (118 calls each) dropped from 2,278.8 to 1,100.1 ms
total, with >50 ms calls 27 → 8. Its maximum remains 84 ms. Road-surface refresh
also remains costly (62.1 ms maximum). No renderer/GPU/phone smoothness guarantee:
worst frames still exceed 100 ms. Near stadium construction later submitted for
119.2 ms during functional travel, outside these captures; retain that as a target.

The safety scan computes profiled width once per native way, reuses unchanged
road snapshots and prepares segment heading/bounds. At query time all potentially
nearest segments within the maximum road warning reach remain in original order;
farther segments cannot change a non-off-road result. Existing exhaustive tests
compare pavement, paths, off-road, elevated/overlapping roads and ties. Build and
all 218 checks pass. Evidence JSON/PNG is local and ignored, not player telemetry
uploaded to another service. These changes are not deployed.

## Changes

- Authored building colliders cache conservative geographic bounds. Camera probes skip distant polygons before exact ring/height/penetration checks. Camera positions and damping are unchanged.
- Facade selection rejects distant footprints, then ranks and caps candidates before calculating their styles. The same closest 100/190 footprints, place matches, materials and contours are retained.
- The minimap prepares bounds/styles with each tile snapshot and skips offscreen geometry before projecting vertices. Holes, crossing roads, stroke margins, paint order, routes and player markers remain intact.
- **34 static authored landmark packages** now construct their full near geometry in one dedicated module worker. Geometry, signs, texture settings and transforms transfer to the existing renderer; PBR/procedural materials rejoin the main-thread shared caches. No extra game WebGL context is introduced.
- Only one construction job runs at a time. Travel cancellation terminates obsolete work; stale messages/errors cannot replace a newer model. Partial failures release resources. Unsupported or failed workers use the original factory through the existing preparation queue. Dynamic landmarks keep their original behavior paths.

This changes where construction runs, not the number of vertices in these near models. Geometry upload, shader compilation, shadows and actual GPU rendering still happen on the main rendering path. Worker startup/packing can increase elapsed time until a model is ready while allowing animation/input to continue.

## Repeatable CPU measurements

Host: macOS arm64, Node **v22.23.2**. Baseline: `3bbabfd`; after: these local changes. Same fixed inputs on the same host, no concurrent build during captures. Timings are milliseconds, not FPS.

| Work | Repeated p95 before | Repeated p95 after | Scope |
| --- | ---: | ---: | --- |
| Camera clearance, Polo | 1.838 | 0.188 | 3,600 repeated poses |
| Camera clearance, mall interchange | 2.495 | 0.333 | 3,600 repeated poses |
| Camera clearance, Independence Square | 0.119 | 0.044 | 3,600 repeated poses |
| Facade refresh, mall | 18.237 | 3.325 | 20 refreshes after 5 warmups |
| Facade refresh, airport | 23.761 | 3.986 | 20 refreshes after 5 warmups |
| Facade refresh, square | 22.351 | 3.783 | 20 refreshes after 5 warmups |
| Minimap update, three runs | 0.745–0.752 | 0.375–0.390 | Each: 1,200 updates after 300 warmups |
| Minimap cached update only | 0.693–0.706 | 0.059–0.093 | Same runs, no geometry refresh |

Camera/facade fixtures use 961 native building features plus authored colliders; facade matching uses 136 places. Every camera-pose checksum and facade-output checksum matched the corresponding baseline. Minimap uses 791 roads, 687 buildings, 69 land-use features and one water feature at a simulated 5 Hz with normal snapshot expiry. Across measured updates per run, projected canvas points fell from **12,474,158 to 1,656,598**; source reads stayed at **436**. The current minimap script includes road-cache expiry work; earlier ad-hoc timings with a wall-clock cache are superseded by this table.

These fixtures exclude actual MapLibre queries, GPU/rendered frame intervals, network and canvas rasterization. They verify lower CPU costs and equivalent decisions, not overall smooth gameplay.

```sh
npm run benchmark:camera
npm run benchmark:facades
npm run benchmark:minimap
```

Use the corresponding `node scripts/benchmarks/*.mjs` commands for raw JSON without npm banners. Save private captures only under ignored `review-artifacts/`.

## Actual browser construction comparison

Native Google Chrome on the same macOS host, clean Incognito test window, local static HTTP server, six alternating valid runs (worker, original, repeated three times). The test tab remained focused; no builds ran during the captures. This is a **model-construction animation fixture**, not the complete game. The observed animation cadence was about 33 ms; it does not establish 60 FPS.

| Path | Longest animation interval in each run | Villaggio construction / hydration |
| --- | --- | --- |
| Original synchronous factories | 399.9 / 433.6 / 400.5 ms | 406.1 / 453.8 / 422.0 ms on main thread |
| Worker factories | 34.2 / 34.3 / 34.3 ms | 6.6 / 0.9 / 1.0 ms main-thread hydration |

Worker Villaggio elapsed completion time was 625.7 / 592.4 / 590.4 ms, including worker startup, construction, packing and transfer. The animation continued for 17–18 frames during each build; the original factory blocked it for the build. Mirage and Polo Heights were also built in every run: worker main-thread hydration was 0.1–2.6 ms, versus 151.4–180.7 ms synchronous construction. These numbers do not include GPU upload or shader preparation.

An earlier ordinary-window run was interrupted by tab switching and is **not comparable**. The harness now marks focus/visibility interruption invalid and retains raw long gaps instead of hiding them.

Reproduce without accounts or API writes:

```sh
python3 -m http.server 3014 --bind 127.0.0.1 --directory public
```

Open <http://127.0.0.1:3014/game/benchmarks/static-landmark-worker.html>. Alternate **Run worker construction** and **Run main thread comparison** three times. Keep the browser focused. The table separates elapsed build, packing, hydration and animation frames; expand the full JSON for interruption reasons. Use the same browser/cache/power/thermal conditions for comparison.

## Appearance and correctness

The optional [one-canvas comparison fixture](../../public/game/benchmarks/static-landmark-visual.html) renders worker and original Villaggio with identical cameras/lights. Native Chrome checks of two viewing angles retained the same silhouettes, window grids, roof colors and materials. Both contained **11 meshes, 516,580 vertices, one sign texture and identical bounds**. Release was verified to dispose both models and the test WebGL context. This is fixture lighting, not a screenshot of gameplay.

Offline round-trip tests cover all 34 static packages, exact arrays/material properties, sign pixels/orientation, shared texture ownership, cancellation, stale errors, failed reconstruction cleanup and fallback. Review caught and corrected map-dependent material values omitted by Three.js JSON serialization (especially roof `bumpScale`); an explicit physical-material regression now covers those values. Dynamic update closures are excluded from the worker allowlist.

New CPU regressions compare camera collision, penetration, facade selection and minimap output with their original calculations. They include long/crossing edges, holes, all camera modes, replacement tile snapshots and explicit place IDs. Timings have no machine-specific pass thresholds.

Final local verification: `npm run check` passed the file-safety guard, maintained documentation links and **99 smoke tests**. **30 additional tests** passed for generated LODs, PBR streaming, graphics quality and the gameplay benchmark recorder. `npm run assets:lods` rebuilt 45 static and two civilian LODs; geometry artifacts stayed unchanged and the PBR source hash was regenerated. `npm run build` and `git diff --check` passed. The six broader-suite issues were not re-run or hidden by these checks.

## Remaining work

1. Run the [full-game benchmark](mobile-performance-benchmark.md) with a registered test profile on the same rendered mall–airport route: cold entry, settled movement, driving and rapid travel. Record p50/p95/p99, long tasks, GPU work, memory and actual input response.
2. Profile dynamic landmark/actor creation, shader/texture startup and MapLibre tile parsing. These can still stall or dominate total loading time. Move another package only after proving its behavior survives transfer; do not silently drop callbacks.
3. Measure worker and main-thread memory across repeated travel. One worker/job is bounded, but total browser memory has not been established by the fixture.
4. Run the deferred physical-phone protocol, including warm-device and portrait/landscape cases. No phone performance claim is supported yet.

The existing six broader-suite issues WF-016–WF-021 remain separate. This patch does not complete WF-001 or WF-002.


## Full-game diagnostic follow-up — 23 October 2026 (local)

The opt-in recorder now exports schema 2 with separate custom-layer CPU phases for preparation, camera, players, streaming, crowd, effects and rendering. Startup/settled distributions preserve spikes and ignore missing timings. Frame snapshots and phase collection run only during an active capture. Live progress uses elapsed time rather than repeatedly sorting all recorded samples; full distributions are calculated at completion/export. Hidden-page captures stop immediately, and empty captures cannot claim validity.

A signed-in native Chrome run reached Accra Mall on the deployed schema-1 build. The saved report was **invalid**: `Page was hidden or phone locked` and `No rendered frame at the end of the capture`; only 79 settled intervals were recorded. Its 117.8 ms p95 / 626.8 ms maximum interval and 3.9 ms CPU-submission p95 are diagnostic observations, **not a comparable benchmark or proof of the cause**. Chrome showed Energy Saver enabled at entry. Native control/snapshot interruptions prevented reliable route/input verification; the apparent stalled screen must not be reported as a proven game deadlock. No valid before/after gameplay, GPU-time or physical-phone result was obtained.

The local capture changes passed 11 focused recorder/preparation tests. The 99-test smoke suite and production build passed during this follow-up; final build/check results are recorded in the handoff. Keep WF-001 open. Next: capture an uninterrupted local schema-2 run and a browser performance trace on the same mall–airport route before selecting another rendering-quality tradeoff. Raw reports remain in ignored review artifacts, not the public repository.


## Bounded ambient model construction — 23 October 2026 (local)

Code inspection found that `setAmbient` eagerly constructed every simulated resident/vehicle before the render loop applied its visibility budget. A population refresh could therefore build many hidden models, start their human asset upgrades and enqueue shader preparation together.

The new `ambient-model-pool.js` applies the existing distance/category/hysteresis selection **before** construction. It keeps at most 8 pedestrians + 16 vehicles on desktop or 4 + 10 on mobile, creates at most one selected model per render, reuses models while actors move, and disposes removed/unselected models. Rapid travel reselects immediately. Model identity changes (including mutation of the same simulation record) replace the visual safely. Vehicle colours are stable by resident ID. Simulation actors, collision, traffic behavior and online players are unchanged. The diagnostic report exposes loaded/pending/built/released visual counts as `ambientConstruction`.

A deterministic 60-resident fixture verifies 24 desktop / 14 mobile visual constructions versus the former eager 60, exactly the same selected IDs as the existing display policy, one construction per pump, stable reuse, cleanup, identity changes and travel cancellation. These are workload/count checks, **not FPS measurements**. An individual model/rig upload can still be expensive, and staged population appearance needs browser/phone review.

Verification: 103 smoke tests, 15 focused pool/recorder/preparation tests, production build and whitespace checks passed. Local HTTP responses for the pool and world renderer match their source SHA-256 hashes. Native Chrome reached signed-in Independence Square, but subsequent control calls timed out or were interrupted by user UI changes; no valid schema-2 timed run was completed. The preview also reports the existing WF-022 `EMFILE` watcher issue; restarting serves the new files, but this is not a clean performance benchmark environment. No deployment or commit was made.

## Full-game verification — 23 October 2026

A subsequent user-operated capture on the latest local build completed **60.014 seconds**, schema 2, with `valid: true`, no interruption and 1,657 settled intervals. Native UI observations placed the player near Independence Square before the capture and Black Star Square afterward; the precise route and input latency were not recorded. The downloaded report is retained privately at `review-artifacts/performance/gameplay-valid-2026-10-23.json`. The server's ambient-pool file matched the source SHA-256; the report includes the new pool counters (22 loaded, zero pending, 118 built and 96 released at completion).

| Measurement | Result |
| --- | --- |
| Settled interval p50 / p95 / p99 | 19.8 / 40.9 / 520.9 ms |
| Worst settled interval | 562.8 ms |
| Settled intervals over 50 / 100 ms | 57 / 34 |
| Custom-layer CPU submission p95 / max | 3.2 / 21.7 ms |
| Main-thread long tasks, entire capture | 68; 19,093 ms total; 571 ms maximum |
| First 10 seconds: p95 / maximum interval | 33.7 / 571.5 ms |

**Smooth-gameplay acceptance fails.** The 40 ms p95 screening budget is exceeded and repeated half-second stalls remain. Short measured custom-layer phases do not explain the stalls; simulation, MapLibre, DOM work, asynchronous callbacks, garbage collection, extensions and GPU scheduling are not attributed by this report. Obtain a browser performance trace to identify the blocking stacks before choosing the next optimization.

Conditions/limits: desktop Chrome 155 on macOS, 1728×958 CSS viewport, device DPR 2 and renderer pixel ratio 1.25. Other tabs/extensions remained open and the local preview retains WF-022 watcher warnings. This is one valid capture, not a controlled before/after comparison, cold-load test, verified driving/control-latency test or physical-phone benchmark. The first ten seconds refer to capture startup after entering the world, not application loading. Native automation was unreliable, so the user performed the capture and export. WF-001 and WF-002 remain open.

## Stall attribution — 23 October 2026 (local)

Schema 3 adds bounded, opt-in Long Animation Frame script attribution to the existing recorder. It separates unsupported attribution from an empty result, rejects entries outside the capture, accepts delayed observer delivery for the final frame, and removes URL credentials/query strings/fragments. It exports ranked script entry points and the worst frames; these are not full call stacks. See the [benchmark protocol](mobile-performance-benchmark.md) for limits. This is diagnostic instrumentation, not a measured gameplay speed improvement.

Eight recorder regressions and the production build passed. A native Chrome Performance recording was started on the signed-in local world, but automation timed out while stopping it; export and analysis remain pending. Energy Saver and other tabs/extensions remained active. No new controlled frame-time comparison or identified blocking stack is claimed.

### Uploaded trace review — 23 October 2026

The supplied DevTools trace starts at 09:35:11 UTC and spans 24.261 seconds (5,621 events). It identifies the local game document but captures no animation-frame callbacks, paint/layout work or world-renderer/gameplay-loop samples. `NeedsBeginFrameChanged` records `needsBeginFrame: 0`; the CPU profile is about 98.3% idle. There are 134 renderer-main tasks totaling 413.682 ms. The only task over 50 ms is a 379.916 ms task containing `CpuProfiler::StartProfiling` (377.929 ms); the next-largest task is 6.937 ms. This is profiler startup overhead, not evidence of the previously observed gameplay stalls.

The trace is unsuitable for active-gameplay acceptance or root-cause attribution. Its precise pause/background cause is not established by this file. Preserve the existing visibility safeguards; do not make hidden tabs render continuously to get a trace. Next: use the local schema-3 in-game recorder while the world visibly animates and the tab remains visible, then resolve its slow entry points with a short focused trace if necessary. The source trace is retained only in ignored review artifacts.

### Local recorder readiness — 23 October 2026

The existing Worker preview returned a zero-byte HTTP-success response for `performance-benchmark.js` after the build. Restarting the owned local preview on port 3002 restored the complete 11,882-byte schema-3 module, with a SHA-256 matching the source and built copy. The stadium, Black Star Gate and Independence Arch LOD JSON responses also parse and match their source files after restart. The preview still emits WF-022 asset-watcher `EMFILE` warnings; this restart is not a permanent watcher fix. Chrome was reloaded to the launcher; native activation remains unreliable and the next active-world capture is pending.


## Active-world attribution — 23 October 2026, 10:00 UTC (local)

The user supplied a valid schema-3 desktop capture lasting 60,458 ms, without
visibility interruptions. Settled frame intervals: p50 **14.5 ms**, p95 **65.9 ms**,
p99 **522.9 ms**, maximum **592.9 ms**, with **43 intervals over 100 ms**.
Custom-layer CPU submission p95 remains **3.2 ms**. There were 146 long tasks
(total 29,002 ms; maximum 589 ms).

Long Animation Frame attribution assigns **27,382.1 ms** across 147 entries to
`gameplay-loop.js`'s callback (maximum 577.3 ms). MapLibre's animation callback
accounts for 844.1 ms and one realtime callback for 505.4 ms. This identifies
`roamFrame` as the principal entry point; it does **not** establish which nested
simulation, camera, map-query or UI operation caused those stalls. Routes and
conditions were not controlled against the previous run, so these numbers are
not a valid before/after comparison. Smoothness acceptance still fails.

The local schema-4 recorder now measures named synchronous operations inside
that loop: camera following, MapLibre queries and camera updates, collision
refresh/probes, architecture, roads, nearby places, minimap, traffic, scenery,
NPC updates and HUD work. Inclusive duration and exclusive `selfMs` distinguish
nested costs without adding the same work twice. It retains aggregate counters
for at most 64 registered labels and the 12 longest calls, with no arguments,
coordinates, identities or return values. Normal URLs retain original function
identities; timers are active only during an explicitly started benchmark.
Async continuations and GPU execution remain outside these timings.

This is diagnostic instrumentation, **not a verified stall fix**. The final `npm run check` passed file safety, documentation links and **116 smoke tests**; `npm run build` passed. Timers add diagnostic overhead during capture; comparisons should use the same recorder version. Next: obtain a schema-4 recording
on the same route, inspect `gameplayCpu.operations` sorted by exclusive cost,
then fix the measured operation and compare a repeat capture. Browser control
currently reports that local browser use is disabled in Work settings.
The supplied raw JSON is stored only under ignored `review-artifacts/performance/`.

Local readiness: restarted the existing preview on port 3002 with its saved
`.wrangler/state` intact. Served `app.js`, `performance-benchmark.js` and
`gameplay-profiler.js` match source bytes. WF-022 watcher `EMFILE` warnings
remain; refresh the page to load this build. No deployment was performed.


## Collision hot-path fixes — 23 October 2026, 10:34 UTC capture (local)

The supplied schema-4 capture is **invalid for frame-rate acceptance** because
it records `Left the 3D world during capture`. Its synchronous operation evidence
is still actionable: `physics.moveVehicle` consumed **27,987.4 ms** across 13,491
calls; `physics.refresh` consumed **12,059.6 ms**, including a **1,560.6 ms** call.
Map source queries nested inside refresh accounted for only 150.1 ms. Camera
following and custom-layer submission were not the leading costs in this run.
Do not compare its frame percentiles to the prior valid run as a regression.

Changes:

- Precompute the immutable landmark source-ID ownership set (495 source entries)
  instead of checking 110 landmarks for every loaded building on every refresh.
  Number/string ID matching, missing IDs and exact collider output are preserved.
- Check whether a terrace contains a collision sample **before** scanning every
  half-tread for an aisle opening. Previously every distant terrace triggered
  that scan. Axis-aligned precinct bounds no longer allocate rotated pairs.
- Reject distant rings before traversing edges for vehicle sliding. Exact
  four-metre edge-distance checks, tangents and overlap escape rules remain.

`npm run benchmark:physics` uses 961 native fixture buildings and authored
geometry at the mall interchange, Independence Square and Osu. On the same host:

| CPU fixture | Refresh median before → after | Vehicle movement p95 before → after |
| --- | --- | --- |
| Mall interchange | 17.915 → 0.716 ms | 1.699 → 1.500 ms |
| Independence Square | 17.282 → 0.359 ms | 11.002 → 0.610 ms |
| Osu | 16.996 → 0.313 ms | 0.455 → 0.497 ms |

Collider hashes and the combined hashes of all **1,692 movement results** match the original
fixture. Osu movement did not improve; small timing differences are noise, not
proof of a gain. A Node CPU profile of the fixture identified precinct containment
and terrace checks as the major remaining movement cost before the final change.
An independent pre-change collision evaluator verifies step-edge and rotated
surface decisions for pedestrian and vehicle radii. Existing arch ascent/descent,
platform, guardrail and camera-clearance tests also pass (12 focused tests total).

This does not reduce visual quality, remove traffic, bypass collisions or change
server movement validation. Generated LODs are rebuilt to update source hashes;
model geometry is unchanged. Full-game before/after, cold-loading and physical
phone acceptance remain open. Next: refresh the local schema-4 build, enter the
3D world **before** starting the test, and stay in it for the full capture. Check
`physics.refresh`, `physics.moveVehicle` and the settled frame intervals together.
Raw JSON, CPU profile and fixture results remain under ignored review artifacts.

Verification: `npm run check` passed file safety, documentation links and **118
smoke tests**; LOD regeneration and production build passed. Only LOD source
hashes changed, not generated model geometry. The restarted local port-3002
preview serves byte-identical changed physics modules and the regenerated
manifest, with existing player state retained. Known WF-022 asset-watcher
`EMFILE` warnings remain. No commit, push or deployment was performed.

## Prepared arrival screen — 23 October 2026 (local)

Entering the world and continuing a saved story now place an opaque, full-screen
loading cover over the running renderer. The previous street-loading indicator
only checked native map tiles and could reveal placeholder building shells while
authored models were still loading. The new entry gate also waits for the current
bounded landmark selection (including its required detail upgrades), nearby
facades/scenery, selected ambient models, player/ambient human preparation, PBR
textures/reflection sky and the graphics preparation queue. Readiness is sampled
**after** a render; at least two completed ready frames and a 300 ms quiet interval
are required. New tile or preparation work resets that interval. It does not load
the entire city or expand the existing GPU/visibility budgets.

Movement, keyboard actions and journey advancement wait behind the cover, while
arrival geometry and rendering continue. Saved home interiors render behind the
same gate and retain their existing rest state. Slow loading exposes Retry and
Back to City without a timeout that reveals an unfinished scene. Retry explicitly
reloads the client; Back to City cancels entry without deleting saved state.
Existing in-session tile-loading behavior remains a smaller indicator.

Verification: 16 focused entry/preparation/gameplay regression tests passed;
`npm run check` passed all 122 smoke tests, and the production build passed.
The local preview on port 3002 serves the changed files byte-for-byte. Native
Chrome can show the loaded scene, but activation of menu controls remains
unreliable and local browser use is disabled in Work settings. A controlled
visual capture of both entry flows and post-change smoothness acceptance remain
unverified. This change prevents exposing incomplete arrivals; it does not claim
to eliminate loading time, distant streaming or frame-time spikes.


## Production release — 23 October 2026

Commit `ea08a78` is pushed to `main` and deployed as Worker version
`69f8daff-c58f-44f2-a48b-18ad563eedb9` at 13:56 UTC. All 122 smoke tests,
19 rendering asset checks, production build and redacted file-secret scan passed.
All 22 changed runtime files match committed source hashes on the live domain.
The two benchmark HTML fixtures match their source with only the provider's Web
Analytics script appended. Apex `/`, `/game/` and `www` game entry return 200.
Existing persistence bindings/migration tags remain; no DB migration was applied.
Compatible rollback: `2d9b2cb9-e773-429f-9342-cd5c7c90d94c`.

This release does not close smoothness or physical-phone acceptance. Controlled
visual verification of both prepared-entry flows also remains open. Private
manifest, deploy output and HTTPS checks are in ignored
`review-artifacts/performance/release-2026-10-23-*` files.


## 24 October: actual driving route and collision broad phase

Local signed-in macOS Chrome gameplay, Accra Mall → Airport View Hotel,
third-person player car, auto-drive **4×**, 1728 × 902 viewport / DPR 2 /
game pixel ratio 1.25. Each uninterrupted capture lasts 60 seconds with the
first ten reported separately. The repaired native-way bridge join now crosses
successfully and every final run reaches the hotel without skip or recalculation.
Normal held-key walking, park/re-entry, purchase/consume and prepared Continue
story also worked. No console errors were observed in these route runs.

| Build/run | Settled p50 | p95 | p99 | Maximum | Intervals >100 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pre-index route | 20.6 ms | 82.9 ms | 200.3 ms | 293.7 ms | 55 |
| Final run 1 | 10.1 ms | 26.3 ms | 57.1 ms | 578.9 ms | 14 |
| Final run 2 | 9.8 ms | 24.1 ms | 55.4 ms | 621.4 ms | 11 |
| Final run 3 | 10.4 ms | 24.9 ms | 57.5 ms | 575.7 ms | 10 |

This improves typical driving latency but **does not meet full smoothness**.
Worst intervals increased; do not report only p95 or average FPS. All final runs
meet the 40 ms screening budget, none meets the 20 ms budget. Time/weather,
ambient traffic, cache and thermal state were not frozen, so these are repeated
same-route desktop observations, not a controlled device-wide guarantee.
Physical-phone acceptance remains open.

Measured changes:

- A 16 m conservative collider grid limits collision, penetration and slide
  candidates. Original first-hit/tie order, holes, elevation and narrow-phase
  rules remain intact. Query cache is capped at 64 ranges, large features use
  a fallback instead of filling a city-sized grid, and streamed environment
  trunks replace the index atomically with the active collision snapshot.
- Native refresh computes geographic bounds in one pass, avoiding temporary
  transformed-coordinate arrays. The district HUD does not evaluate unused
  pedestrian road safety while driving. Pedestrian nearest-road evaluation
  skips height work only when a road cannot beat the current accepted match;
  initial safety data now scans on first use.
- The pre/post deterministic Mall/Square/Osu movement and geometry hashes are
  identical. Mall per-move fixture p95 changed 1.504 → 0.460 ms after indexing;
  fixture refresh cost is not uniformly improved and remains measured separately.
  Actual final run 1 refresh maximum was 47.3 ms versus 121.7 ms before this batch.
  Fixture timings exclude browser/GPU/network work.

Verification: 47 focused collision/environment/route checks, an independent
street-safety comparison including elevated/ground overlaps, 196 smoke checks
and production build pass. Raw local captures and arrival screenshots are in
ignored `review-artifacts/`, named `gameplay-drive-retest-20261024.json` and
`gameplay-drive-grid-final-{1,2,3}-20261024.json`.

**Next:** record a nested browser trace for the remaining MapLibre render
callback stall (run 2 attributes approximately 624 ms to that entry point),
then resolve authored architecture/other residual spikes. Long-animation-frame
entry attribution alone cannot identify its nested cause. Repeat walk, transit,
forest streaming, cold entry and real-device scenarios before acceptance. No
commit, push or deployment was performed.


Follow-up inspection of final run 2 narrows the same stall to the existing
custom-layer **preparation phase (608 ms maximum)**, versus 25.4 ms maximum
render submission. This is evidence to inspect shader/model/texture/environment
submission, not to blame all map rendering or reduce visual quality blindly.
A separate tab-scoped CPU-profile attempt was rejected twice by browser control
while resolving a paused document response; no CPU profile was recorded. Add
bounded preparation-job labels/timing before the next reproduction, or collect a
nested trace when the supported browser profiler is available. These diagnostics
do not establish whether the nested stall is driver compilation, model work,
upload or reflection filtering yet.


## 24 October follow-up: named construction jobs and preserved worker effects

Benchmark-only submission attribution now records eight recent and eight worst
jobs taking at least 16 ms. `submittedAtMs` is the page's performance clock;
`submitMs` is synchronous submission, separately from asynchronous completion.
Labels identify an authored package/type, never a player handle, URL or object
payload. Normal gameplay does not retain these diagnostic histories.

The actual moving capture identified `landmark-build:regus-kofi-annan:near`
(**616.8 / 561.2 ms**), not shader compilation, as its ~600 ms blocker.
`airport-city-streets` also took **4,536.5 ms** during entry. Added those and the
other measured static corridor/frontage packages to the existing one-worker,
one-active-job path. It now handles **54 packages**. CPU construction is moved
out of the render callback; full near geometry and materials remain unchanged.

Signature and Gallery retain their original pool emissive animation through an
explicit validated data-only descriptor. Hydration binds only that known effect;
it does not deserialize code or arbitrary property paths. A material is visited
once when binding, with no new per-frame scene traversal. Tests compare source
and transferred geometry/materials at multiple animation times and independently
check the original pulse amplitudes/frequencies. Vehicle actors and fountain
geometry remain on their existing dynamic paths. Unsupported/failed workers keep
the original fallback; that path is not covered by the performance improvement.

| Final worker build | Settled p95 | p99 | Maximum | Intervals >100 ms | Preparation maximum in settled capture |
| --- | ---: | ---: | ---: | ---: | ---: |
| Run 1 | 25.3 ms | 52.7 ms | 125.5 ms | 2 | 38.2 ms |
| Run 2 | 23.9 ms | 47.2 ms | 166.4 ms | 1 | 35.8 ms |
| Run 3 | 23.7 ms | 49.2 ms | 114.7 ms | 4 | 36.9 ms |

All are valid 60-second moving captures on the same desktop mall→airport 4×
route, separating ten startup seconds. No host builds/tests ran during these
captures. Latest worker hydration maximum was 2.5 ms; worker failures and
preparation failures were zero. The first two full journeys reached Airport View
continuously. The third timed capture completed with travel remaining; after it,
the launcher was opened at 324 m and Continue story / auto-drive completed the
saved approach without skip. Do not label that third whole journey uninterrupted.
No browser console errors were observed.

The ~600 ms construction blocker is gone on this tested route. **Residual
stalls remain**, including simulation/road-surface/architecture/refresh work, and
p95 still exceeds the 20 ms screening budget. Time/weather, traffic, cache and
thermal state are not frozen. This is not physical-phone or full-gameplay
smoothness acceptance. Next acceptance also includes ordinary movement, transit,
forest entry/re-entry and cold launch; use the production checkpoint.

Verification: **199 smoke**, **12 LOD asset**, **22 focused transfer/preparation/
Signature/Gallery** checks and production build pass. LODs were rebuilt from the
updated sources, with 49 static exteriors / two human bodies and **6,158,202 gzip
bytes** under the unchanged 6.5 MB cap. Local proof files (ignored) are
`gameplay-preparation-attribution-20261024.json`, `gameplay-worker54-{1,2,3}-20261024.json`
and `gameplay-worker54-arrival-20261024.png`. No commit/push/deploy performed.


## 24 October — Airport View walking and control checks

Existing signed-in macOS Chrome session, 1728×902, device DPR2 / game pixel1.25.
Continue Story showed the preparation cover before returning to the saved car.
Park/exit, running, strafing, camera turn and 2D→3D switching responded. A mixed
view recording is retained as functional evidence only: its 3D-only recorder
correctly marks leaving 3D invalid. No comparison is drawn from it.

A fresh 60,002 ms uninterrupted 3D walk/run recording (movement plus stationary
observation) is valid: 4,917 settled intervals, p50 8.8 / p95 14.6 / p99 44.5 /
maximum81.1 ms, 34 over50 ms and zero over100 ms. First10 seconds have maximum
132.9 ms; named preparation records expose Terminal3 construction124.5 ms.
Consoleerrors0. Residual long frames remain in gameplay-loop.js and MapLibre;
entry-point attribution is not a full callstack. Full-gameplay, cold-entry and
physical-phone acceptance remain open. Private JSON/screenshot evidence is in
ignored review-artifacts/gameplay-airport-walk-20261024.*. Browser returned to
launcher after test; no runtime changes or release in this verification batch.


## 24 October — Osu movement and broader functional verification

Signed-in local Chrome, 1728×902, device DPR2 / game pixel1.25; existing warm
preview on port3002. Continue Story showed the opaque preparation cover and
resumed the retained Osu location. A complete, valid 60,007.9 ms 3D run with
forward/reverse movement, strafing and camera drag recorded 5,425 settled
intervals: p50 8.3 / p95 12.6 / p99 38.2 / maximum90.6 ms; 23 over50 ms,
zero over100 ms. First10 seconds: p95 12.4 / maximum84.9 ms. No interruptions.
CPU render submission settled p95 2.6 ms is not GPU execution time. There were
18 browser long tasks, maximum91 ms. This passes the desktop p95 screening
budget but does not establish stutter-free or phone performance.

Controls remained responsive through 2D→3D, restaurant entry, backward movement
to the exit, exit interaction, and opening Work/Transport. Manual vehicle entry,
acceleration to30 km/h, braking and parking succeeded after arrival. No console
errors were observed in the captured tab log. A work shift, multiplayer calling,
phone controls, cold-cache loading and a long thermal soak were not tested.

**Transport acceptance failed:** a 4× outside-view tro-tro from the Osu approach
to State House stopped on Lokko Street with its side against building geometry.
Repeated observation remained “Waiting for a clear road.” Skip ride recovered
and reported arrival at State House. This is not a successful uninterrupted
journey. Investigate native route centreline, lane offset, vehicle sweep and
visible/collision ownership together; do not disable collisions or silently skip
travel to turn the result green. Track this as WF-028.

Local evidence (ignored): `review-artifacts/osu-gameplay-20261024.json`,
`osu-gameplay-verified-20261024.png`, `osu-transit-obstruction-20261024.png`.
No runtime changes or release were made during this verification.


## 24 October — stadium and civic exteriors constructed in the worker

The prior signed-in replay measured stadium near-model construction at 569.2
and 572.1 ms on the main thread, outside its timed pickup/early-transit capture.
The stadium and 12 adjacent civic packages now use the existing one-active-job
construction worker. There are 67 supported static packages. Their geometry has
no animation closure: pedestrians, precinct activities, walkable surfaces and
collision remain in their existing systems. There is no quality downgrade,
additional GPU context or new runtime engine. Abort, stale-reply disposal and
unsupported-worker fallback remain intact; the fallback has not acquired a
smooth-performance guarantee.

The expanded exact-transfer checks exposed a fidelity error: the loader treated
all `worldfolk-` texture names as generic procedural surfaces, losing custom
coastal soil pixels and its sRGB color space. Packing now records factory-cache
provenance by texture identity; only those surfaces are regenerated. Other named
textures retain their exact pixels, settings and reference-counted ownership.
A dedicated prefixed-custom-texture regression and all-package geometry/material
checks pass. No research photos are embedded as textures.

The 49 distant static models and two human LODs were rebuilt from their generator:
6,158,202 gzip bytes, under the unchanged 6.5 MB cap. Their geometry is unchanged.
All 236 smoke checks, 10 focused static-transfer/loader checks, 12 LOD checks and
production build pass. All work remains local; no release.

### Actual desktop captures

Existing signed-in Chrome, 1728×958 viewport, device DPR 2 and game pixel ratio
1.25. The first capture starts before changing the launcher destination and
continues through prepared stadium entry. It is an entry/map inspection capture,
not a walking benchmark despite the free-text scenario label. The second capture
starts in the world and includes forward/reverse movement, strafing and look
controls around the stadium approach. Both are complete and valid, with no
visibility interruption. They are not like-for-like comparisons with the old
Osu journey or a physical-phone acceptance result.

| Capture | Settled samples | p95 / p99 | Maximum | Over 50 / 100 ms |
| --- | ---: | --- | ---: | ---: |
| Map selection and stadium entry | 4,850 | 15.4 / 31.6 ms | 158.9 ms | 18 / 3 |
| Stadium approach movement | 5,379 | 13.4 / 28.5 ms | 162.8 ms | 9 / 1 |

During the entry, seven static worker jobs completed with zero failures/cancels
and maximum main-thread hydration of 1.7 ms. The full near stadium is present.
No synchronous stadium build appears among submissions of at least 16 ms;
maximum preparation submission across this session is 50.6 ms for
`independence-streets:near`. Reflection preparation reaches 43.5 ms.
The prior ~572 ms stadium main-thread submission is absent in this tested entry.
This does not erase residual long frames: entry attribution includes
`physics.refresh` up to 161.3 ms; the moving capture includes minimap update
81.1 ms and architecture update 55.4 ms. Entry-point attribution does not provide
complete nested stacks or GPU timing.

### Remaining camera and acceptance issues

At the southwest stadium approach, movement and look controls lead to a frontage
that obstructs the camera and hides the player. Explicitly selecting **Overview**
from the menu still leaves a low, obstructed view. Save this as WF-029 and
reproduce against the authored/native collision and camera probes; do not treat
the frame-time screening pass as visual or camera acceptance. Geometry fidelity
checks do not prove correct camera placement or walkable access.

Private local proof stays in ignored `review-artifacts/`:
`stadium-worker67-entry-20261024.json`,
`stadium-worker67-movement-20261024.json` and
`stadium-camera-obstruction-20261024.png`.
Physical phones, cold-cache networking, thermal soak, every city approach and
full gameplay acceptance remain open.


## 24 October — collision-limited camera placement (local)

WF-029 was reproduced by turning beside the southwest stadium boundary on
Starlets ’91 Road. The chase sweep contracted safely, but `followCamera` then
clamped the calculated zoom to 24, moving the rendered eye backwards through
the boundary. A native MapLibre 5.6 transform replay reproduces a >1 m displacement
and actual fence intersection. Post-adjusting pitch similarly moved the eye;
first-person height changed from 1.65 m to approximately 2.38 m.

`chaseMapCamera` now changes the look target while keeping the tested eye fixed.
Look pitch and road pitch retain that eye; a close sight line is extended when
needed to stay below MapLibre's canonical tile limit of zoom 25. An intermediate
local candidate raising the limit to 28 failed actual background rendering at
zoom 26; it was rejected. The final regression also constructs native canonical
tile IDs. No field-of-view change, new renderer, collider removal or geometry
simplification is used. The opt-in graphics panel records desired eye and actual
Three.js eye for future camera investigations.

Offline native-transform checks cover the stadium fence, all four camera modes,
walking/driving, elevated roads, look pitch and portrait/landscape/4K sizes. They
retain the eye within 1 mm and keep tile IDs valid. Actual desktop Street,
Third-person, First-person and explicit Overview respond; moving away restores
pullback and player visibility. Very close collision contraction still hides the
own avatar deliberately, rather than rendering the camera inside its body.

A valid 60,027.2 ms desktop capture includes intermittent walking, reversing and
turning with Street/Third-person changes, plus idle observation. First-person
inspection and driving are outside that capture; its free-text label mentioning
driving is not evidence of driving during the measurement. Startup: p95 20.7 /
max130.7 ms, 12 over50 and one over100. Settled: 4,477 samples, p95 20.9 / p99 43.4 /
max72.7 ms, 26 over50, none over100. Long tasks: 37, max92 ms. These results do not
meet the 20 ms settled-p95 target and are not a comparable FPS improvement over
the earlier route, a full gameplay pass or physical-phone acceptance.

The preview restart also exposed a lost-profile error: the simulation continued
reading `self.life` after a refresh returned no player. A profile guard now clears
input/inertia and waits without changing saved position or journey. In-place
sign-in from a cleared/different identity rebuilds the active scene from the
validated profile, avoiding an orphaned parked car. The guard has an offline
regression; broader expiry/re-authentication acceptance remains open.

Ignored proof: `stadium-camera-fixed-20261024.json`,
`stadium-camera-close-clear-20261024.png`,
`stadium-camera-overview-clear-20261024.png`,
`stadium-camera-third-clear-20261024.png`,
`stadium-camera-first-clear-20261024.png`. No release.


Final-build follow-up (outside the capture): ordinary story resume retains the
signed-in profile and creates a usable parked car. Manual acceleration, Space
braking, reverse, parking/exit and walking respond at the stadium frontage.
No console errors after the final build (08:35 UTC) were observed; older errors
from the rejected zoom trial and pre-guard expired session remain historical.
239 smoke checks, 31 focused camera/collision/motion checks (before the additional
profile guard), 10 final focused camera/stability checks, docs/file guards and
production build pass. `git diff --check` passes. These are local checks, not
an unskipped bridge journey, full-city or phone acceptance.


## 24 October — native tile envelopes before coordinate decoding (local)

Fixed-label profiling narrowed the remaining collision-refresh stall to native
source geometry conversion, rather than authored shapes or the grid. Added a
conservative canonical-tile rejection before lazy GeoJSON getters in collision
and facade refresh. All2,614 active tiles /1,437,918 building-feature instances
pass the clipping-envelope audit. Nearby rings/holes, IDs, height rules and
ordering match the full fallback; no model/collider reduction or new fetches.
See [native building-query evidence](native-building-performance.md) for source
identity, audit, reproducible native CPU comparisons and limitations.

A valid optimized60,006.2 ms warm desktop capture includes walking/reverse,
turning, car entry, acceleration/brake/reverse and parking/exit, plus idle
observation. Settled4,913 samples: p95 13.9 / p99 23.1 / max70.2 ms, one over50,
zero over100. One53 ms long task. Physics refresh max25.6 ms (native21.5,
authored0.2, index0.3); facade26.1 ms. No new console errors. This is not a
controlled before/after frame comparison, cold entry or a phone pass.
243 smoke checks,27 focused checks, original physics geometry/movement hashes
and build pass. Remaining maxima in this warm run include simulation29.5,
facades26.1, walker24.9, city-life23.5, minimap20.3 and road-surface19.1 ms;
these entry-point maxima are not complete nested call stacks or GPU timings.
No release, source-map swap, player reset or terrain activation.
