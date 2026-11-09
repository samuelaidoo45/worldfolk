# Liberia / Starlets short native routes

Locally implemented and verified 4 November 2026 · Osu / OSU-01. **No deployment or whole-junction/property/area acceptance.**

Short rides that begin or end inside the Liberia–Starlets turn now follow the same curved guide as complete routes. End-of-trip poses stay on the guide without snapping to the old native axis. Raw coordinates, total distance and saved progress are unchanged. Repeated matched passes use a bounded lookup; unreviewed internal joins, shortcuts and reverse travel keep legacy behavior. The fixture cancels animation while paused, including its first scheduled frame.

[Previous shared turn](liberia-shared-turn.md) · [route matching](../../public/game/liberia-turn-route.js) · [guide geometry](../../public/game/road-guide-geometry.js) · [short-route regressions](../../tests/liberia-short-routes.test.mjs) · [shared runtime regressions](../../tests/liberia-turn-runtime.test.mjs) · [browser review](../../public/game/benchmarks/liberia-turn-runtime-visual.html).

## Matching, movement and preservation

Contiguous directed native segments match within 0.16 m to tolerate six-decimal routing-graph coordinates. Native bend vertices must remain represented; endpoints alone cannot approve a shortcut. A route must overlap at least 0.2 m of the selected turn. Existing complete-route anchoring retains its established poses. New partial matches clip the guide only at the actual trip start or end; unreviewed internal side-road entries/exits cannot introduce a fabricated join.

Actual trip endpoints suppress the legacy blend on that side. Terminal position and heading use the final guide segment, preserving the stop instead of jumping back to the raw axis. Physical-distance scaling and bounded movement substeps remain active. Multiple recognized visits use sorted intervals and binary lookup over independent bindings to the original path; no recursive frame-loop wrapper growth occurs. Route coordinates, native total distance and serialized progress/revision values are not rewritten.

Seven focused regressions cover 84 exact/rounded/interpolated trip-and-lane combinations, more than 7000 complete bus rectangles, actual short-trip advance/stop/resume/finish, terminal poses, serialized cursor restoration, retained complete-route poses, repeated passes and rejected reverse/parallel/shortcut/unreviewed joins. Browser runs use the actual vehicle model and shared movement code for short-middle, starts-in-turn, ends-in-turn, full routed and ambient playback. These controlled flat-ground tests do not establish real auto-driving steering/tyre behavior, authoritative server arrival, a signed-in activity/save visit, FPS or phone performance.

The historical incoming-kerb diagnostic now explicitly uses baseMakeRoadPath. Its counterfactual uncorrected footprint conflicts remain visible rather than accidentally disappearing because the normal factory now corrects partial trips. Assertions and source geometry were not weakened to manufacture clearance.

## Sources, access and resource bounds

This behavior batch adds no image or geometry claim. The existing [edge source record](liberia-incoming-outer-source.json) retains exact Google overhead/panorama URLs, rights, separate review dates, unknown plan capture/publication/upload dates and September 2024 Street View capture months. Old or undated imagery cannot certify present road works. Research images remain ignored evidence and are never runtime textures. Driving offsets, timing and blends remain game estimates.

The existing 26 points of five surface ways and three-point loaded context way, selected kerb, 0.85 m guide inset, 193 stations, 159/256 query vertices and shared grade zero are unchanged. No surveyed kerb/median height, crossing datum, pavement extent/material, private admission, physical signal or DEM is invented. Native map/graph data, ownership, saved lives and released asset URLs remain preserved.

No new model, texture, light, actor, timer, packed file or world surface is introduced. Runtime differences are limited to the two route/guide modules and the review fixture. Pausing the fixture cancels its single animation-frame handle and stops simulation-frame advancement; resuming schedules one loop. This fixes review-harness behavior, not a claim of normal-game frame-time improvement.

## Verification and remaining work

Build, 7 new focused / 584 connected / 829 smoke checks pass. 41 receipts / 3499 pins and 777 public-save pins match; all 144 complete entry rows remain unchanged. 5 connected browser runs complete with zero blocked moves, including pause/resume. All 14761 public files match the build and 111 served assets match source hashes. The 207 packed files, 629 environment payloads and native geography/ownership remain unchanged. Model geometry 496682/500000, packed gzip 6497443/6500000 and road presentation 996/1024 remain within existing gates. No deployment, signed-in full-visit or phone acceptance.

All 14761 public files (230883709 bytes) match the production build. Four area and three frontage outputs reproduce. Ignored source/hash/browser/resource evidence lives in .cache/city-liberia-short/. Whole Osu's boundary and accepted denominator remain unresolved; no accepted town or administrative checkpoint is added.

Next: Continue Osu OSU-01 with a signed-in Liberia/Starlets live-world visit: verify actual auto-steering/tyre physics, native junction choices, contacts, mapped stops/recovery, arrival/exit and saved-trip continuation. Complete, partial and clipped native-route playback now pass bounded local tests; unreviewed internal side-road joins, reverse routes and shortcut chords retain legacy playback. Then resume the unfinished civic/coastal ordinary-property/infrastructure ledger. Physical kerb/crossing levels, complete median/signal footprint, current captures, roof/booth/whole-wall and Osu boundary/denominator remain open. Preserve native maps/graph/saves, resources and public/private access. No new locality, publication/provider login, D1 reset or prepared map/DEM activation.
