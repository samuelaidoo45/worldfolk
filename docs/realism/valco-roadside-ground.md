# Valco roadside paving and covered drain — OSU-01 / ACC-287

**26 October 2026 · historical reconstruction; current condition and whole-area acceptance open.**

## Bound observation

The [Valco approach panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=lgj7gyDFTdmker7rLqxOKg&heading=215&pitch=5)
at `[-.1968091,5.5504951]`, heading 215°, shows the road opposite the low PWD
wings: interlocking grey roadside/parking-apron paving, a low kerb and long
covered/grated drain. Capture label is **January 2016**; no newer-date selector
was offered. A neighbouring Finance Drive viewpoint returned no Street View.
No 2026 appearance, parking operator or unrestricted compound access is claimed.

The [north-up aerial](https://www.google.com/maps/@5.55029,-0.1967241,107m/data=!3m1!1e3)
has unknown capture date. The inspected 1280×720 view is calibrated at pixel
651,164 → `[-.196709,5.550552]` and 460,500 → `[-.196966,5.550103]`.
The paving trace follows the visible roadside strip; canopy-obscured margins,
surface heights, drain width and grate rhythm remain estimates. Copyright/map
years are not capture dates. The existing official July2026 PWD gallery remains
an uninspected/unbound current-source lead, not geometry evidence.

Reference `valco-roadside-drain-2016` records capture month, unknown publication
and upload dates, 26 October review, exact URLs and research-only rights. All
game meshes/materials are original; no Google/Airbus/Maxar pixels are textures.

## Construction and public connection

- Retains native road **123266665**, including its existing coordinates and
  estimated class width. The covered-drain centre follows its northbound line
  between latitudes 5.55020 and 5.55049, with an estimated 4.15 m western offset.
- **222.46 m²** of clipped paving in two pieces; **15.28 m²** of covered drain in
  three pieces. Native buildings, roads and previous authored surfaces remain
  exclusions. A 1.3 m estimated tie joins the overhead-traced paving to the
  drain’s outer edge, as shown at street level; the canopy-obscured edge is not
  treated as a surveyed measurement. The native service-lane crossing interrupts the historical drain
  estimate; no paving/lid bridges that road to force visual continuity.
- Estimated 0.48 m cover width, 0.10 m shared top, 0.25 m grate pitch and 0.035 m
  bar width. Near rendering has 125 clipped bars. A dark closed lid is recessed
  1 mm below bar tops; slots are cosmetic, not a dangerous open ditch. This is
  not a survey of underground drains or a hydraulic/flooding simulation.
- Polygon floors, stepping and server elevation validation share the prepared
  geometry. Players can cross the apron, step down across the existing lane and
  return. No bounding-box floor fills its clipped gaps.
- `valco-roadside-watch` provides an outdoor persistent viewing activity with
  explicit stop behavior. No paid parking, reserved spaces, office service,
  private interior or new photographed-person routine is invented.

## Repair discovered during construction

The preceding west-south compound surfaces existed in generated data but the
roadside renderer's zone guard omitted them. Restored the actual asphalt court,
bare bed and west-office paving/verge. Non-asphalt pieces join the existing
street atlas; asphalt uses the existing PBR material system. Their thin 0.035 m
tops now have matching shared floors. The existing west-office photo activity
keeps its identity/position and now declares that exact floor height.

Street geometry is filtered by zone, so these additions do not duplicate the
northern street package. Existing northern paint/topology preservation remains;
west-south medium rendering omits tiny grate bars and simplifies the shared
paint while retaining the tested ground/service-gap contours. The existing street atlas is shared; no new texture definition/file, light,
shadow pass, crowd or frame callback. Its original mortar contrast was reduced
after built review showed strong minification bands; dimensions/UVs and the
white multiplier used by existing paint remain unchanged.

## Resource bounds and local checks

| Construction measure | Result / unchanged limit |
| --- | --- |
| West-south near | 35,773 vertices / 18 draws; 18-draw gate |
| Registered medium | 12,890 vertices / 17 draws |
| West-south gzip | 122,742 bytes |
| Connected civic/Castle near | 499,774 / 500,000 vertices; +1,198 from preceding checkpoint |
| All registered LOD gzip | 6,425,350 / 6,500,000 bytes |

Focused checks cover actual near/medium ground ray heights, upward grate faces,
native exclusions, nonempty clipped bars, polygon floors, actual walking/return,
retained service gap, server height agreement and the shipped distant asset.
Activity selection keeps its existing 0.1 m vertical tolerance; the activity
test now distinguishes thin ground layers from genuinely separate levels.
**112 focused tests, 379 smoke checks and production build pass.** Five final
built views were inspected/captured, with no fixture warnings/errors. Twenty-four
served asset hashes and 671 public-report input file hashes match. Entry baseline
remains 143 clear endpoints (130 straight / 11 curved / 2 alternative), none
held or blocked. Source hashes and costs are recorded in production state under
`civicValcoRoadsideConstruction`. A newly signed-in full activity/exit/resume
visit, phone/FPS and whole-town acceptance were not performed. Local preview
restored on port 3002 with existing persisted state.

The civic ledger remains **158 buildings / 151 road features**, **124
context-only / 34 partially authored** buildings. Ground construction does not
increase the building-completion count or certify current conditions. Continue
adjoining ordinary buildings, compounds, environment and appropriate life in
OSU-01; current references, exact dimensions, full Osu inventory and connected
activity/persistence acceptance remain open. Performance/device acceptance is
separate. No deployment, map activation, schema replay or save reset.
