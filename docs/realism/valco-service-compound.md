# Valco Drive service compound — OSU-01 / ACC-287

**26 October 2026 · local construction; current condition and whole-area acceptance open.**

## Evidence and native identity

The bound [public-approach panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=lgj7gyDFTdmker7rLqxOKg&heading=110&pitch=4)
at `[-.1968091,5.5504951]` is labelled **January 2016**. No newer-date selector
was offered at this point. It shows a PWD entrance sign, pale low wings with
green trim, barred/louvred openings, shallow grey roofs, an open dark gate,
perforated pale boundary, large shade tree and asphalt court. This is historical
evidence, not verification of 2026 appearance, occupancy or admission.

The [north-up overhead](https://www.google.com/maps/@5.55029,-0.19670,21z/data=!3m1!1e3)
has **unknown capture date**. The 1728×902 source view is calibrated at pixel
985,200 → `[-.196619,5.550458]` and 760,600 → `[-.196770,5.550191]`.
Its native outline binding supports the two northern rectangles, L-shaped wing
and inner rectangle. Height, hidden faces, precise roof slope, tree species and
small boundary dimensions remain estimates. Visible roof equipment/solar details
are not sufficiently bound to construct accurately yet.

| Native record | Local treatment | Limits |
| --- | --- | --- |
| 1762890744 | Pale/green low wing, barred openings, grey mono-pitch roof | Estimated 3.1 m wall / 0.45 m rise; current condition and hidden elevations unverified |
| 878693900 | Adjoining pale/green low wing and shallow grey mono roof | Same estimated heights; native contour preserved |
| 1764985646 | Native L-shaped low wing, green fascia/openings and flat grey roof | Estimated 3.15 m wall; courtyard opening and notches retained |
| 878693886 | Flat grey roof-context treatment only | Native “Department of Co Operatives” label retained; no current tenant/facade assignment |

Reference records `valco-pwd-compound-2016` and
`pwd-sanitation-gallery-2026-unverified` separate capture/publication/review
dates and rights. Both sources were reviewed on 25 October; local final model
review was 26 October. Research imagery is not redistributed as game texture.

The official [PWD sanitation article](https://pwd.gov.gh/news-and-events/public-works-department-joins-national-sanitation-day-exercise/)
is published **11 July 2026**, reporting an event on 10 July. Its multi-location
gallery spans head office and several other institutions. The browser returned
a certificate-date error, which was not bypassed; direct image reads also failed.
Those photographs were **not visually inspected or bound to these native IDs**.
The publication/event/filename dates do not establish capture dates. This remains
a current-source lead, not evidence used to certify the constructed appearance.

## Ground, access and appropriate play

Prepared clipping retains about **357.69 m²** of estimated asphalt court in four
pieces, plus one bare tree bed. Native buildings, service lanes and existing
surfaces are excluded. One broadleaf tree has an estimated 12 m height, 6.5 m
crown radius, 0.5 m solid trunk radius and 1.8 m bare-bed radius. The crown is
permeable; the trunk has matching collision. Existing street ground rules remain.

The estimated 6.4 m entrance has two 2.95 m leaves opened 65°, two piers and two
perforated-wall pieces. The source-facing placement uses heading 110°. The
southern estimated boundary crosses the retained L-wing: offline clipping stops
it at the native contour rather than moving either record. Exact farther ends,
ornaments and present open/closed state remain unverified. The shared boundary
and tree provide seven solid envelopes; the visible gate opening stays clear.

`valco-service-frontage-photo` is an outdoor photo activity at
`[-.196750,5.550520]`, looking toward the frontage. Physical reachability through
an observed opening is **not official public admission**. No private interior,
staff routine, public-office service, new tenant or persistent private visit is
invented. A new signed-in activity → explicit stop → exit/resume visit remains
unverified; offline actual walking/return and public-entry baseline are recorded
separately.

## Bounded assets and shared geometry

`civic-valco-compound.js` shares the existing louvre material and prepared plant
builder. One original 64×64 staggered boundary DataTexture adds 16,384 source
RGBA bytes. The perforation pattern shades a closed physical wall; its small
dark openings are not walk-through geometry. No reference pixels, image-asset
file, light, shadow pass, crowd or frame callback was added.

The native roof builder now prepares single clipped mono/flat planes as well as
existing hip/gable roofs, retaining holes and caps. Near and registered medium
models use these same planes. Shared solid/package tops include the flat cap
offset. The actual LOD source manifest now explicitly pins both this renderer
and the previously omitted west-office renderer.

| Measured construction cost | Result / unchanged limit |
| --- | --- |
| West-south near | 34,575 vertices / 17 draws; 18-draw gate |
| Registered west-south medium | 12,594 vertices / 16 draws |
| West-south gzip | 119,982 bytes |
| Connected civic/Castle vertices | 498,576 / 500,000; 1,276 fewer than preceding checkpoint |
| All registered LOD gzip | 6,422,590 / 6,500,000 bytes |
| Registered packages | 52 static exteriors + 2 human bodies |

These are bounded construction figures, not gameplay FPS or physical-phone
acceptance. Dedicated optimization remains deferred under construction priority.

## Local verification and continuation

- **104 focused tests pass:** 79 precinct/navigation/physics and 25 LOD/worker.
  New cases cover mono/flat planes with holes, rendered roof/shared height
  agreement, bare-bed/trunk/crown behavior, actual open-gate walking and return,
  pier corners, native-clipped boundary and packed distant courtyard/gateway.
- The first new pier-corner test exposed a heading conversion error. Corrected
  the rendered pier rotation to match the surveyed heading and collider; rebuilt
  near/medium assets and confirmed the regression passes.
- **376 smoke checks and production build pass.** Four final built views
  (frontage, entrance, roofs and registered distant) were inspected/captured;
  fixture warning/error log was empty. Worker construction completed without
  failure. Fixture lighting/camera is separate from gameplay.
- **24 served asset hashes** match disk with `no-cache`; **671 public-report
  input file hashes** match. Public-entry baseline: 143 clear endpoints,
  130 straight / 11 curved / 2 alternative approaches, zero held or blocked.
- Civic ledger: 158 native buildings / 151 road features, **124 context-only /
  34 partially authored**. Fourteen prepared roofs and 30 authored ground pieces
  do not constitute complete buildings or town acceptance.

Local preview restored on port 3002 using existing persisted state. No commit,
deployment, active-map replacement, schema application or saved-life reset.
Continue adjacent ordinary service structures, connected compound/environment
and appropriate public life in **OSU-01**. Exact gate/roof equipment/current-image
gaps, lower court/native mismatch, unbound courtyard portico, whole-Osu
denominator and connected life/persistence remain open before another town.
