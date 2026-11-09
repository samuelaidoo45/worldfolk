# Civic north roofs and Starlets south frontage — OSU-01 / ACC-287

**24 October 2026 · local construction, not whole-block/current-condition acceptance.**

This continues the same civic precinct. Seven native records receive additional
construction: one photographed south facade/compound, five overhead roof
interpretations and one small parking shade. It does not certify seven complete
buildings, change their source identities, or move work to another town.

## What the references establish

The [south-facing Starlets panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=5NBWGjwcy6Pe2eLVhJ0DyQ&heading=185&pitch=8)
displays **August 2024**. Its two-tier building has pale walls, red piers and
“Hedge Pensions Trust” lettering, dark louvres, a shallow red roof, a low plinth
with metal pickets, a closed west gate and paved public margin. Native
`878693884` is labelled Civil Service Polyclinic. The sign does not establish
exclusive tenancy or prove that a clinic no longer exists. The native label
stays separate from the dated observation; no medical or pension service
interior is invented from this view.

The [northern overhead view](https://www.google.com/maps/@5.55208,-0.19645,19z/data=!3m1!1e3)
was inspected and zoomed against a separate native-ID survey. It supports roof
silhouettes/relative colour, parking context and the small road-end shelter.
The imagery capture date is **unknown**; the displayed 2026 copyright is not a
capture date. A direct Street View request inside the northern lane returned
“No Street View imagery available here.” Hidden facades remain open work.

The pinned 22 October map candidate retains the selected IDs but describes
several 4.5 m heights as **estimated defaults**. They are not surveyed building
heights. It records two levels for the south plate. This comparison did not
activate candidate geography or replace active source contours.

References: `starlets-south-office-2024` and
`ministries-north-roofs-overhead` in the [register](reference-images.json).
All imagery remains research only. Text, windows, screen patterns and roof
materials are authored; no provider photograph/map pixels become textures.

## Construction and remaining uncertainty

| Native plate | Added treatment | Still open |
| --- | --- | --- |
| 878693884 | Two window tiers, red facade piers and text, shallow red roof, restrained AC units, pale plinth/metal fence, closed gate, public path/inner apron and outdoor photo stop | Current/co-occupancy, rear, precise dimensions and public admission; source label preserved |
| 413669908 | Red shallow gable along its long native edge, with closed end walls | Default height and all facade details; not tenant-verified |
| 413670028 | Red shallow long-edge gable and end walls | Height, material and facade evidence |
| 413670036 | Pale/beige hipped service roof | Height and hidden facades |
| 413670094 | Weathered grey long-edge gable and end walls | Exact material/rise, source-name conflict and current facade |
| 1759472894 | Red hipped connecting wing roof | Individual tenant, height and hidden elevations |
| 1759472888 | Estimated thin open parking shade with native roof contour and matching support posts | Ground-view confirmation, exact roof/support layout, height and admission |

Records `1759472890` and `1759472892` are ambiguous among parking/vegetation in
the overhead view. Their existing source structures remain recorded. They are
not declared demolished or silently deleted. Roof colour/form observations do
not close current-condition verification.

Only annotated new gables use their native long-edge frame and closed end caps;
existing unannotated roof conventions remain unchanged. The source polygon and
holes remain authoritative. The parking shade keeps its source ID and roof
contour; the hidden full-height collision box is replaced by roof-height-aware
collision plus the same small support columns that are rendered. It is not a
walkable rooftop. Public-road driving remains unchanged; no clearance/admission
claim is made for large vehicles in the parking compound.

A public photo stop remains outside the closed fence. Source data drives
boundary pillars, metal/pale wall geometry and collider dimensions. No new
crowds, lights, frame callbacks or external texture requests are added.

## Survey tooling and accounting

The [native survey fixture](../../public/game/benchmarks/civic-native-survey.html)
is a north-up 2D view of original civic footprints and roads. Selecting a plate
shows its source ID/name, model family, height annotations and evidence flags.
It carries no satellite pixels and does not claim current appearance. This
helps bind references to the right plate before assigning a building identity.

The [immediate-ring ledger](osu-civic-component-ledger.json) still accounts for
158 buildings and 151 intersecting road features. **133** plates remain native
context-only; **25** records are partial authored estimates (including the ten
retained ceremonial core records). Five of the context plates now have specific
overhead roof notes, with facades still unverified. These counts are not a town
completion percentage or the full OSU-01 denominator.

## Verification

Focused checks use the actual walker under the shade, test its visible posts
and elevated roof collision, the closed frontage gate and public photo point.
Horizontal rays at attic height check that rotated gable ends close on the
native end plane. Existing contours/owners, clipped ground, old walks, source
hashes and shared model budgets remain checked. The per-package 18-draw,
connected 500,000-vertex and total 6.5 MB compressed gates are retained; the
expanded block is not held to the earlier three-plate snapshot's 14 draws.
Final checks:346smoke/62focused pass and production build succeeds. Four built
model views plus native-ID selection were inspected without new console errors.
Near11,765vertices/17draws offline; browser text adds4vertices/1draw. Distant
4,885vertices/17draws,43,348gzipbytes. Connected cohort499,107vertices; total
LODs6,202,348compressed bytes. Twelve served files and661report inputs match
their hashes. Full commands/evidence are in production state and the implementation
log. No FPS or physical-phone claim.

Use the same producer order in the [preceding block brief](osu-civic-roadside.md).
`build-independence-neighbourhood.py` reads both facade and roof-only annotations;
`build-civic-roadside.mjs` prepares ground, boundary and parking supports;
`build-osu-civic-ledger.mjs` retains evidence distinctions. Rebuild LODs after
those producers. Fixtures have different cameras/lighting from actual gameplay;
full signed-in activity/persistence and current-condition acceptance remain open.

## Next in the same area

Survey and construct the Interior public frontage and adjoining eastern service
plates, including `1759472886` and `413669986`, while resolving the two ambiguous
northern parking records and missing compound/environment evidence. Complete
OSU-01 and the remaining Osu batches before opening another area.
