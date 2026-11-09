# Liberia / Starlets junction controls

Implemented and locally checked on 3 November 2026. This is traffic simulation in the active Osu OSU-01 batch, not acceptance of the physical junction or current conditions.

## Native source and retained geometry

The pinned Geofabrik Ghana snapshot data-through 22 October 2026 supplies four signal nodes:102665939,102670902,102671098 and3579274496. Incoming owned ways are525669425,846061877,522486267 and521717608. Upstream ways525669426,11155713 and447600245 extend braking across short approach boundaries. All seven complete native lines/73 vertices equal the released raw road source. The query/report retain versions, edit dates, tags, bounds and ODbL attribution; node edit dates are not photo capture dates.

[Native query](liberia-junction-native.json), [construction seed](liberia-junction-controls.seed.json), [generated review](liberia-junction-controls-review.json), and the reproducible native/control stages in the block recipe preserve the evidence. Both actual released z14/z15 MVT tiles activate all four controls after native geometry restoration. No raw map, routing graph, native ownership or released asset URL is replaced.

OSM signal nodes describe regulated road topology rather than surveyed pole positions; nearby nodes can belong to one controlled junction. See the [OSM tagging reference, pinned revision](https://wiki.openstreetmap.org/w/index.php?title=Tag:highway%3Dtraffic_signals&oldid=3066264), last edited6 August2026/reviewed3 November2026. It has no image capture date.

## Runtime behavior

NPC vehicles, auto-driving, taxis and tro-tros share the same four coordinated controls. Each control binds only its incoming owner/upstream roads and matching direction. Unrelated roads and cleared positions are excluded. Selected map speed tags cap approaches at50km/h, with447600245 at30km/h; these tags do not certify present roadside signage. Red braking looks ahead120m and leaves at least3m centre clearance, increasing for longer vehicles to half their length plus0.5m.

The44-second cycle,2-second all-red clearances and9m virtual stopping setbacks are game estimates, not measured controller timings or painted stop lines. Readiness requires the exact compatible active release and all four full incoming native lines. Generic target-junction poles are suppressed only when native controls are ready, while existing generic density selection is preserved. Logical controls never add meshes, colliders, textures, lights, actors or timers.

## Verification

Build and10 focused/525 connected/770 smoke checks pass.35 receipts/3069 pins match; four area/three frontage outputs reproduce.759 public-save inputs match; all144 complete entry records including nearby collider counts are unchanged.98 served files match the build. All14750 public files/230674037bytes match the built output. The prior207 packed files and629 environment payloads/old URLs remain identical; environment6113120dada3c968 and native ownership are unchanged. Connected496682/500000 vertices and6497443/6500000 packed gzip bytes are unchanged.

The local browser diagnostic passes all8 car/bus stop-and-resume cases and the three phase buttons, with no console warnings/errors. The corrected tree street fixture also renders without warnings/errors. Review captures and final integrity proof stay ignored under.cache/city-liberia-junction-controls/. This diagnostic is not a signed-in full visit, real-phone or smooth-frame acceptance. Normal saved-state Worker3002 runs without database initialization/reset. No deployment.

## Remaining construction

The northern physical median, kerbs, ramp/crossing levels, pole base and painted stop-line location remain unresolved. The prepared936-vertex signal is still unplaced. September2024 panoramas and undated plan imagery remain historical/context references; exact capture day, publication/upload and current condition are unknown. Preserve the rejected ground correspondences and guided-match failures from the [median study](liberia-median-ground.md). Do not manufacture a uniform slab, narrow native roads or assign a physical pole from a topological node. Resolve the closed contour, independent ground controls and shared walking/driving/collision/server levels before physical construction. Old roof/booth/whole-wall and Osu denominator holds remain.
