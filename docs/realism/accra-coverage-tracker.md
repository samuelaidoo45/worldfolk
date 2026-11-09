# Accra coverage and update tracker

**24 October priority:** complete one area at a time, beginning with Osu's
unfinished civic/coastal precinct, then its remaining ordinary blocks. Build
structures, infrastructure, environment and life before dedicated performance
optimization. Follow [town-by-town construction](town-by-town-construction.md)
and the active [production state](city-production-state.json). Earlier
performance-first sequencing is historical; existing area/reference gaps remain.


**Latest verified release, 23 October 2026:** the prepared world-entry/performance release is deployed at [Worldfolk](https://worldfolk.world/game/), runtime commit `ea08a78`, Worker version `69f8daff-c58f-44f2-a48b-18ad563eedb9`. See the [release context](../project-context.md). Smooth gameplay and device acceptance remain unverified; the local city batches below are not part of that release.

Updated **23 October 2026**. This is the working index for rebuilding the whole everyday city, one address or street block at a time.

**23 October local continuation:** [Osu Castle's first exterior pass](osu-castle.md)
and [Castle Drive eastern frontage](castle-drive-east.md) are now implemented
locally. Eight eastern plates extend ACC-292 to seventeen plates overall,
including open parking roofs, divided islands and a collision-tested 602 m
player walk from the memorial approach to the castle. Both batches remain
Partial with current-facade and live-visit/device gaps. [Geese Park ACC-293](geese-park.md)
now has a Partial roadside pass plus a closed grey entrance, original plaque,
guard booth and connected apron. The maintainer delegated provisional placement
from the approach/native road; it remains an estimate. Outdoor activities and
explicit worker/LOD budgets are covered. Current separate facilities/access and
exact entrance coordinates remain unverified; the interior stays closed.

**23 October northern connection:** [AICC ACC-019](aicc.md) now has a Partial
native-plate exterior, twin stepped glass lanterns, stepped windows, open canopy,
shared walkable steps and clipped planted islands. Outdoor guide/photo arrival
and approach are tested. March renovation closure and October temporary congress
reopening are both recorded; general admission/interiors are deferred. Five draws,
worker construction and the unchanged 6.5 MB distant-asset gate are covered.
[State House / Parliament / Job 600 ACC-018](state-house.md) now adds a Partial
four-native-plate exterior, Castle Road viewpoints and two-flight shared stairs.
The gate pavilion has a closed security grille; office/chamber interiors are
closed. Current facade/access and live/device acceptance remain open. Next:
separate Banquet Hall / Grand Arena and remaining Castle Road frontage survey.
Local only.

## Town, neighbourhood and whole-region progress register

**23 October 2026:** [Readable alphabetical list](accra-town-progress.txt) ·
[sortable detailed CSV](accra-town-progress.csv) ·
[29 administrative checkpoints](accra-administrative-coverage.csv) ·
[summary / known gaps](accra-town-progress-summary.json).

The register retains **all 443 existing map-area IDs**, with **187 supplementary
community, historical-gazetteer, city-parent and production-scope records**:
**630 records / 616 distinct name strings**. This is not 630 distinct towns.
Duplicate names, aliases and overlapping scopes are retained for geographic
reconciliation; source dates and exact URLs are attached. All current 69 active
work items have explicit scoped area links, not guessed nearest-point boundaries.

The Greater Accra planning envelope uses the Local Government Service's
[29-area directory](https://lgs.gov.gh/greater-accra/) as an administrative
coverage checklist. It includes Tema, Ashaiman, Ga settlements, Ningo-Prampram,
Shai-Osudoku and Ada; it is broader than Accra Metropolitan Assembly. Legal
boundary polygons and current complete community lists still need reconciliation.
The initial extract includes likely Eastern Region fringe labels and ends well
before much of the eastern region. Preserve these records as boundary checks,
not as certified Greater Accra settlements. Neither the 443 labels nor this
expanded register is a verified exhaustive locality census.

**Whole-town completion percentages are not yet measurable.** No town has a
complete surveyed boundary plus a denominator of all required blocks, addresses,
roads and simulation work. Every area-wide record is still Not surveyed. The
export leaves `whole_area_completion_percent` blank and explains why. Its separate
`verified_area_signoff_percent` is **0% (0/10 applicable area checklist gates
Verified)** for every current record. This is acceptance sign-off, not an estimate
of how much has been built; shared models and scoped local work do exist.
Do not present those zeroes as actual town construction percentages.

The scoped inventory has **69 / 293 entries In progress (23.5% started)**, and
none Complete. Entries differ in scope, overlap and include parent families;
this is not a city completion percentage. Active scoped work is recorded for
Osu/square/coast, Airport Residential, Airport City, Airport West, the mall/Spanner/
Shiashie edge, Shangri-La, Senchi and bypass/Polo approaches. Dzorwulu's link is
an aggregate parent only, not proof of detailed neighbourhood implementation.
Local and deployed acceptance must still be checked in each linked brief.

Supplementary community names are evidenced in historical official plans or
current assembly pages, including [Ada East's plan](https://www.ndpc.gov.gh/media/GR_Ada_East_MTDP_2018-2021.pdf),
[Ada West's census report](https://www2.statsghana.gov.gh/docfiles/2010_District_Report/Greater%20Accra/ADA%20WEST.pdf),
[Ningo-Prampram's report](https://www2.statsghana.gov.gh/docfiles/2010_District_Report/Greater%20Accra/Ningo%20Prampram.pdf),
[Shai-Osudoku project locations](https://soda.gov.gh/index.php/projects?page=1),
[Ga South's area list](https://www.gsma.gov.gh/faq.html), and
[Kpone-Katamanso's community visit](https://kkma.gov.gh/mce-embarks-on-community-engagement/).
Additional [Ghana Place Names](https://sites.google.com/view/ghanaplacenames-greater-accra/home)
entries are research candidates only: the gazetteer itself warns of incomplete
and historical district assignments. Historical community tables establish names,
not 2026 building condition or a complete present-day settlement list.

Next completeness work: obtain current community registers for **each of the 29
administrative areas**, resolve aliases/same-name points and cross-region fringe,
then divide each boundary into non-overlapping blocks and road segments. Inventory
unnamed properties, services, infrastructure, open land, drainage, coast and water
as well as named landmarks. Once units and acceptance criteria are fixed, report
accepted units / all scoped units for each category; expose category counts and
weighting instead of averaging unequal parents, buildings and districts.

Regenerate after changing maintained inventories or explicit source/link inputs:

```sh
python3 scripts/realism/build-town-progress.py
```

Inputs: `neighbourhood-coverage.csv`, `coverage-work-items.csv`,
`accra-town-supplements.csv`, `accra-town-work-links.csv` and
`accra-administrative-coverage.csv`. This generator does not modify the game's map
or mark any area complete.

## Current priority: Independence Square and its surrounding streets

**Latest user direction, 20 October 2026:** finish the buildings and public spaces around Independence Square first, then expand through the rest of Osu. The [precinct plan and implementation](independence-neighbourhood.md) accounts for **158 native building plates** in the immediate ring: ten retained core records and 148 new/revised exteriors. Four major building frontages and Nationalism Park have distinct reference-informed treatments; most other office/context facades remain estimates, not accepted realism. Seven visits, park sitting/paths/lights and the stadium entry correction are local Partial. ACC-163 / 022 / 287–291 are In progress. Eastern Castle Drive/Asomdwe, northern and coastal extension sections and current-reference gaps remain queued in that plan. Complete these precinct sections before further Oxford Street work.

**21 October public-space pass:** [Nationalism Park / stadium perimeter](independence-public-spaces.md) adds the documented egg sculpture, light garden, playground, service-block frontage, native-boundary fences/openings, four mapped courts and connected public approaches. Placements remain estimates. Restaurant/snack-bar frontage has no reliable photo/pin and remains unverified; no generic replacement is accepted.

## Next district: Osu / Oxford Street

On **20 October 2026** the user initially moved the implementation focus to **Osu**. The first connected roadside batch is implemented locally: **Frankie’s, Oxford Street Mall and Papaye Osu**, with bounded forecourts/drains, safe arrivals, visitors and outdoor activities. [Implementation and reference evidence](osu-oxford.md). ACC-056 / 121 / 126 / 194 and ZONE-005 are now In progress; this is a Partial exterior pass, not completion of Osu or the Papaye branch family. The inspected Street View captures are August 2024, with current-photo and interior gaps open. Further expansion now follows the Independence Square sequence above. Prior Airport/Mall work is retained.

## Previous route priority: Accra Mall to Airport View

On 20 October the user prioritised the entire connected corridor, including Polo Club, Association International School, towers and ordinary road-facing properties. [Six-section plan and faster batch workflow](mall-airport-corridor-plan.md) · [705 mapped object records](mall-airport-corridor-objects.csv) · [78 place labels](mall-airport-corridor-places.csv). There are 343 building records, not 343 verified properties or completed models. The first [Polo / Elizabeth / Senchi batch](polo-elizabeth-senchi.md) is local Partial: five building exteriors and the Polo field. ACC-168 / 280 / 281 / 282 are In progress; ACC-277 remains Research; ACC-278/279 are now In progress / Partial. The inventory links 200 authored building records; 143 remain native only, without asserting accepted accuracy. This overrides older isolated next-location suggestions while retaining their unresolved accuracy gaps. Current-photo, dimension and C03 Court/Views/clubhouse gaps remain open. The user-requested [bypass / north Polo pass (ACC-283)](mahama-bypass.md) now adds two rail crossings/connection and eight northern native structures locally. Four supplemental rail ways are tracked separately. [ACC-284](mahama-neighbourhood.md) adds 38 neighbouring native exteriors and eight separate viewing estimates; its 52-record bounded selection is fully accounted for, with measured/current appearance still Partial. Current photos, hidden elevations and district acceptance remain open. The Mirage / KASS exterior pass is now ACC-286; the next batch is Association / Opeibea; no new deployment.

## Previous focus: Airport Residential, Accra Mall, Shangri-La and Opeibea

User direction on **18 October 2026** makes these four areas the active production focus. This replaces the previous broader airport-area sequence and takes precedence over numeric inventory IDs. See the [active district plan](airport-mall-focus.md) for the batch order and acceptance requirements. **Latest sequencing: roadside exteriors and connecting streets first across these four areas; further interior expansion second.** The first building-frontage batch is now implemented locally as [ACC-272](airport-residential-frontages.md): four additional native structures and a refined corner residence. The next [north-side frontage batch (ACC-273)](kofi-annan-north-frontages.md) adds the arched, screened and larger cream buildings locally. The [south-side offices and homes (ACC-274)](kofi-annan-south-frontages.md) are now a further local Partial batch. The [Shangri-La junction (ACC-275)](shangri-la-frontages.md) is now a local Partial exterior batch. The [African Regent / Liberation extension (ACC-276)](regent-roadside.md) now adds a further local Partial roadside pass. Concealed buildings and deeper neighbourhoods remain queued.

1. **Airport Residential block pass started (ACC-206 / ACC-271, deployed Partial).** Kofi Annan / Mary Dei now has a photo-informed Regus office visit, one walled residence, open carport and bounded street/verge/drain details. See [block evidence](airport-residential-blocks.md). The [road-facing house/annex pass](airport-residential-frontages.md) is local Partial (ACC-272); continue adjacent verified Airport Residential addresses. The district remains incomplete. Regus owner photographs are dated March 2026; available street context is July 2024.
2. **Shangri-La area started (ACC-275, local Partial).** Christman House, the turquoise bank frontage/security lodge and opposite corrugated/masonry boundary connect the Kofi Annan junction. September 2024 imagery informs these exteriors; current photos and the private rear-loop geometry conflict remain open. ACC-276 now adds the adjoining African Regent / Liberation frontage, low structures and public pavement. Current imagery, unverified western parcel identities and northern access alignment remain open; next survey Opeibea roadside blocks within the existing four-area focus.
3. **Opeibea area.** Survey and implement the surrounding buildings, workplaces, shops, transport stops and connecting streets as one coherent playable area. Confirm the spelling/aliases and mapped records during the reference survey.
4. **Accra Mall district completion.** Refine the mall, Villaggio, Signature, Gallery, Spanner bridge, roundabout, bus stops, terminal, outside frontage, Ghud Park, City Galleria and interchange. Close documented roadside, traffic and walking-route gaps; address interior expansion in the following phase.

Each roadside batch includes actual ground surfaces, drains, kerbs, planting, people/vehicles, clear public approaches and outdoor activities. New indoor room/activity work follows the exterior pass. Keep unverified neighbours on native map geometry. Partial passes remain Partial until their acceptance gaps are resolved.

Existing Airport City, terminal and East Airport work is retained. The new Osu direction above supersedes this former four-area sequencing; unresolved acceptance gaps remain in the earlier inventories. Essential fixes to existing gameplay remain in scope.

## Start here

- **[Current image references](current-reference-images.md):** dated recent photographs, maintained galleries, source credits and explicit photo gaps; [all inventory reference states](reference-coverage.csv).

- **[Work queue](coverage-work-items.csv):** 293 named-place, address-family and street/district packages. This is the current source of progress for these work items.
- **[Neighbourhood coverage](neighbourhood-coverage.csv):** all 443 suburb, neighbourhood, village, town, quarter, locality and hamlet records in the current extract. These are map label points, not surveyed district boundaries.
- **[Area chapters](coverage-chapters.csv):** 41 proposed production groupings to organize block-by-block work.
- **[Shared world checklist](shared-world-coverage.csv):** 72 components covering homes, shops, surfaces, water, people, vehicles and technical behaviour.
- **[Mapped places](mapped-places.csv):** all 12,038 current place-search records, including ordinary businesses and public services.
- **[Mapped streets](mapped-streets.csv):** all 6,209 street-search records. A street can have several geometry segments and more than one search record.
- **[Named-place details](accra-realism-master-checklist.md):** descriptions and proposed activities for the original 254 priority candidates.
- **[Release evidence](implementation-progress.md):** recorded implementation, checks, deployment versions and remaining issues.

The Excel tracker presents these lists together with filters, frozen identifiers, editable progress fields and a summary that recalculates when work-item statuses change. The checked-in CSV files are the authoritative project records; workbook edits must be reconciled by ID before regenerating a snapshot.

## What the numbers mean

These are **project inventory counts**, not an audited census of Accra and not a measure of realistic completion. The extract spans longitude −0.40 to 0.12 and latitude 5.40 to 5.83. Municipal boundaries and current business operation have not been verified for every record. Branch families and whole districts must be divided into individual places before modelling.

| Inventory | Current records | Meaning |
|---|---:|---|
| Place-search entries | 12,038 | Includes branches, businesses, landmarks and area labels; possible real-world duplicates remain |
| Street-search entries | 6,209 | Searchable names/representative points, not full roads |
| Building footprints | 664,218 | Geometry records, not separate households; only 2,821 have names in this extract |
| Road/path geometry | 99,969 | Segments, including unnamed streets, service roads, paths and stairs |
| Land-use geometry | 2,744 | Includes residential/commercial plots, grass, parks, sand and sports areas |
| Water geometry | 682 | Water polygons including an ocean feature |
| Waterway geometry | 2,638 | Includes 1,952 drains, 308 streams and 268 ditches |

These layers overlap; do not add them together as a total number of unique places. The source building class `yes` occurs 630,316 times and does not establish a building's use. Residential detail must be surveyed even where the renderer already extrudes a footprint.

## Current progress

| Work-queue status | Packages |
|---|---:|
| In progress | 63 |
| Research | 1 |
| Queued | 221 |
| Expansion | 6 |
| Fully accepted | 0 |

This reports full location acceptance, not whether the existing game is playable. Partial implementation passes are recorded in [implementation progress](implementation-progress.md): the civic/heritage core, mall district, Villaggio and Kofi Annan Street buildings, Terminals 2/3, [Marina Mall / One Airport Square](airport-city.md), and [Marriott / Stanbic Heights / Atlantic Tower](airport-city-business.md). Reference accuracy, interiors, synchronized activities or device acceptance remain open. The work queue is authoritative; none is marked Accepted.

Shared humans, locomotion, wardrobe, vehicle families, wheel animation, cabins and camera work have first passes recorded separately. They must not be counted as hundreds of completed places. A neighbourhood remains **Not surveyed** even when one landmark inside it has been improved.

## Coverage required in every neighbourhood

Every surveyed block needs the following inventory. Record missing information as **Not assessed**, rather than assuming a feature is absent.

| Coverage | Specific things to list and update |
|---|---|
| Homes and compounds | Individual houses, compound houses, single-room/chamber-and-hall rentals, apartments, estate bungalows, student hostels, mixed shop/homes, walls, gates, courtyards, kitchens, bathrooms, balconies and stairwells |
| Small retail | Provision shops, kiosks, cold stores, boutiques, footwear, fabric, cosmetics, electronics, phone shops, stationery, books, furniture and hardware; each actual branch/address |
| Food and hospitality | Chop bars, verified food stalls, bakeries, restaurants, cafes, food courts, hotels, guesthouses, bars, lounges and nightclubs |
| Finance and telecom | Banks, ATMs, MoMo agents, forex counters, payment centres and telecom service shops |
| Schools and learning | Preschools, basic schools, secondary schools, colleges, university buildings, libraries, labs, classrooms, halls, workshops and training centres |
| Worship and community | Each church and mosque, worship halls, community centres, event venues and public gathering spaces |
| Health and emergencies | Hospitals, clinics, pharmacies, dentists, laboratories, veterinary facilities, ambulance access, fire stations and police stations |
| Work and industry | Offices, workshops, mechanics, vulcanizers, welders, carpenters, tailors, salons, printing, coding offices, warehouses, factories and loading yards |
| Civic and institutional | Government/public service offices, courts, post offices, diplomatic frontages, public military-compound boundaries and verified visitor approaches |
| Transport | Trotro/bus terminals, individual bus stops, shelters and seats, taxi ranks, railway approaches, airport public areas, interchanges, footbridges and boarding routes |
| Streets and access | Main roads, lanes, side streets, alleys, paths, pavements, junctions, crossings, islands, ramps, stairs, kerbs, parking, driveways and gates |
| Ground and services | Asphalt, block paving, concrete, gravel, bare soil, grass, trees, drains, culverts, gutters, streetlights, utility poles, water tanks, bins, toilets and addresses |
| Recreation and coast | Fields, stadiums, gyms, pools, courts, playgrounds, gardens, beaches, shoreline, fishing landing areas, lagoons and streams |
| People and activity | Residents, staff, students, sellers, customers, queues, waiting passengers, services, lessons, work shifts, shopping, recreation and persistent rest |
| Game verification | Safe arrival, collisions, doors/stairs, transport, camera, day/night, sound, purchases/work, saved state, multiplayer and phone/desktop performance |

## Area-by-area production chapters

These groupings organize development. They are not official administrative boundaries or a claim that every named area is fully inside the extract. Consult the full 443-row neighbourhood list for smaller settlements and variants. Confirm spelling, aliases and overlap before creating a site boundary.

| ID | Chapter | Areas / coverage | Priority | Current stage |
|---|---|---|---|---|
| ZONE-001 | Central heritage | Independence precinct; Victoriaborg; ministries; Nkrumah Park | P1 | Partial landmark passes |
| ZONE-002 | Central trading | Makola; Okaishie; Tudu; Kantamanto; Salaga; Tema Station | P1 | Queued |
| ZONE-003 | Historic coast | Jamestown; Usshertown; Korle Wokon; fishing harbour | P1 | Queued |
| ZONE-004 | Central residential | Adabraka; Asylum Down; West Ridge; North Ridge | P2 | Queued |
| ZONE-005 | Osu | Oxford Street; Osu side streets; Osu Night Market; coastal approaches | P1 | Queued |
| ZONE-006 | Diplomatic and residential east | Cantonments; Labone; Ringway Estates | P2 | Queued |
| ZONE-007 | La coast | La; South La; Labadi; beach access and fishing streets | P1 | Queued |
| ZONE-008 | Teshie | Teshie old town; Nungua-facing road; estates; beach | P2 | Queued |
| ZONE-009 | Nungua | Nungua old town; market; Junction Mall approaches; coast | P2 | Queued |
| ZONE-010 | Airport City | Terminal approaches; offices; hotels; public transport | P2 | Queued |
| ZONE-011 | Airport Residential | Residential streets; Dzorwulu edges; businesses | P1 | Queued |
| ZONE-012 | Mall district | Accra Mall; Spanner; Signature; Villaggio; Gallery; Ghud Park; interchange | P1 | Mall, apartment, Spanner, roundabout, terminal and bus-stop passes; interchange research |
| ZONE-013 | Dzorwulu and Abelemkpe | Homes; schools; neighbourhood businesses; roads | P2 | Queued |
| ZONE-014 | Roman Ridge and Kanda | Residential blocks; institutions; Jubilee House public frontage | P2 | Queued |
| ZONE-015 | Nima and Maamobi | Markets; compound homes; religious spaces; paths | P1 | Queued |
| ZONE-016 | New Town and Kokomlemle | Retail; housing; workshops; media offices; streets | P2 | Queued |
| ZONE-017 | Circle corridor | Interchange; terminals; shops; pedestrian routes | P2 | Queued |
| ZONE-018 | Achimota and Tesano | School; forest edge; retail; terminals; homes | P2 | Queued |
| ZONE-019 | North Kaneshie and Bubuashie | Residential blocks; schools; markets; workshops | P2 | Queued |
| ZONE-020 | Kaneshie and Abossey Okai | Market; terminal; spare parts; repair streets | P1 | Queued |
| ZONE-021 | Dansoman and Mataheko | Estate housing; local commerce; schools; leisure | P2 | Queued |
| ZONE-022 | Korle Bu and Korle Gonno | Hospital public areas; homes; trading streets; beach | P2 | Queued |
| ZONE-023 | Chorkor and Mamprobi | Fishing communities; homes; markets; service streets | P2 | Queued |
| ZONE-024 | Odorkor and Darkuman | Transport; stores; workshops; housing | P2 | Queued |
| ZONE-025 | Kwashieman and Awoshie | Junctions; retail; housing; schools | P2 | Queued |
| ZONE-026 | Santa Maria and Anyaa | Residential streets; local services; transport | P3 | Queued |
| ZONE-027 | Lapaz and Abeka | Terminal approaches; high street; homes; shops | P2 | Queued |
| ZONE-028 | Dome and Taifa | Markets; homes; repair businesses; roads | P2 | Queued |
| ZONE-029 | Haatso and Agbogba | Homes; campus links; shops; local transport | P2 | Queued |
| ZONE-030 | Legon | University blocks; halls; libraries; gardens; pedestrian routes | P1 | Queued |
| ZONE-031 | Madina | Market; Zongo Junction; housing; schools; worship | P1 | Queued |
| ZONE-032 | Adenta and Frafraha | Residential neighbourhoods; transport; local services | P3 | Boundary review |
| ZONE-033 | East Legon and Okponglo | Homes; local businesses; campuses; street network | P2 | Queued |
| ZONE-034 | Adjiringanor and East Legon Hills | Housing; retail; access roads; services | P3 | Boundary review |
| ZONE-035 | Spintex and Baatsona | Commercial frontage; industry; housing; connecting roads | P2 | Queued |
| ZONE-036 | Sowutuom and Gbawe | Housing; education; markets; roads | P3 | Queued |
| ZONE-037 | Mallam and McCarthy Hill | Interchange; neighbourhood roads; housing | P3 | Boundary review |
| ZONE-038 | Pokuase and Amasaman | Interchange; terminals; markets; homes | P3 | Boundary review |
| ZONE-039 | Weija and coastal west | Weija; Tetegu; Bortianor; Kokrobite; reservoirs and coast | P3 | Boundary review |
| ZONE-040 | Tema metropolitan extension | Community neighbourhoods; port public edge; markets; offices | P3 | Expansion |
| ZONE-041 | Ashaiman metropolitan extension | Markets; terminals; housing; workshops | P3 | Expansion |

## Shared objects and systems

These tasks improve reusable assets and behaviour. Each location still needs placement and reference checks. “Not assessed” means its current implementation has not been audited against this tracker, not that the game has no implementation.

### Homes and compounds

| ID | Component | Status |
|---|---|---|
| SYS-001 | Compound courtyards and shared facilities | Not assessed |
| SYS-002 | Single-room and chamber-and-hall rentals | Not assessed |
| SYS-003 | Bungalows and detached houses | Not assessed |
| SYS-004 | Apartment common areas and stairwells | Not assessed |
| SYS-005 | Mixed shop/home buildings | Not assessed |
| SYS-006 | Student hostels and serviced residences | Not assessed |
| SYS-007 | Gates, walls, balconies and construction plots | Not assessed |

### Everyday commerce

| ID | Component | Status |
|---|---|---|
| SYS-008 | Provision shops and kiosks | Not assessed |
| SYS-009 | Food stalls and chop bars at verified pitches | Not assessed |
| SYS-010 | Bakeries and cold stores | Not assessed |
| SYS-011 | Hair salons and barber shops | Not assessed |
| SYS-012 | Tailors and clothing shops | Not assessed |
| SYS-013 | MoMo and forex counters | Not assessed |
| SYS-014 | Pharmacies and neighbourhood clinics | Not assessed |
| SYS-015 | Hardware, furniture and electronics shops | Not assessed |
| SYS-016 | Laundries, printers and photo studios | Not assessed |

### Workplaces and industry

| ID | Component | Status |
|---|---|---|
| SYS-017 | Offices and coworking rooms | Not assessed |
| SYS-018 | Mechanic and vulcanizer yards | Not assessed |
| SYS-019 | Carpentry, welding and fabrication shops | Not assessed |
| SYS-020 | Warehouses and loading yards | Not assessed |
| SYS-021 | Industrial roofs and service roads | Not assessed |
| SYS-022 | Delivery and courier counters | Not assessed |

### Public realm

| ID | Component | Status |
|---|---|---|
| SYS-023 | Asphalt roads and correct lane markings | Not assessed |
| SYS-024 | Concrete and block-paved pavements | Not assessed |
| SYS-025 | Bare soil, gravel and worn pedestrian paths | Not assessed |
| SYS-026 | Grass verges, trees and planted gardens | Not assessed |
| SYS-027 | Open drains, gutters, culverts and covers | Not assessed |
| SYS-028 | Crossings, dropped kerbs and pedestrian islands | Not assessed |
| SYS-029 | Traffic signals at verified junctions | Not assessed |
| SYS-030 | Street lights and electricity poles | Not assessed |
| SYS-031 | Bus shelters, benches and boarding bays | Not assessed |
| SYS-032 | Taxi ranks and station circulation | Not assessed |
| SYS-033 | Footbridges, stairs, ramps and guardrails | Not assessed |
| SYS-034 | Parking bays, forecourts and driveways | Not assessed |
| SYS-035 | Signs, addresses and approved ad billboards | Not assessed |
| SYS-036 | Public toilets and accessible entrances | Not assessed |
| SYS-037 | Waste bins, collection and recycling points | Not assessed |
| SYS-038 | Water tanks, standpipes and utility structures | Not assessed |

### Landscape and water

| ID | Component | Status |
|---|---|---|
| SYS-039 | Beach sand, shoreline and surf | Not assessed |
| SYS-040 | Lagoons, streams and wetland edges | Not assessed |
| SYS-041 | Fishing landing areas and canoes | Not assessed |
| SYS-042 | Flood channels and water crossings | Not assessed |
| SYS-043 | Parks, gardens and recreation fields | Not assessed |
| SYS-044 | Cemeteries and memorial grounds | Not assessed |

### People and everyday life

| ID | Component | Status |
|---|---|---|
| SYS-045 | Human scale, body and facial variety | In progress |
| SYS-046 | Walking, running, stairs and slopes | In progress |
| SYS-047 | Casual clothing and home wardrobe | In progress |
| SYS-048 | Persistent sitting, sleeping and showering | Not assessed |
| SYS-049 | Eating, drinking, dancing and recreation | Not assessed |
| SYS-050 | Work gestures and tools | Not assessed |
| SYS-051 | Pedestrian routes, crossings and queues | Not assessed |
| SYS-052 | School, service and visitor schedules | Not assessed |
| SYS-053 | Handles, profiles and friends | Not assessed |
| SYS-054 | Calls, chat and notifications | Not assessed |

### Vehicles and travel

| ID | Component | Status |
|---|---|---|
| SYS-055 | Private cars, taxis and ride-hailing cars | In progress |
| SYS-056 | Trotros, vans and buses | In progress |
| SYS-057 | Trucks, pickups and delivery vehicles | In progress |
| SYS-058 | Bicycles, motorcycles and aboboyaa | In progress |
| SYS-059 | Wheel, steering and braking animation | In progress |
| SYS-060 | Passenger cabins and boarding | In progress |
| SYS-061 | Route following, stops and auto-driving | Not assessed |
| SYS-062 | Traffic queues, junction priority and recovery | Not assessed |
| SYS-063 | Collision response without trapping people | Not assessed |
| SYS-064 | Sounds, headlights and suspension | Not assessed |

### Shared technical acceptance

| ID | Component | Status |
|---|---|---|
| SYS-065 | Day/night lighting and weather | Not assessed |
| SYS-066 | Stable streaming without location resets | Not assessed |
| SYS-067 | LOD, culling and texture budgets | Not assessed |
| SYS-068 | First-person, third-person and overview cameras | In progress |
| SYS-069 | Mobile portrait and landscape controls | Not assessed |
| SYS-070 | Authoritative work, buying and inventory | Not assessed |
| SYS-071 | Multiplayer position, pose and activity replication | Not assessed |
| SYS-072 | Save, reconnect, restart and home persistence | Not assessed |

## How to update one place

1. **Choose a bounded unit.** Select a work ID and an address, building, compound or road section. Split “bank branches,” “homes” or “market district” into child IDs such as `ACC-036-001`; keep the parent as an address family. Never count parent and children as distinct completed locations.
2. **Link records.** Add the mapped place ID, building/road IDs, coordinates and surveyed boundary to its reference card. Names alone are insufficient; nearby businesses can share names.
3. **Collect references.** Front, side, roof, ground, street approach and publicly available interior references, with dates and source links. Identify measured dimensions versus estimates and authored interiors.
4. **Build the complete visit.** Exterior and ground, entry/interior, furniture, people, sounds, an activity, a work/purchase loop where appropriate, then departure. Public spaces use **Not applicable** for interiors where justified.
5. **Check behaviour.** Walking/running, vehicle arrival, collisions, stairs, continuous sitting/sleeping, reconnect/save, nearby players and camera framing.
6. **Review in context.** Day/night screenshots, phone portrait/landscape and desktop, recorded frame times on named devices. Compare recognizable features with the reference, including neighbouring street context.
7. **Record the update.** Edit status, seven stage fields, next action, evidence and reviewed date in `coverage-work-items.csv`. Link the relevant neighbourhood and raw map records. Record commit/release and remaining issues in `implementation-progress.md`.
8. **Accept explicitly.** Only move to **Accepted** after the full visit and visual/device/multiplayer checks are recorded. A successful deploy or existing procedural shell is not full acceptance.

### Status vocabulary

- **Queued:** work scoped at candidate level; current references or address breakdown still needed.
- **Research:** references or placement being gathered; model work not yet established by this tracker.
- **In progress:** a partial implementation exists, with recorded remaining work.
- **Ready for review:** implementation ready for the complete visit and visual acceptance checks.
- **Accepted:** all applicable acceptance evidence recorded for the defined unit.
- **Blocked:** record the concrete missing input and next action.
- **Expansion:** map boundary/data/routing expansion must be scoped first.

Stage fields use **Not assessed**, **Research**, **Partial**, **Verified** and **Not applicable**. Do not calculate a city completion percentage from unequal packages or area labels. Count accepted addresses/blocks separately from shared systems and aggregate families.

## Immediate sequence

The active focus above governs the current order: **Villaggio's surrounding buildings first**, then the connected mall district and airport area. Other city chapters and outstanding acceptance work remain in the inventory for later scheduling.

## Maintaining the files

`python3 scripts/realism/build-coverage.py` refreshes inventory counts and workbook input while preserving existing CSV rows and their edited progress by stable ID. New rows may be added directly to the maintained CSVs. The original mapped-place/street exports retain their baseline audit fields; the work queue owns current assessed progress. Excel changes are portable edits and do not automatically modify the game or repository. Reconcile changes back by ID before exporting another workbook.

Sources: bundled `accra-v1` OSM-derived map extract and existing place/street inventories; project reference and release documents linked above. No citywide field survey was conducted for this tracker. Current business names, individual residential use and exact area boundaries remain part of the research work.

## Current reference audit — 15 October 2026

[Active reference register](current-reference-images.md) · [Image provenance](reference-images.json) · [Reference state for every inventory item](reference-coverage.csv). Recent capture dates are verified where available; undated maintained galleries and historical sources remain clearly labelled. See `reference-summary.json` for source and gap counts. Existing construction/physics/performance statuses are unchanged.


## Latest release — 19 October 2026

ACC-272–276 and the related hotel/crowd/retained-map-tile corrections are now deployed as version `ebe7f7be-0083-4d56-b719-6be29c9fd66c` at [Worldfolk](https://worldfolk.world/game/). Earlier local-only descriptions above are historical implementation notes. All five exterior packages remain Partial; release verification does not close reference or device/multiplayer acceptance gaps. [Evidence](implementation-progress.md#19-october-2026--roadside-release-acc-272276).

## 20 October — airport-bound bypass exterior batch (ACC-285)

[The connected bypass pass](airport-bound.md) covers 137 selected native building records (126 new / eleven retained) plus three separate tower estimates: Four Points, GATA and the eastern Polo Views tower. Native Polo Views Block A and GCAA headquarters, ordinary compounds, low quarters and the native open field retain distinct forms. Six public visits, scoped arrival framing/parking and the bridge-to-junction road lanes are checked locally. Of the new native plates, **81 fall inside this Liberation Road inventory**; its links are now **152 / 343**, with **191 native-only**. The other 45 new plates are in the adjoining bypass/aviation spur and remain in the separate per-building manifest. These counts do not mark surveyed accuracy or private access complete. Local implementation only; current-photo, dimensions, hidden-facade and device/shared-player acceptance remain Partial.

## 20 October — ACC-286 skyline and Senchi roadside exteriors

[Mirage / KASS / Senchi evidence](senchi-skyline.md): **48 new native source plates**, with distinct curved Mirage balconies, KASS glass spines/terraces, the opposite Sunshine frontage and one separate canopy estimate. The native records in C04 are all linked (**79 / 79**), while the connected corridor links **200 / 343**. Forty-eight source links are an exterior implementation count, not a survey or completion of private access, current appearance or physical-device/multiplayer acceptance. ACC-278/279 move from Research to In progress / Partial; ACC-286 is the connected parent batch. Four public guide visits and shared native streets are included. Next: Association International School / Opeibea exterior batch. Local implementation only.

### 21 October 2026 — Finance Drive frontage batch

Five native office plates now have distinct courtyard, annex and Commission treatments; 138 ordinary context plates remain provisional. Added bounded boundary/pavement/planting, searchable PSC arrival and facade photo activity. The old Finance Drive visit is explicitly historical after the Ministry moved to Kanda. See [scope, reference dates and open work](finance-drive-frontages.md). ACC-022 / ACC-287 remain In progress / Partial. Next: Ghana Club and coastal edge, then Castle Drive / Asomdwe Park.


### 21 October 2026 — Ghana Club / coastal road

[Exterior and coastal batch](ghana-club-coast.md) implemented locally: concrete/timber club details, bounded wall/gate/planting, road-cleared soil/grass/verges, persistent photo pose and outdoor coastal guide. Historical references remain dated/provisional; exact compound and present coastal access require confirmation. ACC-291 / ACC-287 remain In progress / Partial. 58 focused tests + one local API test and production build passed; frame-time/phone acceptance stays open. Next connected batch: Castle Drive, Asomdwe Park and Osu Castle’s public exterior approach.


### 21 October 2026 — Castle Drive / Asomdwe Park

[Memorial and road batch](castle-drive-asomdwe.md) now implements the July 2026 published frontal identity, white pavilion, shaped national-colour panels, original bust, lawns/planters, walkable steps and reflection benches. Nine native roadside plates / bounded trees and verges connect the public game approach. Thirteen newly owned native records include the terrace and three garden plates, not thirteen houses. ACC-013 / new ACC-292 remain In progress / Partial; current compound evidence, measured detail and phone acceptance remain open. Next: Osu Castle’s verified exterior approach, then separate Geese leisure-park work.
