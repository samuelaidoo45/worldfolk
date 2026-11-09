# Town-by-town world construction

**Maintainer priority, reaffirmed 25 October 2026: build the world first.**

Complete one area's buildings, infrastructure, environment and everyday life
before starting construction in another area. Dedicated profiling, broad engine
tuning and physical-device optimization follow world construction. Existing
performance findings remain recorded; they do not choose the next building task.
Keep shared resources, bounded scenes and existing budgets as normal engineering.
Fix crashes, unusable controls, broken loading, corrupted saves and blocked public
routes when they prevent construction or basic play verification.

The executable continuation is `npm run city:production -- next`. Its active
area and ordered batches live in [production state](city-production-state.json).
Selecting a batch never signs off a town or activates new map geography.

## Active area: Osu

Resume the established Osu direction and finish its unfinished civic/coastal
precinct before extending the rest of the area. Preserve existing airport/mall
work; do not start another district in parallel.

| Batch | Construction scope | State |
| --- | --- | --- |
| OSU-01 | Independence Square, stadium/civic edges and connected Castle coast: missing neighbouring structures, public approaches, road edges, drains, ground, planting, furniture and appropriate outdoor life | Active |
| OSU-02 | Reconciled Kinkawe/Alata blocks: ordinary homes and compounds, shops, market/coastal activity, worship, schools and services | Queued |
| OSU-03 | Oxford Street and adjoining commercial blocks: every assigned frontage and side street, food, offices, health, transport and evening life | Queued |
| OSU-04 | Reconciled Doku and remaining residential/institutional blocks, unnamed properties and connecting environment | Queued |
| OSU-05 | Check the complete area ledger, omissions, connected visits, activity/exit/persistence and construction evidence | Queued |

These are production batches, not verified administrative polygons. The existing
Osu map point is `AREA-0fdc669012ca`. Its whole-town boundary and complete address
denominator are still unresolved. Existing civic packages retain their documented
native ownership and may span adjoining planning areas. Do not silently label
the whole Ministries/civic edge as Osu or count it twice.

The [assembly's Osu zonal list](https://kokma.gov.gh/pages/about-us/assembly_members.html)
provides Alata, Kinkawe and Doku survey leads, alongside Ringway Estate. It does
not supply survey polygons or establish that every zonal component is a separate
town. The [2023 Alata planning workshop](https://www.kokma.gov.gh/news/2023/desemination_workshop_with_the_osu_alata_community.html)
provides historical local-plan context. The [June 2025 drainage report](https://www.kokma.gov.gh/news/2025/kokma_luspa.html)
identifies Osu Regal as a flood-review lead; exact channels and present condition
still need mapped and visual confirmation. Reviewed 24 October 2026; publication
dates do not establish image capture dates.

## Native candidate ledger

The [area inventory](areas/osu-inventory.md) reconciles both pinned map versions
and keeps named/unnamed properties, connecting infrastructure, vegetation and
surface/water records visible. Its municipal context contains adjoining
localities and may omit traditional/historical Osu extents; it is not a town
boundary or address denominator. The [four-cell civic review packet](areas/osu-civic-candidate-batch.json)
keeps existing Finance holds and identifies the next larger connected survey
batch without assigning another area. Continue OSU-01 before opening OSU-02.

## Work through each block completely

1. **Survey and account.** Reconcile its boundary, native IDs, addresses, unnamed
   parcels, streets, public/private access and overlap with existing packages.
   Use the pinned map and reference register. A named-landmark list alone is
   not a complete block inventory.
2. **Build structures.** All assigned houses, compounds, shops, offices, churches,
   mosques, schools, clinics, hotels, public facilities and service structures.
   Match roofs, facade proportions, materials, gates, fences and courtyards to
   evidence. Missing private views remain explicit estimates.
3. **Connect infrastructure.** Roads and junctions, bridges, actual pavement
   extents, paths, kerbs, drains, crossings, bus/taxi/loading areas, utilities,
   lighting, signs and parking. Preserve native lanes and clear public routes.
4. **Finish land and environment.** Actual paving, bare earth and grass extents;
   trees, bushes, hedges, gardens, waterways and coast. Terrain must share the
   renderer/road/actor/collision/server ground definition. A prepared DEM cannot
   be enabled as a visual-only shortcut.
5. **Add everyday life.** Appropriate homes/public interiors, people and vehicle
   routines, work, buying/selling, transport, learning, worship, recreation,
   seating/rest and local ambience. Persistent activities stop only when the
   player chooses. Designed game interiors are labelled as such; do not invent
   surveyed private rooms, unrestricted access or a current occupant.
6. **Verify the connected visit.** Arrive, approach, walk/drive, interact, perform
   an activity, explicitly stop, leave and resume the saved life. Check actual
   obstacle/collision alignment and loading. Keep resource bounds; defer broad
   optimization sessions and phone performance certification.

Finish evidenced work in the current block while resolving its remaining
references. Do not skip to a different town because one facade is unverified.

## Current reference requirement

Use current photographs, Street View/panoramas, aerial/maps and video together.
Record exact URLs, capture date, publication/review dates, visible viewpoints,
matched components, rights and remaining gaps under the
[source policy](city-source-policy.json). Seek captures within the last year.
When newer imagery is unavailable, older/undated material may guide explicitly
estimated work; it cannot close current-condition verification. A fresh map
timestamp does not date a facade, tree, tenant or road surface. Research imagery
is not automatically licensed for in-game textures.

## Finish an area, then advance

Maintain separate **construction completion** and **performance acceptance**.
Construction review requires the reconciled area/block denominator, every
assigned record accounted for, current-reference/environment comparison,
connected infrastructure and life systems, basic playability and explicit
remaining gaps. Batch files or native building shells do not prove completion.

Only after that review may the next adjacent, reconciled locality become active.
The [630-record planning register](accra-town-progress.csv) retains all existing
localities and candidates, including aliases, parents and overlapping scopes;
it is not 630 distinct towns. Resolve these before assigning sequential areas.
Keep the full Greater Accra/29-district coverage reconciliation. Do not replace
unknown completion percentages with guesses.

Whole-world performance, device and multiplayer acceptance remains pending after
construction and is never implied by a construction sign-off. No town or full
city is newly declared complete by this priority change.
