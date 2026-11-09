# Native building-query CPU work — 24 October 2026

Related: WF-024 and WF-001, still partial. Local changes; no release or map
activation. Geometry, crowd budgets and physics step sizes are unchanged.

## Measured cause

The earlier stadium entry attributed up to 161.3 ms to `physics.refresh`.
Added fixed-label profiling splits native polygon selection, authored colliders
and collision-index construction. A subsequent entry diagnostic measured native
processing at 91.8 ms, authored work at 2.6 ms and indexing at 0.5 ms; source query
peaked at 26.3 ms. The capture began outside 3D and is **invalid for frame-time
comparison**. Its synchronous stage attribution is diagnostic evidence only.

MapLibre `querySourceFeatures` returns lazy GeoJSON geometries. The old refresh
converted every loaded building's tile coordinates before rejecting footprints
more than 90 m away. Facade refresh performed similar work over its 650 m reach.
A z14 stadium fixture contains 49,473 source-feature instances, including distant
clipped tiles, although its nearby buildings are authored separately.

## Change and safety contract

`native-tile-bounds.js` rejects distant canonical tile envelopes **before** the
geometry getter. Each query reuses decisions for the tile metadata objects, and
the geographic-envelope cache holds at most 96 entries. There are no additional
fetches, workers, GPU contexts or scene resources. Missing or invalid tile
metadata takes the original full-geometry path. The shortcut is explicitly
gated to the audited release identity; an unreviewed future source also uses
the full path until its clipping audit is accepted.

This applies to the bundled self-hosted source. The tile builder uses extent
8192 and buffer128 (1/64); rejection uses a conservative 1/32 buffer. A read-only
[audit](native-tile-bounds-audit.json) checked **every building-feature instance in
all 2,614 active tiles**: 1,437,918 instances, maximum buffer1/64, zero outside
the rejection envelope. These are duplicated/clipped instances across zooms,
not a unique-building or completion count. The tile inventory fingerprint is
recorded with the exact active-map source identity. Audit a changed tile builder
or map release before applying the contract to it.

The envelope is only a rejection test. Selected footprints retain native IDs,
original rings/holes, height rules, order and existing exact collision/penetration
checks. Actual z14/z15 map comparisons cover the stadium, Mall, Polo and Osu;
facade selection/design matches the full fallback. Separate regressions exercise
buffered corners, missing metadata and avoided lazy getter access. No authored
collider or building model was removed.

## Isolated CPU comparison

Node v22.23.2, macOS arm64, same pinned PBF tiles and selection positions. Three
warmups then 12 interleaved runs per method. Source wrapper construction is
outside both timings, matching `physics.nativeSnapshot`, not the whole refresh.
All four selected-geometry hashes match the independent pre-change full scan.

| Fixture | Decoded features before → after | p50 ms before → after | p95 / maximum ms before → after |
| --- | ---: | ---: | ---: |
| Stadium, z14 | 49,233 → 7,729 | 41.266 → 14.421 | 100.480 → 18.023 |
| Osu, z14 | 49,233 → 6,814 | 38.497 → 12.452 | 166.386 → 24.364 |
| Mall, z15 | 4,335 → 601 | 2.969 → 0.756 | 8.314 → 1.652 |
| Polo, z15 | 4,023 → 948 | 2.850 → 1.115 | 13.485 → 10.780 |

Timings include host scheduling and GC within each measured call. Twelve samples
make p95 the maximum; they do not establish a universal percentile or gameplay
FPS. Map query allocation, authored shapes, index creation, rendering, GPU,
network, cold load and phones are excluded. Residual main-thread work remains.

## Reproduce

```sh
node scripts/benchmarks/audit-tile-buildings.mjs
node scripts/benchmarks/native-building-refresh.mjs
node --test tests/native-tile-bounds.test.mjs tests/building-collision-bounds.test.mjs tests/facade-selection.test.mjs tests/traffic-routing.test.mjs tests/chase-map-camera.test.mjs
npm run check
npm run build
```

The audit reads the active source and never writes map assets. Private browser
captures and machine timing output belong in ignored `.cache/` or
`review-artifacts/`; the public audit contains only bundled source metadata.

## Optimized browser verification

A complete, valid 60,006.2 ms capture starts inside the already prepared stadium
world. It includes forward/reverse walking, a full camera turn, entering a car,
acceleration, Space braking, reverse and parking/exit, with idle observation
between actions. Post-exit walking also responds; some of that last check is
outside the timing window. No console errors were observed after the final
build. Ignored evidence: `stadium-native-tile-after-20261024.json` and its PNG.

Desktop Chrome, viewport1728×902, device DPR2, game pixel ratio1.25. Startup
p95 15.1 / max54.5 ms; settled4,913 samples, p95 13.9 / p99 23.1 / max70.2 ms,
one over50 and none over100. One53 ms long task. During this capture native
selection max21.5 ms, authored max0.2 ms, index max0.3 ms, full physics refresh
max25.6 ms, with zero refreshes over50 ms. Facade refresh max26.1 ms. These are
operation maxima from this run, not a controlled before/after FPS claim: the
entry diagnostic is invalid and the earlier camera capture used a different
viewport and action mix.

The capture precedes the final unreviewed-release identity gate; the audited
current-release path is unchanged. Four focused native regressions also pass
after that safeguard, and the final build/check pass.

All243 smoke checks,27 focused native/collision/facade/transport/camera checks and
production build pass. The original three-location physics fixture retains all
geometry and movement hashes. This does not close full gameplay acceptance.

## Remaining acceptance

Actual optimized browser verification is recorded in the main-thread performance
log. Keep source-query allocation, minimap/district/road updates, shader startup,
cold entry, other city routes and physical-phone acceptance open. This change
improves a measured CPU path; it does not accept city-wide gameplay smoothness,
current-image coverage, full simulation, expanded-map migration or shared terrain.

## Session-resume follow-up — 24 October 2026

The existing signed-in local desktop tab entered its saved Osu home through
Restart Life and Continue Story without returning to the launch splash. Continue
showed “Preparing your room…” before exposing the interior; moving/turning
changed the interaction prompt. Enter World then prepared Independence Square.
Separate live controls checks boarded a car, accelerated to21 km/h, braked to0,
reversed, parked and restored walking controls. This is a narrow local visit,
not a complete bridge/transport/two-player regression or proof of cold rendering.

A valid60,003.9 ms warm capture at1728×958/DPR2 included brief movement and
substantial idle time. Settled5,595 samples: p95 11.9 /p99 23.9 /max59.2 ms, one
over50, none over100; startup p95 12.6 /max39.9 ms. One59 ms long task and one
MapLibre script attribution at55.9 ms remain. Driving checks were after the
recorded window. Ignored report: `review-artifacts/session-resume-20261024.json`;
parked screenshot and AX text share that prefix. No before/after claim follows.

The console recorded multiple Three.js shader validation errors during home
startup at12:29:26 UTC, before the timed outdoor capture. Their empty program
logs do not establish a cause; black interior label planes were also visible.
The outdoor controls continued working, but shader startup/interior correctness
is **unresolved**, and this run does not establish error-free or full smooth
gameplay. No physical phone was tested.


## Subsequent interior-entry investigation — 24 October 2026

The empty-log shader failure reproduced in a long-running integrated tab, while
the isolated home rendered correctly. After a full reload, two integrated home
entries showed labels without new errors. Cause remains unproven. Shared entry
readiness, bounded failure diagnostics, sRGB room labels and coverage for all12
interior controller families are now implemented.14 GPU scene variants pass and
a deliberately broken shader is rejected. These are correctness checks, not
frame-time acceptance. Final-build home restart/continue entry and synthetic desktop context
loss/restore subsequently pass. Other integrated venue/recovery paths remain
unverified; no additional frame-time acceptance follows. See [the dedicated brief](interior-render-readiness.md).


## Bridge driving and road-wear filtering — 24 October 2026

A signed-in desktop session resumed the saved Osu sitting activity, held the
opaque room cover until ready, accepted explicit stand-up, then entered the
Mahama / Airport Bypass railway approach. Accelerate, brake, reverse and park
responded; no session reset or console error was observed. The subsequent
preview rebuild preserved sign-in and the saved outdoor position. This is a
local session/underpass check, not an expiry, multiplayer or complete elevated
interchange regression.

The initial valid60-second capture (Chrome156,1728×902, device DPR2, renderer
pixel ratio1.25) included short driving bursts and substantial stopped time.
Settled4,210 intervals: p95 19.8 /p99 58.5 /max169.3 ms,61 over50 and4 over100.
There were73 main-thread long tasks. Road-surface update reached65.1 ms with30
calls over50. Passing the p95 threshold alone does not establish smoothness.
Ignored evidence: `review-artifacts/bridge-driving-before-20261024.json`.

The road-wear generator now rejects distant segment envelopes before expensive
coordinate serialization, seed hashing and trigonometry. The184 m envelope is
conservative for the active Accra bounds and retains the exact180 m wear-point
selection. Long segments crossing the neighbourhood are retained, even if both
endpoints are far away. Geometry, seeds, nearest32 ordering and suspension /
collision behavior are unchanged. No synthetic potholes are represented as a
real road-condition survey.

`node scripts/benchmarks/road-surface.mjs` uses1,409 retained context roads and
120 moving viewpoints. Three warm repeats changed p95 from5.481–6.003 ms to
0.415–0.485 ms; output SHA256 is identical
`0620542444f6db4be64e44760fd160141d304d7b44abb5c7c5dddb54f0a31544`.
This isolates CPU generation and excludes MapLibre source reads/setData, GPU
work, browser frame timing and physical phones. New boundary/long-segment
regressions preserve the original output throughout the active map envelope.
The opt-in synthetic interior GL profiler is also covered by four offline
checks; initial14-room data still finds new first-draw shader programs in13
rooms. No first-draw root-cause or startup acceptance follows.

The rebuilt warm60-second follow-up is valid at the same viewport and pixel
ratio. Short forward/reverse/braking bursts and stopped time again used the
bypass approach, but exact action timing, traffic and loaded geometry differed;
these are not controlled before/after whole-frame results. Road-surface update
max14.5 ms, zero calls over50. Settled3,498 intervals: p95 21.2 /p99 38.2 /
max99.5 ms,19 over50, none over100.24 long tasks, max96 ms. The p95 is higher
than the earlier19.8 ms; frame spikes remain. Do not use the recorder's automatic
20/40 ms assessment labels as smoothness acceptance. Report:
`review-artifacts/bridge-driving-after-20261024.json`. No new console errors.
All334 smoke checks,36 focused road/bridge/session/profiler checks and production
build pass. The preview is restored on3002 with saved state retained.
