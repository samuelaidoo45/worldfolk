# Starlets civic roadside block — OSU-01 / ACC-287

**24 October 2026 · constructed locally; current-condition and whole-area acceptance open.**

This is the next connected block within the active civic precinct. It replaces
three provisional native exteriors and adds their road-mouth ground/furniture.
It does not complete Osu, resolve a legal town boundary or open government rooms.

## References and identity

The [road-mouth panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=jmnbEY586LEWJo6tScSnFQ&heading=30&pitch=8)
was viewed and panned on 24 October. The UI says **August 2024**. The initial
adjoining panorama `-p0xY5Hm_FG0AFF4smtNnw` offered August 2024 and March 2016
in its dates selector. These are the newest street captures offered there, not
current-year verification. Copyright 2026 does not date the image.

The west courtyard entrance visibly carries Lottery Authority signage, while
the native plate is labelled Agriculture. The low roadside annex is labelled
LUSPA in the extract, but that plate-to-tenant relationship was not visually
established. The [official LUSPA office photograph](https://luspa.gov.gh/head-office/)
shows a different screened frontage; its exact native plate and capture date
remain unbound. It is not silently assigned to the narrow annex. Source names
remain intact; dated observations and identity conflicts have separate fields.
The east frontage has an Employment sign in the panorama. None of these checks
certifies a present occupant.

The [Tourism Ministry's July 2026 Finance Annex handover notice](https://www.motcca.gov.gh/government-strengthens-tourism-culture-and-creative-arts-sector-with-handover-of-former-ministry-of-finance-facility/)
was also recorded as an identity lead. Its exact native plate has not been
bound; a reported relocation/renovation is not evidence to repaint a specific
unidentified building. Gallery pixels were not verified (direct page failed).

See `starlets-civic-roadside-2024`, `luspa-ministries-office-undated` and
`finance-annex-tourism-handover-2026` in the [reference register](reference-images.json).
All source pixels remain research only. The two small window/screen maps are
original procedural materials, not extracted photographs.

## Built block

| Native record | Construction | Limits |
| --- | --- | --- |
| 413669984 | Three-tier pale U-shaped courtyard volume, shallow roof, dark louvred window bands and rounded screened stair turret at the public-road end | Native rings retained. Height, screen pattern, turret position/radius and concealed elevations estimated; source-label conflict unresolved. |
| 413669902 | Separate low pitched-roof annex with continuous pale breeze-screen frontage | Native rings retained. Label unconfirmed; no LUSPA sign or private admission added. |
| 413670080 | Three-tier employment wing, pale slab bands, dark glazing, blue upper ribbon and screened end | Native rings retained. Dated sign only; unseen elevations and height estimated. |

The estimated source heights remain recorded separately from model annotations.
The turret projection has an additional matching closed collider; it does not
alter the native footprint or become an invented walk-in stair/interior.

Four clipped paving/grass/bare-earth polygons follow the visible road margins.
Native roads and building polygons/holes are exclusions. Tiny disconnected
slivers below 2 square metres are discarded. Two low flush drain-inlet details
and one grounded shade tree follow the street view, with estimated positions.
The tree has a matching cached trunk collider and a simpler distant crown.
No new lights, NPC crowd or per-frame survey work is added.

A public-road photo activity connects to the existing precinct life controls.
The actual pedestrian solver checks the west pavement to the stop and back;
it does not imply access to the courtyard or ministries.

## Complete accounting, not completion

The reproducible [component ledger](osu-civic-component-ledger.json) accounts for
all **158 building records and 151 intersecting road features** in the existing
immediate civic ring. Its scope is the original civic bounds, not the complete
OSU-01 batch or legal Osu boundary. Whole road features can continue outside it.
There are now **135 ordinary context-only plates**, down from 138; the other
23 records are partial authored estimates including the ten retained core
structures. No current appearance, compound, connected visit or daily-life
acceptance is inferred automatically. Completion percentages remain unknown.

Each building retains native ID/name, exact geometry hash, owner, model family,
source/model height, identity observations and unresolved work. Nearest-road
centroid distance is a survey-ordering aid, not a validated entrance. Unknown
properties remain in the ledger; named landmarks do not replace their scope.

## Verification and resource bounds

The complete western-northern package is **11,066 near vertices /14 model draws**.
Its registered distant exterior preserves the three volumes, stair silhouette,
roofs and grounded shade tree. The connected civic/Castle cohort remains below
the unchanged 500,000-vertex gate; the complete compressed LOD catalogue remains
below 6.5 MB. Exact generated counts and final commands are recorded in production
state. Bounds are not proof of smooth browser or phone performance.

Focused tests check native ownership/contours, independent source heights,
label conflicts, clipping, cached tree/turret collisions, a connected real
pedestrian-solver route, generated hashes, ledger coverage and distant tree
identity. The [visual fixture](../../public/game/benchmarks/civic-roadside-visual.html)
loads the actual worker package and registered distant asset. Fixture lights,
cameras and limited road context differ from gameplay. Five views are retained
privately under ignored `review-artifacts/civic-roadside-*`. Dedicated FPS,
phone and multiplayer acceptance remains deferred; a signed-in integrated
visit has not been certified by this fixture.

Reproduce source-derived outputs in order:

```sh
python3 scripts/realism/build-independence-neighbourhood.py
node scripts/realism/build-civic-roadside.mjs
node scripts/realism/build-osu-civic-ledger.mjs
node scripts/realism/build-finance-frontages.mjs
node scripts/realism/build-independence-public-spaces.mjs
node scripts/realism/build-coastal-precinct.mjs
npm run assets:lods
node --test tests/civic-roadside.test.mjs tests/independence-neighbourhood.test.mjs tests/render-lod-assets.test.mjs
```

## Next construction

Remain in OSU-01. Reconcile and build the remaining Old Race Course / Ministries
roadside plates and service structures, beginning with the adjoining northern
bar `413670094`, then the connected Interior/polyclinic edges. Find current
views and resolve label/occupancy conflicts before assigning identities. Finish
compound boundaries, paths, drains, actual ground and appropriate life systems
for each block before leaving the area. No whole-town sign-off or deployment.


## Northern / south-frontage continuation — 24 October 2026

The [next construction pass](osu-civic-north.md) adds the photographed south
frontage/compound, five overhead roof treatments and one small parking shade.
Context-only plate count is now133; five retain specific overhead roof notes
without facade acceptance. Source labels and imagery dates remain separate.
Next stays on the connected Interior/eastern service edges within OSU-01.
