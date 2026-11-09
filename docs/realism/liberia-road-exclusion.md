# Liberia junction: road surfaces around the northern median cap

Implemented 3 November and locally verified 4 November 2026 · Osu / OSU-01.

The registered northern cap/flank section now excludes generic asphalt and pavement spill from the three adjoining native roads. The 25.87 m² source outline is a horizontal work section, not a constructed raised median. The removed area displays the existing neutral ground. Its material, kerb heights, crossing slopes and the full junction remain unaccepted.

[Construction seed](liberia-road-exclusion.seed.json) · [source and dates](liberia-median-outline-source.json) · [reproducible result](liberia-road-exclusion-review.json) · [builder](../../scripts/realism/build-liberia-road-exclusion.mjs) · [regressions](../../tests/liberia-road-exclusion.test.mjs).

## Source and interpretation

The exact Google Maps satellite URL, Google/Airbus/Maxar credit, original 1728×958 capture hash and four native UI coordinate controls remain in the source record. First three controls fit the display; the fourth is withheld. Its 0.012 m residual measures internal display consistency, not surveyed accuracy. Four-pixel selection uncertainty excludes unknown georeferencing and edge identity errors. Satellite capture, publication and upload dates are unknown; review was 3 November. September 2024 Street View supplies historical context only. No current-condition acceptance is inferred from a recent review date.

Sixteen selected vertices bound the rounded cap and adjoining flanks. Edge 10 closes only the review packet: the actual median continues south. The diagnostic overlay marks that artificial cut magenta; no transverse physical kerb or collision is built there. Research pixels remain ignored and are not distributed as runtime textures.

## Shared construction and access

Offline polygon subtraction applies to every asphalt and pavement polygon for native ways 514875713, 521717607 and 522486267. Their complete 13 + 2 + 5 source points, road tags, graph and saved route coordinates remain exact. The already corrected western entry needs no further subtraction; two polygons on each of the incoming/opposite roads change. The reported removed polygon areas include overlapping asphalt and pavement layers and must not be summed as unique land area. Remaining intersection is floating-point noise, below 0.000001 m².

The prepared 69-feature packet is used by city-home, 2D and 3D road presentation, including hole-aware review fixtures. It replaces the corresponding wide generic surfaces rather than stacking another road on them. Shared road warnings, pedestrian avoidance and NPC/routed lane targets use 31 offline-compiled normal-face intervals. Gameplay interpolates a bounded interval and clamps existing widths; it performs no source-polygon clipping or survey intersections. Outer carriageway edges remain estimates. Prior straight-section measurements stay unchanged.

The selected cap interior is off-road for warnings and clear for tested pedestrian footprints. The existing shared ground remains 0 in rendering, walking, driving and server validation. No raised floor, obstacle, new actor, signal controller or admission grant is introduced. Manual driving can still leave a flat roadway as elsewhere in the current game; this patch does not claim a physical median barrier.

The prepared signal base point is now outside the corrected road envelopes. That is not permission to place the mast: a conservative 0.3 m clearance circle crosses the selected review boundary (nearest edge about 0.139 m), and actual top/foot/crossing levels and full surroundings remain unverified. The signal model, collider, physical median and traffic stop line remain unplaced. Existing native four-approach virtual traffic controls continue unchanged.

## Verification and resources

Build, 7 new focused regressions, 24 combined road/entry checks, 544 connected checks and 789 smoke checks pass. Route and actual NPC tests check rotated bus footprints on asphalt, clear of the cap, without snapping. Four area and three frontage outputs reproduce. All 38 stage receipts / 3211 input-output pins match. Public-save reports have 763 verified pins; all 144 complete entry rows, including nearby-collider diagnostics, remain unchanged.

All 14752 public files / 230740227 bytes match the final build; 102 served local assets match their source hashes. Two bounded runtime modules are added; no old asset is removed. All 207 prior packed model files and entries, native maps/graph/ownership, and 629 environment payloads/old URLs are preserved. Cover/tree/prepared-signal data changes are source-hash metadata only: restoring each prior input hash object reproduces its original complete byte hash.

Road presentation rises from 773 to 877 geographic vertices, within the unchanged 1024 gate. The new generated packet is 58526 bytes. Connected model cost remains 496682/500000 vertices and packed static/human gzip remains 6497443/6500000 bytes. No new packed model, texture, light, actor or timer is added. These are bounded-resource checks, not smooth-FPS or phone acceptance.

Junction, diagnostic-outline, entry and corrected-tree fixtures render with zero console errors/warnings; studio lighting and neutral ground are labelled. Normal saved-state preview remains on port 3002. Proof is under the ignored .cache/city-liberia-road-mask/ directory. No deployment, database reset, prepared map/DEM activation, full signed-in connected visit, accepted property/town or physical-phone result.

Next: register the actual outer carriageway kerbs and joins beyond the selected cap, and independently resolve lowered-crossing and kerb top/foot levels before constructing paving or placing the prepared signal. Preserve the artificial southern cut, rejected correspondences, western entry/old straight samples, native routes/saves/resources and existing roof/booth/whole-wall/current-reference/Osu-denominator holds. Continue OSU-01; do not open another locality.
