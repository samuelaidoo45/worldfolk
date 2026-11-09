# Finance Close shelter and screened wing — OSU-01 / ACC-287

**27 October 2026. Partial historical reconstruction; current condition and
whole-block construction acceptance remain open.**

## Native scope and source binding

The pilot retains 20 building records: 18 assigned and two adjoining context.
This batch changes native **1764985638 / way882492819** and
**1275502168 / way637751084**, with their exact contours, original empty names,
existing logical owner and original 4.5 m source defaults recorded separately.
It does not move, clip or reassign a building or road.

The nearest public panorama resolves to `-PAy9puVDvcMeDPl2FEweA` at
`[-0.1966668, 5.549269]`. Google labels its capture **January 2016**. Publication
and upload dates are unknown; reviewed 27 October 2026. No newer date selector
was offered. These are historical references, not current-condition evidence:

- [Heading 135 — low roof and screened wing](https://www.google.com/maps/@?api=1&map_action=pano&pano=-PAy9puVDvcMeDPl2FEweA&heading=135&pitch=0).
- [Heading 180 — open-sided shelter and metal boundary](https://www.google.com/maps/@?api=1&map_action=pano&pano=-PAy9puVDvcMeDPl2FEweA&heading=180&pitch=0).
- [Heading 225 — junction return and adjoining historical frontage](https://www.google.com/maps/@?api=1&map_action=pano&pano=-PAy9puVDvcMeDPl2FEweA&heading=225&pitch=0).

Register IDs are `finance-close-shelter-2016` and
`finance-close-screen-office-2016`. Credit: Google Street View / Google Maps.
Source pixels remain research-only; the roof, rails, grid pattern and louvres
are original geometry/procedural materials, not redistributed image textures.

Native shelter edge 0 is the north/front edge, approximately 15.05 m; edge 3
faces Finance Close, approximately 5.88 m. The exact road junction is
`[-0.1967736, 5.549262]`, shared by Finance Drive 11691142 and Finance Close
439346944. Native surfaces are tagged asphalt / paved, respectively; present
condition and class-default widths of 7 / 5 m are not a current width survey.
No connecting road, blanket paving, drain invert or unobserved gate return is
invented to fit the panorama.

The tall screened wing is bound to **1275502168**, not western 1275502162.
Its short north face 1 midpoint is bearing 126.79 degrees / 18.62 m from the
panorama; upper west face 0 is 152.16 degrees / 25.74 m. Foreground 1764985638
intersects both horizontal rays and obscures lower portions, consistent with the
view. Western 1275502162 is bearing 219.96 degrees, outside the heading-135 view.
This is a partial native/photo fit, not a surveyed height or current institution.

## Implemented components

The generic opaque 4.5 m shelter body is replaced by an estimated open-sided grey
mono sheet roof: low eave 2.7 m, rise 0.55 m. Four native-inset supports meet the
same prepared roof triangles used for rendering. Five boundary bays have pale
plinths, six posts and slender metal pickets/rails. Heights, support/picket counts,
slope, material and colours are estimates; pointed-tip detail is simplified.
The earlier undated overhead roof context does not establish when its form changed.

The screened wing has a pale estimated three-tier 10.8 m body, six upper west
screen panels with pale framing, and small upper north louvres. Only native faces
0 and 1 receive the observed treatment. Lower/southern/hidden faces remain neutral;
the full southern height is unverified. Exact roof assembly/pitch remains held:
a neutral flat context top is retained, not claimed as the photographed roof form.
No current tenant, institution, medical service or private admission is assigned.

The existing street atlas adds an original dense rectangular grid in unused
pixels, retaining its 1024 × 128 dimensions and older solid/glyph regions. Near
and medium models share existing paint/roof resources. No new logical package,
draw, texture definition, light, shadow pass, crowd or frame callback is added.

## Physics and rendering verification

Shelter collision now follows 55 bounded support/plinth/post/picket/rail parts
and an overhead native roof envelope from 2.7 to 3.25 m. There is no ground-to-roof
opaque body. A standing avatar has headroom; supports and the boundary remain
obstacles, and collision clears above their caps. The sloped roof uses a conservative
height envelope; this batch does not create rooftop walking or private admission.

192 focused checks, 441 smoke checks and the production build pass. Four built
views were reviewed with no fixture warnings/errors. All 24 served hashes and
671 refreshed report input hashes match; the existing 143-entry public baseline
remains clear. Tests compare actual near, authored medium and shipped packed medium geometry:
roof/support contact, open rear, boundary retention, source-facing upper screens,
foreground roof occlusion and neutral lower/hidden facades. Generic assertions
that every building needs an opaque body were corrected for this open shelter;
its real supports and roof remain explicitly checked.

| Measure | Result / unchanged gate |
| --- | --- |
| West-south near | 36,114 vertices / 18 draws |
| Packed medium | 16,584 vertices / 17 draws |
| West-south gzip | 140,751 bytes |
| Connected civic/Castle near | 498,664 / 500,000 vertices; 1,336 remaining |
| All static/human LOD gzip | 6,443,669 / 6,500,000 bytes |

These are resource bounds, not smooth gameplay or physical-phone acceptance.
Visual fixture lighting differs from real gameplay; full signed-in block visits
and saved-life continuation remain separate gates.

## Construction pipeline correction and remaining work

A changed-data run exposed legacy imports of each builder's previous generated
output. Trusted recipes now exclude their own declared outputs from immutable
inputs, while canonical seeds remain pinned and real outputs are rehashed.
Final receipts are checked again after every stage; later-stage invalidation
reconciles in at most three passes, and an unstable graph fails rather than
receiving a passed checkpoint. Regression fixtures cover this and a real cyclic
failure. This repairs preparation; it does not create construction acceptance.

At this shelter/screen checkpoint, the pilot had 32 existing built estimates,
12 review-open components and 157 planned component slots, with nine properties
lacking appearance references.
The civic ledger remains partial: 117 context-only / 41 authored-estimate buildings
out of 158, 151 roads, 21 survey plates and 23 roof-context notes. This
shelter/screen batch left ground unchanged at 66 pieces / 46 shared floors /
18 plant groups. No whole building or town accepted.

**Later batch, 27 October 2026:** the
[Finance Close junction-ground and street-name-sign work](finance-close-junction-ground.md)
adds 17 selected ground pieces / 17.358551 m² beside the shelter, including three
whole western covers; two northern covers remain held. One estimated historical
FINANCE CL sign and partial Finance Close ground/drain relief are included. The
[updated pilot](block-production-pilot.md) records 36 built estimates, 12 review-open
components, 153 planned slots and 402 work items. The unchanged-ground statement
and costs/tests above describe this earlier shelter/screen checkpoint, not the
later ground batch or complete junction acceptance.

Spatial review found that splitting the west-south render package would reduce
live residency only if its full body/ground/tree bounds and readiness were
handled correctly. It does **not** reduce the existing aggregate 500,000-vertex
gate. No naive duplicate zone/package was activated and no limit raised.

Next: the remaining screened wing/rear connector and ordinary assigned frontages,
then actual junction ground, boundary returns and drains from bound views.
Retain private-access and current-image gaps; finish Osu before another locality.
Candidate map/DEM activation, schema changes, save reset and deployment remain off.
