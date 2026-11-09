# Finance block: source-bounded road presentation

29 October 2026 · Osu / OSU-01 / ACC-287 · same Finance Drive–Finance Close block.

## What was wrong

The local road renderer generated a two-metre wider paving polygon around every
carriageway. A separate 3D precinct model generated regular kerbs and white edge
paint along service roads. Dashed centre paint came from a separate vector-tile
layer, while procedural potholes could create vehicle suspension jolts regardless
of whether the local image evidence showed an actual pit. Those defaults could
obscure the separately authored bare edges and damaged drain covers.

The saved [January2016 junction/ground view](https://www.google.com/maps/@?api=1&map_action=pano&pano=-PAy9puVDvcMeDPl2FEweA&heading=225&pitch=-25)
was re-inspected29October2026: the edge varies between bare ground, uneven or
broken drain covers and openings. It does not justify a continuous generic
pavement, kerb or painted margin. The [compound frontage](https://www.google.com/maps/@?api=1&map_action=pano&pano=RG_84NDVyCZxVorOMyoGXQ&heading=0&pitch=-8&fov=75)
and [guardhouse edge](https://www.google.com/maps/@?api=1&map_action=pano&pano=b3tMpFUmKsPwIcMgO7f6vg&heading=330&pitch=-12&fov=55)
are separately registered historical ground references. Capture month is2016-01;
exact capture day, publication and upload dates are unknown. Google retains image
rights; no source pixels are distributed as textures. Current conditions and a
complete kerb, paint or pothole census remain unverified.

## Native scope and implementation

The [seed](finance-road-presentation.seed.json) applies only to native ways
11691142,439346944,607815920and607865935within the work envelope
`[-.19755,5.54865,-.19610,5.54965]`. These bounds delimit **suppression of unsupported
procedural extras**, not a surveyed road edge, pavement polygon or public right.
The [map review](finance-road-access-review.json) pins the source responses,
versions, edit/retrieval dates and unchanged active native coordinates. Finance
Drive has a genuine asphalt tag; the service ways lack a source surface tag, so
their serialized paved surface and class-derived widths remain labelled baselines.

The builder validates those native lines and retained source-archive hashes,
then emits a small bounded road-presentation module. It is an offline stage before
civic construction. No map candidate, DEM, archive, road ID or source owner changes.
Original native lines, bends, one-way/access metadata and width defaults remain;
no gate is newly opened/closed and no private compound admission is inferred.

`roadPresentationSpans` cuts **rendering intervals**, never the native routing or
collision way. Inside the reviewed intervals it holds automatic outer pavement,
kerbs, edge/centre paint, arrows and synthetic wear. Original source-backed
pavements, channel lips, cover fragments, bare soil and positive walkable floors
remain untouched. Outside intervals and unrelated ways retain baseline styling.
No absence of a real feature or current full-road condition is certified.

MapLibre paint now shares the existing local GeoJSON source with surface
polygons. Outside held intervals, adjacent native segments coalesce into line
features; held intervals break the line so paint cannot reconnect across them.
Polygon textures explicitly exclude these line features. No additional source,
layer, GPU context, light, texture or update timer is added. Markings use the same
existing350m segment-distance gate as local road surfaces; elevated/tunnel surface
exclusions remain intact rather than drawing ground-level road paint underneath.

The precinct street model uses the same interval policy. The road cache replaces
simplified duplicate tiles for the four reviewed ways with the exact pinned
native line, so traffic, street safety and surface geometry agree on bends. Other
properties are retained, including any available access metadata. This is not a
new map activation or a saved-life migration. Procedural pothole centres inside
the held area no longer create invented pits/jolts; outside/unreviewed wear stays.

## Resource and verification scope

Eleven held centreline intervals sum to303.129283m across the four ways. This is
a sum of line lengths, not a survey of pavement area or proof of continuous public
access. The full87-section precinct model holds six generic 3D edge intervals:
51,192→50,616vertices with the same3draws. Geometry/resource bounds do not establish
FPS or phone performance. Ground levels, authored stops and persistent activities
are unchanged. No frame-loop survey, wider optimization or new crowd is added.

Eight new regressions cover native/source pins and unverified surface metadata,
exact/reversed boundary partitions, retained metre-width carriageways, held
pavement/paint, actual3Dstreet meshes, synthetic wear scoping, canonical native
road-cache geometry and valid MapLibre layer/source styling. Existing city-design,
Accra-rendering and road-surface checks also pass:24focused checks in total.
Final connected, smoke, build, provenance and served-asset proof is recorded in
the newest production checkpoint. Browser control remains unavailable; no rendered
image comparison or signed-in gameplay acceptance is claimed from these fixtures.

Continue the same block's evidence-backed surface joins, drain ends, gate review,
remaining ordinary properties and rendered activity/return/persistence checks.
The two photo/native building identities remain unbound. No property, full block,
Osu, city, multiplayer or device completion is inferred. Nothing is deployed.

The earlier map-review record's `runtimeChanged:false` describes that earlier
research-only checkpoint. This later presentation batch changes the client as
specified above while retaining its original source observations and map hashes.

## Final local checkpoint

24focused /314connected /565smoke checks and production build pass. All11stage
receipts /1,277input-output pins,677lineage inputs and33served asset hashes match.
Connected civic/Castle499,170vertices/500,000and allstatic+humanLODgzip6,475,454/
6,500,000remain unchanged. The owned preview was stopped before building and
restarted on3002with existing persisted state. No rendered browser/phone/FPS or
whole-block acceptance is claimed.

## Roadside furniture continuation — 29 October 2026

The same native scope now also holds unbound procedural lamp/billboard candidates and simulated junction poles, retaining density/ad slots and authored utilities/services. See [source review and candidate audit](finance-road-furniture.md). This does not establish physical absence or current conditions.
