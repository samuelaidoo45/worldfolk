# Finance frontage: fallen-frond support correction

**30 October 2026 · OSU-01 · local construction correction.** Same
[Finance block](block-production-pilot.md); no new locality or accepted property.

## Source and scope

The existing [tilted cover and three fronds](finance-cover-relief.md) already
represent the selected January 2016 frontage. Re-inspected saved frames:

- [Front panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=RG_84NDVyCZxVorOMyoGXQ&heading=0&pitch=-18&fov=75),
  `review-artifacts/finance-slabs-source-front-20261028.png`.
- [Western panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=O6qAs-QTug0IZSai9O7lhg&heading=60&pitch=-22&fov=50),
  `review-artifacts/finance-slabs-source-west-20261028.png`.

Capture month is January 2016; exact capture day, publication and upload dates
remain unknown. Review date is 30 October 2026. Google Maps / Street View retains
image rights. Source pixels remain private research, not runtime textures.
Reference ID remains `finance-cover-relief-2016`.

A tentative extra litter batch was discarded when inspection confirmed the three
fronds already existed. No duplicate fronds or new source appearance binding
ship. The retained source outlines, counts, colours, estimated spines and native
wall/owner/road coordinates remain. Current litter, exact blade placement/species,
maintenance and whole-frontage condition are unverified.

## Actual construction issue

The previous local build had 48 near-model and 20 medium-model vertex entries
below the shared cover/ground. Some thin leaf triangles also crossed the inclined
cover between their vertices. Merely raising isolated endpoints would not resolve
those intersections.

The offline builder now clips each thin triangle footprint against the existing
prepared ground and tilted-cover polygon. At each resulting intersection vertex
it derives a barycentric lower bound on the leaf's height. Monotone, capped height
updates satisfy those constraints with 12 mm estimated clearance. Coincident
source vertices stay welded. Heights cannot overshoot the greater of the actual
support requirement or original source height, nor exceed the existing 0.6 m
source allowance.

Only height values change. XY coordinates, indices, colours, UVs and vertex counts
remain. The source estimate is not treated as a measured photograph reconstruction.
The same existing cover plane still supplies rendering, collision, ramps and
server validation; litter adds no solid barrier, walkable surface, root mound,
excavation, material, light, texture, timer or frame-loop computation.

Preparation has two passes: the original cover establishes its native-aware
exclusion and walkable plane; after all neighbouring ground pieces are prepared,
the final frond geometry is fitted above those surfaces. This avoids a circular
requirement that the ground be built before its excluding cover.

## Verification and continuation

Four new regressions test a support wholly inside a triangle, holes/shared
vertices and bounds, the pinned historical XY layout with ground samples between
vertices, and actual near/medium/decoded shipped leaves above the inclined cover.
Existing source, ramp, finite collision, walking/return and authoritative-height
regressions remain. No private source imagery is needed to run these checks.

The previous-build comparison records zero below-floor vertex entries after the
fix; its existing walkable cover and three source-frond definitions match exactly.
Final resource, pipeline and served-byte evidence is recorded in production state.
These checks do not establish a browser screenshot comparison, signed-in
persistence, current conditions, whole-block/Osu construction or smooth phone FPS.
Continue the same block's ordinary roadside properties, source-backed surface/
drain connections, remaining infrastructure and rendered life review. No release.

## Final local verification — 30 October 2026

12 focused, 328 connected and 579 smoke checks pass; production build passes.
13 resumable stage receipts retain 1,344 matching input/output pins. Four source/
compatibility reports retain 677 matching inputs; all 35 served hashes match.
The existing preview was stopped before building and restarted on port3002 with
its persisted state. Browser inspection remains unavailable.

Finance remains98,747vertices/17draws near and6,744/9 authored medium. Connected
civic/Castle geometry remains498,798/500,000vertices, with1,202headroom. All static/
human LOD gzip is6,474,755/6,500,000bytes,353bytes above the preceding checkpoint.
No geometry allowance was raised. These are resource/fixture checks, not FPS or
physical-device acceptance.
