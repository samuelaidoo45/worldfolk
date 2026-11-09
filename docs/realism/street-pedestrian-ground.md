# Street pedestrians follow shared ground

**30 October 2026 · local connected-life correction · Osu / OSU-01 / ACC-287.**

Generic street residents previously used horizontal building movement without a
floor reference. Their bodies did not carry elevation through spawning, walking,
turning, player yielding, impact motion or nudges. Correct rendered foot placement
alone could not make these movements agree with raised paving and ramps.

Street footsteps now use the existing player/shared precinct floor solver, with
the original NPC collision radius of0.42m. Each accepted position carries the
resolved floor. The player mover retains its default0.28m radius. Spawn checks
resolve a reachable low floor before testing finite obstacles. A distant patrol
endpoint cannot reject a climb merely because its final height exceeds one step;
intermediate footsteps still pass the shared0.245m vertical reach rules. Existing
0.6m waypoint turnaround/pauses remain; no new route or admission is inferred.

Carriageway checks also apply to intermediate slide attempts. An explicit veto
keeps a sub-centimetre rejected step from being accepted by the player's existing
movement tolerance. Rejected moves retain their matching position/floor. Existing
road-overlap escape, cross-street/highway/layer exclusions and private/native
obstacles remain. The game passes the player's current elevation to the local
simulation so people on another level do not yield or get nudged below it.

All18 pedestrian /14 traffic caps, seeding cadence, native road IDs, vehicle
routing and vehicle road heights remain. No new models, terrain, GPU resources,
lights, timers, schema or saved-player state are introduced. Ambient residents
remain local simulation and never inflate live-player counts. This follows the
[render grounding correction](ambient-actor-grounding.md), which still controls
relative animation bob independently.

## Source scope and acceptance

The tests use actual Finance native obstacles, mapped carriageways and the
existing shared cover/paving geometry. Its January2016 source remains labelled
historical context with estimated dimensions; this is a simulation correction,
not a new appearance reconstruction, surface survey or current-reference pass.
The synthetic seed/patrol lines exist only in tests and do not add map paths.
No source pixels, private admission or new resident identity is asserted.
[Current source research](finance-current-source-review.md) remains exterior/
native-venue-unbound. DEM stays disabled; active map and ownership stay unchanged.

## Local verification

Six new checks fail against the saved previous runtime and pass after correction.
They cover the actual cover's ascent/descent with authoritative elevation checks,
finite0.42m collision, tiny rejected steps, carriageway veto, raised-floor spawning,
patrol descent/turnaround, yielding, impact, nudges and vertical separation.
28 focused checks,345 connected checks,588 smoke checks and the production build
pass. The connected recipe also pins the application call sites and retains the
existing patrol, intersection and traffic/proximity regressions.

13 receipts contain1,360matching source/output pins; four save/source reports
retain679matching inputs. All39served files match source hashes. The LOD manifest
changes only its navigation-source hash: packed static/human model metadata and
binaries remain identical, at498,798/500,000connected vertices and6,474,755/
6,500,000gzip bytes. These are resource bounds, not smooth-FPS/device acceptance.

Preview3002was rebuilt/restarted with existing local state. Browser control is
unavailable; rendered signed-in approach/activity/stop/return and physical-device
acceptance remain open. The same block retains31references,75explicit component
entries and406pending work items. No new property/block/town acceptance, commit,
push or deployment. Continue the pending native585974960access/boundary/ground
review, adjoining ordinary structures and public surface/drain joins in this
block before expanding elsewhere.
