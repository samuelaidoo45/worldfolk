# Southwestern Valco shade tree and entrance fragments — OSU-01 / ACC-287

**26 October 2026. Historical estimated construction; no present-day or whole-block acceptance.**

## Dated evidence and unresolved access

The same public Google Street View capture set displays **January 2016**:

- [Northern origin, heading 168°](https://www.google.com/maps/@?api=1&map_action=pano&pano=O7IWgeCu68l23OD11KDCWA&heading=168&pitch=0), `[-0.1971849, 5.5498517]`.
- [Southern origin, heading 95°](https://www.google.com/maps/@?api=1&map_action=pano&pano=JZqrmQ0i9SCbhLWTj7fyYg&heading=95&pitch=0), `[-0.1972419, 5.5497568]`.

The views show a thick leaning tree just inside a narrow pedestrian gate, a wider
red barred vehicle gate, pale jambs and a small exposed root patch. Approximate
root-centred bearings place the root at `[-0.1971631693, 5.5497499442]`. Bearings,
panorama GPS/heading, car-occluded jamb feet, species, trunk/crown dimensions and
hidden ground remain uncertain. Five branch segments, the 15.5 m height context,
three crown envelopes and the small 1.1 × 1.15 m root-patch radii are estimates.
These measurements are not a current tree census or survey.

Publication/upload dates unknown; reviewed 26 October 2026. Credit: Google Street
View / Google Maps, research only. Reference `valco-southwest-gate-tree-2016`
retains exact URLs and separate dates. No source imagery is redistributed as a
runtime texture. Current address records do not establish present tree/gate form.

Three estimated jambs and two leaf spans were reconciled with native roads,
buildings and retained solids. **Only two clear jambs are rendered.** The northern
jamb and pedestrian leaf conflict with the estimated tree footprint; the complete
closed vehicle leaf intersects native service road **1383913405**. Those whole
parts are held, not clipped into small fragments or used to move/close the lane.
No current open/closed state, private admission or official service is certified.
The earlier held northern lattice-wall bay and obscured native1764985648 remain.

## Shared construction

The original leaning trunk and forks have matching convex wood envelopes sliced
into 28 short height bands. A single full-height projection would falsely block
people or gates beneath the high lean. Leaves stay permeable. One native-clipped
root-soil piece has a shared 0.035 m floor; visible wood starts at that datum.

The initial opaque crown and sparse oversized leaflet review were rejected.
The final near model uses **180 static crossing twig-cluster cards**, with small
original procedural leaflets cut from a previously unused 64 × 64 region of the
existing 512 × 128 street atlas. Existing sign, paving, lattice and white-paint
slots remain intact. The already DoubleSide street material uses alpha-test0.45;
one triangle winding preserves normals. This adds a cutout shader feature and
bounded fragment overdraw, not a new material draw, texture allocation or frame
callback. It is not performance acceptance. Wood shares the existing wood draw.

Texture-free distant assets retain the leaning branches and three simple crown
lobes. Near cutout cards are absent from that path, so removing UVs does not turn
them into opaque rectangles. The streaming height bound now includes the crown.

## Verification and limits

| Measure | Result / unchanged gate |
| --- | --- |
| West-south near | 36,674 vertices /18 draws |
| Registered medium | 14,484 vertices /17 draws |
| West-south gzip | 134,646 bytes |
| Connected civic/Castle near | 499,229 /500,000 vertices; +1,058 |
| All static/human LOD gzip | 6,437,254 /6,500,000 bytes; +3,930 |

129 focused tests, 390 smoke checks and production build pass. Tests exercise
actual root/height-band collision, standing clearance under high forks, retained
service-lane walking, every near/medium wood fork, canopy streaming bounds,
cutout/old-white atlas slots, packed wood/jamb survival and existing public
approaches. Root floor/server elevation were also checked directly. Four final
built near/distant/root/placement views were inspected and captured with no
fixture warnings/errors. All24served asset hashes and671report input hashes
match. Existing143public-entry baseline remains clear (130straight/11curved/
2alternative); this is not a new signed-in full activity/stop/exit/resume visit.

Ledger remains158buildings/151roads,124context-only/34partial; ground40/shared
floors20/plant groups17. Those counts do not complete a building, OSU-01 or Osu.
No new activity, interior, admission, map/terrain activation, schema replay, save
reset, deployment, physical-phone/FPS or multiplayer acceptance. Preview3002
preserves existing saved state. Only771connected vertices remain in the existing
gate: keep further construction bounded, without raising it or starting broad
optimization work.

Next: adjoining southern Valco native wing1215731858 and its connecting ground,
roof/facade and appropriate public approach. Keep the gate/root placement
conflicts, current-photo/private-view and whole-Osu boundary/denominator gaps
explicit; finish the active Osu area before selecting another locality.
