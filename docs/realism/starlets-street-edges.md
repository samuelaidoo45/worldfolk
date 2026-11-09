# Starlets 91 streets and compound edges — OSU-01 / ACC-287

**25 October 2026 · locally constructed; current-condition and full-block acceptance open.**

## Reference and scope

The [road-mouth panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=jmnbEY586LEWJo6tScSnFQ&heading=30&pitch=-12)
shows low raised interlocking paving, concrete kerb edges, drainage grates and
solar streetlights on the western and eastern verges. Directly inspected on
25 October. The date selector offers August 2024 and March 2016; August 2024 is
the newest offered at this point, not current-year verification. Capture month
is recorded separately from the review date in `starlets-pavement-solar-2024`.

The two native-clipped pavement runs remain. The western run now includes the
connected reference-shaped return described below; the eastern outline remains
unchanged.
The western run is about 48 metres; the eastern seed is substantially cut short
by the native employment-wing footprint. The eastern run is a quadrilateral, not a
full rectangular 47-metre platform. No pavement or walkable floor is extended
through that building. The actual curved junction apron and remaining compound
edges are still unfinished. Two new clipped earth-verge pieces retain the open
bare-ground setting behind this corner. This does not close the northern garden's separate
road-to-path extent gap.

Rise (0.14 m), lamp positions, heights, radius, heading and PV tilt are explicit
estimates. Both posts are clear of native buildings and driving lanes. Their
source location picks are `[-.196333,5.551451]` and `[-.196150,5.551399]`.
No underground drain run, access permission, new tenant, advertising sign or
lighting schedule is inferred. Existing grates remain in place. No reference
pixels, crests or copied advertising are used as textures.
The visible commercial-vehicle restriction board beyond the mouth is a dated
access-review lead; it is not an enforced native routing restriction. Its four-line text is now reconstructed
with original geometric lettering; a public pavement reading stop uses the existing
persistent watch/explicit-stop activity path. Pole and elevated board collision
match their prepared meshes. Placement, dimensions and heading remain estimates.

## Shared walking and collision

Generated pavement data includes the exact clipped geographic ring, a local
frame and a matching polygon floor. Rendering uses that same outline and
height. Polygon containment, including boundary tolerance, prevents the old
unclipped seed rectangle from becoming a ghost floor inside the adjacent
building. This solid paving replaces ground level in its footprint; server
validation rejects a saved player elevation underneath it.

The pedestrian solver steps onto both runs and returns to street ground. The
public photo activity uses the raised elevation. Pole, arm, head and tilted
panel envelopes are derived from the same prepared vertices as their meshes.
The space below elevated panels stays open. Private building collision remains.

Pavement colliders have an explicit pedestrian-surface flag. Only vehicle
collision/depth queries include these slabs; pedestrian movement uses the shared
floor instead of getting blocked by capsule overlap before its centre reaches
the kerb. Existing bridge/support walkability flags are unchanged. Ground-level
vehicles are blocked by the kerb, with existing tangential/reversing behavior;
wheel climbing and suspension over kerbs are not simulated here. The junction's
native driving space remains clear in the local regression test.

## Street models and bounded resources

The two original lamp meshes have narrow six-sided poles, rising arms, thin
heads and tilted PV plates with separate grey undersides. One shared original
512×128 original atlas supplies PV cells, staggered block-paving joints and a
uniform white region. A blue notice with white geometric glyphs occupies a
separate previously unused region; distant assets retain a blue board face. Vertex colours preserve existing pale paint and new
paving/metal/PV colours in texture-free distant models. Plain painted faces
sample white; atlas mip averaging is disabled so it cannot darken their colour.
No additional GPU light, shadow pass, crowd or frame callback is introduced.
The atlas has a bounded 262,144-byte source buffer and is shared, not per lamp.

The first browser review found 19 model draws including the existing sign.
Street details now reuse the existing painted-structure material, retaining its
physical parameters and colour multiplier. Only the affected street paint and
paving buffers are indexed after ordinary batching. Every expanded Float32
attribute bit is preserved; no position quantisation, face removal or material
simplification is used to satisfy the unchanged budget. This is a bounded
construction repair, not a broad performance pass or FPS acceptance.

## Reproduce and verify

1. `node scripts/realism/build-civic-roadside.mjs` prepares polygon floors,
   original lamp meshes/colliders and input hashes. Its offline helper is
   `scripts/realism/civic-street-geometry.mjs`; shared atlas layout is
   `public/game/civic-street-style.js`.
2. Rebuild the civic ledger and dependent Finance/public-space/coastal layouts
   using the [roadside workflow](osu-civic-roadside.md).
3. Rebuild LODs, run focused precinct/navigation/physics checks and the repository
   checks, stop the local preview, then build and restore it without resetting
   saved state.
4. Review the [actual worker/LOD fixture](../../public/game/benchmarks/civic-roadside-visual.html):
   road mouth, pavement edge, PV close view and distant model. Lighting/camera
   and restricted context differ from actual gameplay.

Tests cover walking and return, shared/server height agreement, no under-paving
save, native clipping, vehicle/pole collision, open panel clearance, distant
caps, original palette retention and exact attribute preservation. Final measured
counts and private proof are recorded in production state and the log. No
integrated authenticated visit/persistence, phone or whole-city acceptance is
inferred. Remain in Osu/OSU-01 for curved corner paving, verges and boundaries;
retain current-image, native-identity and appropriate-access gaps.

## 25 October continuation — native/source conflict recorded

The [north-up overhead view](https://www.google.com/maps/@5.55137,-0.19620,21z/data=!3m1!1e3)
was calibrated from two visible coordinate menus: pixel752,503 →
`[-.196275,5.551335]`, pixel1060,410 → `[-.196069,5.551397]`.
Its capture date is not exposed. The August2024 street view shows paving around
an open bare tree verge; the hidden rear boundary and widths are estimates.
Existing tree placement is retained: a canopy/shadow is not a surveyed trunk.

The estimated curved apron trace covers57.106m². Only0.178m² survives native
road/building exclusions, so **no curved raised apron or tiny disconnected piece
is constructed**. Roads11155713,447598493and448570479and employment wing413670080
remain unchanged. New earth is clipped around their envelopes and all existing
surfaces. Resolving source/native alignment and present kerb extent is still
required; a source trace is not authority to move a saved road network.

The blue notice was re-read at a closer view: **NO COMMERCIAL / VEHICLE /
NO PARKING / BEYOND THIS POINT**. This corrects the earlier unverified “is
allowed” transcription lead. Its historic wording is visual context only, with
no new legal/admission/routing assertion. The read point is on the western
0.14m pavement, clear of the pole and native road. The pole sits behind the board,
not through its lettering. Added geometry shares the existing material/atlas;
no new light, crowd or frame callback. Full signed-in activity/stop/resume and
current-condition acceptance remain open. Construction stays in OSU-01.

## Western compound continuation — 25 October 2026

The [closer frontage view](https://www.google.com/maps/@?api=1&map_action=pano&pano=jmnbEY586LEWJo6tScSnFQ&heading=310&pitch=-6)
shows a mostly solid short end on the low annex, a grey closed door, the long
road-facing screen, a low pitched roof, banana-like stems/leaves, a small palm-like
plant and a small red rail. August2024 remains the capture month. The
[overhead cross-check](https://www.google.com/maps/@5.55157,-0.19665,20z/data=!3m1!1e3)
has no exposed capture date. Two visible coordinate menus calibrate its trace:
pixel780,610 → `[-.196763,5.551358]`, pixel1100,430 → `[-.196333,5.551598]`.
The last short path tie is an estimate inside the visible flared corner, joined
to the retained native-clipped public walk; it is not a surveyed boundary.

- **Annex413669902:** original native contour and source name retained. Screen
  detail is now restricted to the observed road face; the short end has a grey
  closed door and concealed faces remain plain estimates. Two prepared gable
  planes follow the native long edge, with closed end caps and a peak matching
  the existing solid collider. No private room or present tenant is added.
- **Western return:** the traced1.3m-wide corner path joins the existing western
  pavement at0.14m. One concave polygon drives rendering, walking and server
  elevation validation. Existing ground is partitioned around it. The earlier
  eastern apron conflict remains held; this construction does not move a road.
- **Planting and rail:** original folded broad leaves on three banana-like
  pseudostems, a small pinnate palm-like plant and a short red rail occupy the
  estimated frontage planting bed. Species, dimensions and centres remain
  estimates. Stems/rail have matching solid obstacles; flexible leaves are
  permeable scenery. No fruit/vendor prop, public gate or official admission.

The [NLA official contact page](https://www.nla.com.gh/contact-us) gives its head
office on Atta Mills High Street, opposite the Arts Centre. It does not establish
this Starlets plate as headquarters. The dated entrance sign and native
Agriculture/LUSPA labels remain separate observations, with current identity
unverified. No official crest, tenant logo or source pixels were used as assets.

### Reusable construction preparation

`civic-frontage-geometry.mjs` prepares concave/holed pavement tops, thin kerb
walls and the shared polygon floor. Offline48m×2.2m UV cells keep wide corners
inside the existing block-paving atlas region. Holes remain open; no bounding-box
floor or runtime polygon clipping is introduced. The same helper prepares the
small stem/leaf meshes and solid stem envelopes. New street parts reuse existing
materials. Exact attribute indexing also covers the reused foliage/wood/red-rail
materials in this package; expanded Float32 geometry/UV/normal streams remain
bit-identical. This is bounded construction preparation, not a new profiling pass.

Tests now cover actual out-and-back walking across the turn, shared floor/save
height, visible floor rays, concave/hole coverage and atlas bounds, the native
gable ridge/end caps, observed-face selection and plant/rail clearance. Current
measured resource counts and built proof are in production state. Full boundary,
current imagery, guard-booth/remaining fence detail and a signed-in visit/resume
remain open; continue OSU-01 before another area.


## Western entrance and near fence — 25 October 2026

Two August 2024 street viewpoints were directly inspected: the
[road-mouth view](https://www.google.com/maps/@?api=1&map_action=pano&pano=jmnbEY586LEWJo6tScSnFQ&heading=310&pitch=-6)
and the [western street view](https://www.google.com/maps/@?api=1&map_action=pano&pano=cb4kVOFB-7zHUH-nw7C4fg&heading=10&pitch=0).
The small booth stands immediately in front of the screened stair turret.
It now has a projecting pale canopy, recessed dark window with centre divider,
closed western side shutter seams and green/yellow low base. Original geometric letters
reproduce the observed **NATIONAL LOTTERY AUTHORITY** fascia; no institutional
logo or source-image pixels are redistributed. This dated sign does not identify
the current occupant or relocate NLA's separately documented headquarters.

The booth is bound to the existing native face11/turret. Its 2.2 × 1.7 m body,
2.03 m wall height, canopy and 2.53 m outward centre offset are estimates. It
adds no new native-building ownership claim and does not replace any footprint.
Solid walls, counter, recessed pane, base and elevated canopy share their prepared
geographic envelopes with collision; the space under the canopy outside the body
remains open. No invented private interior or admission interaction is added.

A roughly 11.7 m near fence section follows face12, fractions 0.06–0.28,
with an estimated 0.75 m outset. It has a pale plinth/piers, green vertical bars
and cross rails. Its farther tree-obscured extent and any gate remain unresolved.
The bars are closer than a human capsule diameter; a narrow shared envelope
avoids a separate collision candidate for each bar. The plinth and piers have
separate exact visible envelopes. No fence or booth part overlaps retained
native roads, native buildings or the public pavement.

A small native-clipped bare-gravel apron now replaces grass immediately around
the booth approach; its boundary is estimated from the two views. It is
partitioned from existing paving and the remaining planting bed. No underground
drain function or unseen steps are invented.

The immutable geometry is prepared offline in `civic-entrance-geometry.mjs`.
Both fixtures reuse the existing painted-structure draw and unused pixels in
the existing 512×128 atlas. No extra GPU light, draw, texture allocation, crowd
or frame callback is introduced. Exact duplicate-attribute indexing extends to
the existing dark metal, window and blue strip batches; it retains every expanded
Float32 triangle attribute rather than simplifying visible geometry. The
unchanged civic/Castle and package limits still apply.

Current condition, accurate dimensions, farther fence/steps and the rest of the
compound remain open. This component does not accept the whole town. Continue
the same western street and adjacent ordinary properties before another area.


## Western street continuation — 25 October 2026

The [wider street panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=HVFpEVRsfIxcdA05pW3p9Q&heading=10&pitch=0)
shows the green fence extending across the compound front, a plain concrete
public path and bare soil/tree beds with broadleaf trees and palms. Its date
selector offers August 2024 and March 2016. The [overhead context](https://www.google.com/maps/@5.55155,-0.19687,20z/data=!3m1!1e3)
was directly inspected with two exposed coordinate-menu calibration picks;
its capture date is unknown. See `starlets-west-street-2024` and the survey's
`westStreet` calibration. Neither the review date nor copyright dates the trees
or present boundary.

**This supersedes the earlier 11.7 m fence placement estimate above.** That
short section followed the angled native building face. The wider street view
instead supports a compound-front line closer to the street alignment. The
replacement is about 52 m with the same stable model ID, estimated endpoints,
pale plinth/piers, green bars and rails. No old duplicate section remains and
no native building or road is shifted. Canopy hides much of its overhead extent;
these endpoints and any unobserved gate remain unverified. It is not a surveyed
property boundary or evidence of current admission.

The new concrete path connects to the existing western corner and has its own
exact clipped polygon floor at 0.14 m. Its visible/partly occluded centreline,
1.8 m width and rise are estimates constrained by the native road/building masks.
It is clipped against existing paving to avoid overlapping tops and keeps the
older floor frames intact. Plain concrete samples the existing atlas's uniform
region; it does not acquire the corner's block-paving pattern. Bare soil is
partitioned around the new path, existing patches and native lanes/structures.

Three broadleaf tree groups and two taller palms occupy the bare verge, with
estimated centres/species/heights/crowns. Solid stem rings/heights are shared
with collision; flexible foliage is permeable. Palms attach their fronds at
explicit trunk heights, with denser near leaflets rooted along the curved rib
and a simpler distant crown. Broadleaf crowns preserve rounded metre-space
normals and keep smaller prepared distant meshes;
no frame-loop construction, crowd, GPU light or additional material draw.
The public `civic-west-street-watch` stop uses the existing persistent watch /
explicit-stop flow, viewed from the new pavement; it grants no compound access.

The actual pedestrian solver travels the full corner/street route and returns,
retaining the shared elevation across the join. Exact attribute indexing of the
touched western native wall/roof/screen batches retains every expanded triangle
attribute while making room within the unchanged construction budget. These
checks do not certify signed-in persistence, current full-block conditions or
phone performance. Continue adjacent ordinary native plates within OSU-01.

## Adjoining courtyard research — 25 October 2026

The Agriculture place gallery contains a distinctive pale open portico:
[May2017 screened wall](https://www.google.com/maps/place/Ministry+of+Food+and+Agriculture/@5.5516848,-0.1966882,3a,75y,90t/data=!3m4!1e2!3m2!1sCIHM0ogKEICAgIC4kZmKTQ!2e10),
[May2017 wider stair view](https://www.google.com/maps/place/Ministry+of+Food+and+Agriculture/@5.5516848,-0.1966882,3a,75y,90t/data=!3m4!1e2!3m2!1sCIHM0ogKEICAgIC4kZW1WQ!2e10)
(Sir Aaron Achianu Essel), and an
[Aug2022 side view](https://www.google.com/maps/place/Ministry+of+Food+and+Agriculture/@5.5516848,-0.1966882,3a,75y,90t/data=!3m4!1e2!3m2!1sCIHM0ogKEICAgIDumr2nHQ!2e10)
(Divine Addae). Capture-month labels were inspected directly. Visible elements
include three levels, pale piers/beams, green rails, diagonal stair flights and
a projecting flat cap. Temporary ceremony drapes are not permanent architecture.

**Binding remains unresolved.** Native1762890720 is only a small courtyard
candidate (roughly7.6×4.5m), not an accepted assignment. It has a gap to the main
native wing; do not invent a connecting door/bridge or replace its solid mass
with stairs until the relationship is verified. Gallery focal coordinates are
not established camera poses. The [aerial cross-check](https://www.google.com/maps/@5.551667325,-0.1966401,21z/data=!3m1!1e3)
does not expose its capture date; a rear direct panorama offers no Street View.
A July2026 gallery video remained black/unplayable, so no architecture was
verified from it. Review/publication dates and a thumbnail cannot close this gap.

This is research toward the same ordinary-building batch, with no new mesh,
ownership, access or completion claim. Continue bound components of this area
while resolving missing views. Construction remains first; dedicated profiling
does not replace the world-building queue.

## Northern ordinary-building roof construction — 25 October 2026

Five existing roof observations now have prepared native ridge planes:

| Native plate | Prepared roof | Evidence limit |
| --- | --- | --- |
| 413669908 | Long red gable | Existing overhead observation; rise and present condition unverified |
| 413670028 | Long red gable | Existing overhead observation; rise and present condition unverified |
| 413670036 | Pale hip with retained native notch | Overhead reinspected25October; capture date and facade unverified |
| 413670094 | Grey long gable | Existing overhead observation; no current tenant assigned |
| 1759472894 | Red hipped connecting plate | Existing overhead observation; hidden faces unverified |

The [overhead source](https://www.google.com/maps/@5.55208,-0.19645,19z/data=!3m1!1e3)
and [closer western service view](https://www.google.com/maps/@5.55211523,-0.1969462,21z/data=!3m1!1e3)
show roof context, not a capture timestamp. Existing native IDs, contours, holes,
estimated wall heights/rises and non-enterable bodies remain unchanged. These
are roof-component estimates, not accepted complete building replicas.

The previous generic sampled triangles could miss a continuous ridge or create
an uneven peak. Offline plane clipping now follows the long native axis and
closes raised notch/end cuts down to the wall. All eight roof-only observations
plus the separately prepared annex roof use this path. Both near worker output
and the registered distant model retain the same contours/planes. No gameplay
clipping, extra light, crowd, frame callback or image texture is introduced.

Built-model review caught the generic palette washing the pale roof into grey.
One shared procedural roof material now carries per-vertex recorded colours;
existing maps remain shared, and the batch disposes with the package. This also
retains the earlier rear service roofs' beige/sage/grey estimates. It is not a
claim of colour-calibrated photography, surveyed heights or current condition.

Shared building obstacles and public approaches stay intact. The existing
ordinary facade windows remain explicitly estimated; this work does not resolve
the separate courtyard stair binding or create a private entrance. Continue
adjoining ordinary facades/compound links in OSU-01 before another area.

## Northern service court and parking paint — 25 October 2026

The [northern compound aerial view](https://www.google.com/maps/@5.55198,-0.19653,21z/data=!3m1!1e3)
shows paved parking courts beside the long grey roof, including two rows and a
service-lane connection. Two exposed coordinate menus calibrate the north-up
trace (1100,900→[-.196372,5.551740] and500,700→[-.196774,5.551873] in the
1728×1080 screenshot). Its capture date is not exposed; review and copyright
dates do not prove current condition. See `civic-north-court-overhead-20261025`
and the survey's `northCourt`.

The approximately1201m² source trace overlaps native413669984 and service
lane265869193. Retained native building contours and the lane envelope stay
authoritative for this construction pass. Offline exclusions retain about703m²
in two paving pieces, partitioned from all previous ground surfaces. The lower
image parking row remains held rather than painting the retained building roof,
shifting a lane or claiming demolition. That mismatch still needs reconciliation.

The upper row's count/spacing,4.8m depth and9cm paint width are estimates.
Only complete bays with a paint margin inside the retained paving are drawn:
eight of the fifteen seeded bays; seven are held. Shared divider strokes are
unioned offline before triangulation, and the remaining paint uses the existing
atlas's uniform region and an original muted pale colour. It introduces no
billboards, reserved signs, invented tenants or claim of public parking rights.
No cars are placed as permanent obstacles or over the service lane.

The ground is a surface treatment at the existing flat-ground skin offset,
not a raised platform. Painted lines are non-solid. Native body collision,
public approaches and the service lane remain intact. The connected aisle can
be traversed by the actual pedestrian solver; physical reachability does not
establish official compound admission. No new private-entry activity is added.

This pass also corrects the shared height envelopes for prepared hip roofs:
their visible0.1m cap offset is now included in native solids and package bounds.
Gable heights retain their prepared definition. Roof/ground/collision and near/
distant paint regression checks accompany the construction; dedicated broad
optimization and physical-phone acceptance remain deferred.

Built views corrected two construction defects before handoff. The court uses
the existing asphalt PBR family rather than inheriting the pale concrete ground
material; no new texture asset or per-court texture pack is added. Permissive
LOD simplification filled part of a thin parking U with a large pale triangle.
The hand-prepared shared civic street-paint batch now preserves its authored
medium topology and colour boundaries through packing. A regression against
the shipped decoded LOD compares painted area to the original thin strokes and
first failed on that defect. This is a scoped construction repair, not a claim
that the city's general simplifier or performance acceptance is complete.

## Western screened-stair water tower — 25 October 2026

The bound [Starlets panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=jmnbEY586LEWJo6tScSnFQ&heading=285&pitch=0)
was panned/zoomed toward332degrees. Its capture label is August2024. The black
ribbed tank sits on a thin full-height tower beside the rounded screened stair;
support legs descend toward the ground next to the booth. It is not a tank stand
beginning on the roof. A second farther tank and communications mast are visible
but remain unbound; they are not silently assigned to a native corner.

The original model adds a ribbed black tank with shoulders/lid, a deck, four
slender posts/feet, three horizontal frame bands and diagonal bracing. It uses
the existing native turret/frontage axes. The3m tangential/2.4m outward centre
offset,1.35m frame,10.3m deck support height and1.55m tank height are explicit
estimates, not survey dimensions. The earlier2m tangent estimate intersected
the existing booth canopy and was rejected. The selected offset also follows
the tank's separation to the left of the stair in the reference; it is not a
new native footprint, tenant assignment or current-condition acceptance.

Component hulls share visible heights/footprints with collision. Inclined
brace collision is split into short vertical spans instead of a solid full-height
box; the middle remains open below the tank. No public pavement, native road or
building/booth part is moved to make the tower fit. The descriptor includes its
top. Original near ribs simplify to a bounded distant body while the deck,
posts and main support silhouette remain. Existing shared paint/atlas resources
carry the steel/charcoal colours; no logo, source pixels, new texture, light or
per-frame animation callback is added. No utility-climbing/admission activity
is invented.

The same model/source comparison corrected the stair screen from one continuous
sheet to two tiers separated by a broad pale band. Estimated screen extents are
3.55–5.85m and6.95–9.25m within the existing closed turret. Actual near-model ray
hits distinguish both patterned tiers from the pale middle; the solid envelope
and admission remain unchanged. This does not survey the concealed staircase.

### Official courtyard-photo cross-check

The Ministry's [FAO report](https://mofa.gov.gh/site/index.php/media-centre/latest-news/item/724-fao-presents-30-additional-motorcycles-to-mofa-to-strengthen-animal-health-services)
reports an event on17August2026. Its actual photograph and a
[second official donation image](https://mofa.gov.gh/site/index.php/media-centre/latest-news/item/720-oboye-azimah-donates-10-motorcycles-to-support-42nd-national-farmers-day)
were directly inspected: green curved portico/rails, pale slab edges, white
breeze screen, adjoining glazing and interlocking courtyard ground. The
2026campaign backdrop/event context is stronger than the old gallery alone,
but independent image capture/publication metadata and the exact native plate
remain unresolved. Do not transfer the green treatment to this Starlets/NLA
ensemble, replace native1762890720, or permanently copy event motorcycles,
people and promotional material. These are research leads, not accepted placement.


#### Final local construction check — 25 October 2026

The tower now stands on a small estimated bare-earth apron, as visible in the
August 2024 view. Its offline polygon excludes native buildings, roads and
existing pavement, and partitions the grass instead of adding coplanar ground.
All four foot centres lie on earth; no raised concrete platform is invented.
Near, registered distant and booth-side built views were reviewed. The stair
screen keeps two separate tiers with pale structure between them.

Verification: 72 focused precinct/navigation/physics tests plus 23 LOD/worker
tests, 369 smoke checks and a production build pass. Actual component collision
keeps the middle open and posts solid; tank height agrees with visible geometry
and descriptor bounds. The public-entry baseline remains 143 clear endpoints;
20 locally served asset hashes and 667 public-report input hashes match. These
are local model/access checks, not a new signed-in full visit or FPS acceptance.

Final costs: western near package 11,032 offline vertices / 17 draws (browser
11,036 / 18 with its existing sign); registered distant 7,759 / 17. Connected
civic/Castle geometry totals 499,617 of the unchanged 500,000-vertex gate, +905
from the preceding court checkpoint. Western gzip is 63,567 bytes; all LOD gzip
is 6,302,608 of 6,500,000 bytes. No additional draw, texture asset, light, crowd
or frame callback. The remaining 383 vertices of connected headroom is a normal
construction constraint; later work must keep the existing limits rather than
silently raising them. Preview restored on port 3002; no release or saved-data
change. Continue adjacent ordinary compound/service frontage work in OSU-01.
