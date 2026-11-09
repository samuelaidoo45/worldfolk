# Liberia Road western native exteriors

**3 November 2026 · Osu / OSU-01 · two partial exterior estimates.**

Native **1275502116 / OSM way637751058** retains all sixteen distinct corners,
short setbacks and the full notched outline. Its dark hipped roof, pale estimated
eaves band and neutral hidden walls are separate from native **1275502132 /
way637751066**, the long pale-roof annex. The latter's flat closure is an explicit
estimate: roof pitch/assembly are unverified. No copied southern tall facade,
windows, door, occupant, interior, boundary or public admission is invented.

## Sources and unresolved conditions

[The source packet](trade-west-north-source.json) retains full native features,
per-property Esri metadata queries, research image hashes, exact viewpoints and
separate dates/rights. [The Google overhead view](https://www.google.com/maps/@5.550792,-0.1987829,67m/data=!3m1!1e3)
shows the selected roofs; capture/publication/upload dates are **unknown**, reviewed
3 November 2026. Two displayed-coordinate controls fall inside the main plate and
one inside the pale annex. Display coordinates are rounded, not surveyed accuracy.
Esri/Vantor GE01 context is independently queried at all three properties and
dated **6 March 2025**, with0.46m resolution/8.47m stated accuracy. That historical
canopy/context capture does **not** date the selected Google roof shapes. Different
display providers do not establish independent image acquisitions. Green/brown
pixels under canopy do not prove demolition, missing buildings or grass extents.

[Street View panorama PSDcKfrbcwdjmZwc2-Jvwg](https://www.google.com/maps/@?api=1&map_action=pano&pano=PSDcKfrbcwdjmZwc2-Jvwg&heading=270&pitch=0)
is **September 2024** context: street trees and a wave/circular-opening private
boundary obscure the facades. Public approach, tree-edge bare soil, pavement,
drain/planting extents and the boundary are not registered by this roof batch.
Publication/upload dates remain unknown; review is3 November2026. Research pixels
stay in ignored cache and never become runtime textures. OSM data retain ODbL
rights; original meshes use vertex colours. Raw ways are version1, last edited
25 October2018, in the pinned22October2026 PBF; neither timestamp dates buildings.
Missing raw heights/levels remain missing; legacy4.5m is not a measurement.

**Northern1275502118 /way637751059 remains unowned and unconstructed.** Its attempted
pale-line control is outside its native plate, under canopy; it may identify a
wall/eave rather than roof. It is rejected, not tuned to fit or counted complete.
Prior1202583866 roof/native-plan, grey booth/service1084626406 and older whole
wall holds remain intact. Every hold must return before area closure.

## Integration and bounded cost

Whole native contours and road geometry/profiles/class widths plus0.6m margin are
retained. Cached whole solid colliders match the exterior obstacles, with no door,
roof floor or admission. Estimated main eaves3.3m/peak5.2m and annex2.8m/top2.9m
are not measured. Main pale fascia0.12m/hidden extent is estimated; its face splits
the wall in one mesh rather than overlapping a coplanar overlay.

| Exterior | Vertices | Triangles | Draws | Packed gzip |
| --- | ---: | ---: | ---: | ---: |
| Notched dark hip |125|140|1|2137bytes|
| Pale annex |19|20|1|393bytes|

New total144vertices /160triangles /2draws /2530gzip bytes; no lights, textures,
actors, timers, extra shadow pass or frame-loop survey. Connected geometry is
494794/500000 vertices and total static/human LOD gzip6497443/6500000bytes. Existing
gates remain:5206vertices/2557gzip bytes of headroom. All65 prior static and2human
roots retain **201 files byte for byte**, including the older shared renderer's
default output. Only the two reviewed native owners are added; removing them
reconstructs all previous owners. All629 inferred environment chunk hashes/counts/
bytes and old URLs remain, with zero old points under the two new envelopes.
Provenance changes dffbb34dd68ed381 →0a132705e4d40179; inferred plants are not a survey.

## Verification and next action

Production build,6 focused /452 connected /697 smoke checks pass.23 construction
receipts /2557 pins,735 read-only save-report input pins and66 normal Worker served
files match. Four area and three frontage outputs reproduce. Both built fixture
views pass visual/console review; neutral fixture ground is not surveyed paving.
Normal saved-state preview remains on port3002. No D1 writes/reset, release or
prepared-v3/DEM activation. A signed-in connected visit and real-phone acceptance
remain open.

The ledger contains14 partial building /1 partial road records,31 Finance links
and406 pending component items; these are **not completed properties or an Osu
completion percentage**. Current conditions, hidden facades, actual ground,
boundaries, infrastructure, everyday life and the whole Osu denominator remain open.

Next independently register the western wave/circular-opening boundary and public
approach/tree-edge/pavement/drain/planting extents using current-source search,
complete native barriers/roads and distinct controls. Return to the northern roof
and older holds. Remain in OSU-01; do not clip/shift scenery or narrow roads to fit.

Reproduce with `npm run city:block -- build osu-finance-drive-close` and its
`verify` command, `npm run city:area -- verify osu`, and
`node scripts/city/prepare-civic-frontage.mjs verify`. The focused test is
`tests/trade-west-north.test.mjs`; ignored proof files live under
`.cache/city-trade-west-north/`.
