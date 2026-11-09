# Ambient residents: stable grounding between animation updates

**30 October 2026 · local correction; ACC-287 / connected precinct life.**

Ambient residents animate at the existing distance-dependent cadence. The old
render path then added elevation and pose offsets on every visible frame. When
animation skipped a frame, the previous world floor was added again. This made
people bounce or rise above raised paving, platforms and seated positions.

The ambient pose update now uses the existing relative-bob grounding routine also
used by peers. An animation update captures only its local vertical bob; every
rendered frame assigns bob + current elevation + pose offset exactly once.
Changing a floor/seat offset on a skipped frame takes effect immediately. Vehicle
height and road bounce, player/peer state, avatar clothing, animation cadence,
actor limits, collision/floor geometry and saved life are unchanged. No new
models, GPU resources, timers, database schema or world coordinates are added.

Three regressions reproduce failure with the previous accumulation semantics and
pass with the correction. They exercise 1,200 frames at several cadences, changing
floors/seated offsets with skipped animation and untouched vehicles, plus the
shipped rig on the Finance cover's shared authoritative floor. The prior rig test
fixture's floor reference was corrected before the final red/green comparison.
The connected recipe pins the actual renderer module as well as the tested pose
helper. These are model/fixture checks, not a browser visual or smooth-FPS pass.

At this checkpoint generic street-pedestrian simulation still used the older
horizontal mover. The subsequent [shared street-ground correction](street-pedestrian-ground.md)
now carries spawn/movement/turnaround/yield/impact/nudge elevations. Neither
correction alone establishes rendered or whole-area life acceptance.

The [source review](finance-current-source-review.md) records the exterior imagery
leads examined while this independent correction was made. No new current facade
or town completion is claimed. No commit, push or deployment.

## Final local verification — 30 October 2026

15 focused checks, 331 connected checks and 582 smoke checks pass, as does the
production build. Three corrected fixtures fail with the original accumulation
semantics and pass with the shared grounding routine. The connected recipe now
pins the renderer, pose helper, actual male GLTF and both source buffers.
13 stage receipts contain1,350matching input/output pins. Four source/compatibility
reports retain679matching inputs; all36served modules/assets match source hashes.

The static LOD manifest matches the previous construction checkpoint exactly:
498,798/500,000connected vertices and6,474,755/6,500,000gzip bytes. No static asset
budget was raised. Preview3002was stopped for the build and restarted with its
existing state. Browser visual, signed-in gameplay and physical-device acceptance
remain open; no release.
