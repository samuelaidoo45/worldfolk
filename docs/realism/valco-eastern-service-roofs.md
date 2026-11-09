# Valco adjoining eastern service roofs — OSU-01 / ACC-287

**26 October 2026 · roof context estimates, not completed buildings.**

## Bound observations

The [inspected overhead](https://www.google.com/maps/@5.55036,-0.19625,20z/data=!3m1!1e3)
shows a long pale-tan roof and two smaller grey roofs immediately east of the
previous Valco wing. The 1280 × 720 north-up view was calibrated at pixel
900,500 → `[-.195901,5.550173]` and 500,250 → `[-.196438,5.550507]`.

| Native ID | Bound image extent, pixels | Implemented roof context |
| --- | --- | --- |
| 1215781788 | x567–747 / y289–364 | Pale tan, shallow mono plane; 0.35 m rise estimate |
| 1215781790 | x658–715 / y220–291 | Small grey flat roof; 0.10 m cap estimate |
| 1215781792 | x594–655 / y211–282 | Small dark-grey flat roof; 0.10 m cap estimate |

The exact plane forms, pitch/drain direction, materials, dimensions and colour
are estimates from the visible roof tones/edges. Capture, publication and upload
dates are unavailable; review was 26 October 2026. Copyright 2026 is not a capture
date. Reference `valco-east-service-roofs-overhead` retains source/credit/rights
and limits. No Google Maps / Airbus / Maxar pixels become runtime textures.

The [official PWD contact page](https://pwd.gov.gh/contact/) and
[GHANEPS organisation record](https://www.ghaneps.gov.gh/epps/prepareViewCAOrganisation.do?id=24012)
(updated 3 September 2026) support the Valco Drive address only. They do not bind
current occupancy, access or appearance to these unnamed native plates. Exact
fixtures, hidden facades and current roof condition remain open. Buildings stay
`mapped-context`; no current tenant, private room or public admission is invented.

## Geometry, shared ground and resources

All three native contours, IDs and original 4.5 m map heights remain. The roofs
use prepared native-long-edge triangles with clipped caps and upward faces,
replacing the uniform generic top. Native collision top envelopes include the
visible flat cap or mono rise; no walkable roof or new platform is exposed.
Existing public approaches, activities and saved positions remain unchanged.

The established exact Float32 attribute indexing now also covers mapped-context
shells with prepared roof evidence. It retains the expanded position/normal/UV/
colour stream bit for bit, rather than simplifying contours or dropping visible
faces. This frees bounded construction space within existing gates; it is not
broad runtime profiling or a smooth-performance certification. Prepared roof
colours reuse the current shared roof batch. No new material/draw, texture file,
light, shadow pass, crowd or frame callback.

| Measure | Result / unchanged limit |
| --- | --- |
| West-south near | 33,229 vertices / 18 draws |
| Registered medium | 12,863 vertices / 17 draws |
| West-south gzip | 121,847 bytes |
| Connected civic/Castle near | 495,784 / 500,000 vertices; −4,182 from previous checkpoint |
| All LOD gzip | 6,424,455 / 6,500,000 bytes; −1,709 |

## Verification and remaining work

**117 focused tests, 382 smoke checks and production build pass.** Three built
near/distant/roof-edge views were inspected and captured with no fixture
warnings/errors. Twenty-four served assets and 671 public-report input file
hashes match. Entry baseline remains 143 clear endpoints (130 straight / 11
curved / 2 alternative), none held or blocked. Local preview uses port 3002.
Evidence is recorded in `civicValcoEasternRoofsConstruction` in production state.
Checks cover native
geometry/height retention, actual near/medium and packed roof heights/colours,
shared obstacle envelopes, no invented roof access and exact attribute indexing
across the affected context packages. Native-map dependants are regenerated from
their builders; released map geography is unchanged.

The civic ledger remains **158 buildings / 151 roads**, **124 context-only /
34 partially authored** buildings. Prepared roofs increase from 14 to 17; the
roof-context review notes increase from 13 to 16. These are component counts,
not completed-building or whole-Osu acceptance. Adjacent ordinary properties,
connected ground/environment/life, current images and full Osu denominator remain
open. A newly signed-in complete activity/stop/exit/resume visit, multiplayer,
phone/FPS acceptance are separate. Local preview preserves existing state; no
commit, deployment, map activation, schema replay or save reset.
