# Supermarket carriageway: paired finite-edge review

9 November 2026. Osu / OSU-01. **Source preparation and reusable construction tooling only.** Three newly captured views reveal both sides of the Starlets'91 Road carriageway and its planted median. The two sides do not yet establish a registered road profile. No asphalt, road network, paving, collider or parking block is changed.

## Reference evidence and frame integrity

The [source register](valco-road-edge-source.json) records exact panorama URLs, independent origins, headings, viewport sizes, original image hashes, capture metadata and component picks. Capture month is **August 2024** for all three origins. Publication and upload dates are unknown; review date is **9 November 2026**. At the eastern origin, the visible imagery timeline offered August 2024 and January 2016; “See latest date” returned August 2024. This does not certify current conditions.

Original screenshot bytes and coordinate-grid displays remain ignored local research. They are not runtime textures or public repository media. The screenshot API returned JPEG bytes, preserved without resampling and stored with JPEG filenames. Source rights remain Google Street View reference/research only. The new audit pins all originals, capture metadata, displays, old pole controls, native map and its own implementation inputs.

A first capture after resizing had a left black strip and displaced UI. It is retained as a rejected diagnostic, with no measurements used. Reloading at the declared 1728 ×958 viewport restored the frame. The accepted source apparatus records viewport before and after capture, image header dimensions, full canvas DOM rectangle and matching canvas buffer. Those checks establish frame provenance, not optical calibration or absolute camera accuracy.

The shop-side toe is observed from three origins. The median-side toe has only two usable independent views: the camera car obscures the relevant near segment in the middle view. Its visible distant edge is not extrapolated backwards or counted as another observation. Rotating one panorama does not create another independent origin.

## Reusable paired-edge construction audit

[The helper](../../scripts/city/panorama-carriageway.mjs) builds on the existing finite ground-edge audit. It checks each side independently, intersects their actually observed longitudinal intervals, then reports both sides over the same finite span. It retains every camera estimate, side order and declared height scenario. It does not average a polygon, choose the most convenient view, assign a road height or activate geometry.

The study retains native road **514454853** and its original segment endpoints exactly. The requested native-line span is a finite work scope around the selected concrete block, not a surveyed property boundary. Offsets of −0.25, −0.15 and0 m relative to the pole-base plane are sensitivity cases; they are not measured kerb heights or a calibrated road datum. The existing 0.35 m cross-view diagnostic threshold is retained.

- At0 m, shared paired coverage is **1.9413 m**. Shop-side spread reaches **1.0348 m** and median-side spread0.4546 m. Conditional endpoint width intervals span5.1726–6.6619 m.
- At−0.15 m, shared coverage falls to **1.2514 m**; shop-side spread remains0.9523 m. Conditional endpoint intervals span5.6932–7.0859 m.
- At−0.25 m, the shop-side observations do not share the required one-metre finite extent. There is no paired road width for this case.

These are projection diagnostics under declared assumptions, **not physical road measurements**. The 9 m gameplay class default remains an explicit estimate, but these results alone cannot choose its replacement. The finite coverage also does not establish the entire block footprint and adjoining transition. Accepted width, absolute accuracy and road height remain null. The existing [concrete-block preparation](valco-parking-blocks.md) stays inactive.

## Checks and preservation

The connected-check receipt now pins both new study reports, every declared input and the ignored prepared block packet. Import discovery alone could not see those filesystem reads; a regression test prevents stale check reuse after source revisions.

Twelve focused checks cover a synthetic six-metre road from independent cameras, disjoint finite evidence, same-origin rotations, missing/duplicate cameras, crossed edges, correlated height sensitivity, retained disagreement, actual source/metadata hashes, occlusion, native geometry and no-activation invariants. The new resumable `valco-paired-road-edge-study` stage consumes the preceding block study and fails closed if its recorded conflict changes without review.

Final connected/smoke and source/block/area/frontage verification results are recorded in the [production checkpoint](city-production-state.json). No runtime bytes changed, so this preparation runs no new production build, D1 session, gameplay or physical-phone benchmark. The exact public-to-built proof compares the existing bundle, not a new build. Source inspection is not gameplay acceptance.

The historical estimated tree,225.54 m² selected connected paving, porch, utility, persistent photo/explicit-stop/return, old-save escape, source IDs, native contours, map versions, scene anchor and saved lives are preserved. Existing scene gates remain499,929/500,000 near plus reserve and6,498,895/6,500,000 static/human gzip bytes. These are not total transfer or smoothness claims. Accepted property/town counts do not increase; complete Osu, its denominator, current condition and terrain/device acceptance remain open. Nothing is committed, pushed or deployed.

## Reproduce and continue

Use `node scripts/realism/build-valco-road-edge.mjs --verify`, `npm run city:block -- build`, `npm run city:block -- verify`, `npm run city:area -- verify osu`, `node scripts/city/prepare-civic-frontage.mjs verify` and `npm run check`. Private source frames and metadata are required to reproduce the research audit.

Next capture less-clipped, forecourt-facing rotations at these same origins, while retaining the median observations separately. Independently identify matching drain-grate or kerb-joint controls and extend actual finite coverage around the full block footprint. Compare same-origin rotated controls to diagnose framing, then reconcile camera yaw/geolocation and shared road level without tuning picks to clear a collider. If street-level registration remains ambiguous, seek an independently registered overhead source with explicit imagery dates and uncertainty. Do not extrapolate the separate western5.59 m study, choose a convenient height case, flatten disagreements or install the solid merely to pass a mask. Remain in OSU-01 and continue the connected civic/coastal construction before another locality.
