# Castle Drive eastern frontage — ACC-292

**23 October 2026 · local implementation, In progress / Partial.** Extends the
[earlier western frontage](castle-drive-asomdwe.md) toward
[Osu Castle](osu-castle.md). Current photographic and gameplay acceptance remain
open; this is not a surveyed reconstruction or a public-access guarantee.

## Evidence

Followed Google Street View from the existing Asomdwe panorama through the
eastern junction. The displayed capture date was **February 2016**, including
[the junction bend](https://www.google.com/maps/@?api=1&map_action=pano&pano=gr8vN25XFy3okuFFWihHng&heading=110&pitch=0)
and [the end of available forward coverage](https://www.google.com/maps/@?api=1&map_action=pano&pano=nQV4iYlrzDC9jll1h8p1iQ&heading=110&pitch=0).
These show pale patterned compound boundaries, a weathered high western wing,
lower adjoining roofs, divided planted islands, white kerbs and narrow verges.
The direct eastern viewpoint had no panorama. The historical temporary road
barrier is not treated as evidence of a current permanent closure.

[Overhead context](https://www.google.com/maps/@5.54785,-0.18555,19z/data=!3m1!1e3)
was inspected for separate roof plates, red/grey/pale roof variation, parking
roof outlines, the divided loop and the sparse palm row/dry southern roadside.
Capture date is unavailable; displayed 2026 attribution is not a capture date.
Mapped business labels do not verify a facade, current occupant or room plan.

Sources/rights are in [the reference register](reference-images.json). No source
image pixels are imported into the game. Heights, colours, hidden facades,
support positions, wall alignment and roof subdivisions remain estimates.

## Native ownership and exterior

The new static package `castle-eastern-frontage` owns exactly eight plates:

| Native ID | Exterior scope |
| --- | --- |
| 1759524886 | Separate high western wing / lower adjoining wing, weathered pale paint and hipped roof |
| 1759524888 | Narrow adjoining compound roof |
| 1759524890 | Warm pale frontage and brown-red hipped roof |
| 1759524892 | Separate lower roadside roof |
| 1761621502 | Pale flat-roofed plate |
| 1759492246 | Irregular pale flat-roofed plate |
| 1261612792 | Open parking canopy with inset supports |
| 1261612788 | Open adjoining parking roof; native stepped outline retained |

The former nine frontage plates keep their existing ownership. ACC-292 now
tracks **17 plates**, not seventeen newly authored houses. Every native contour
is preserved; the tall/low wing partitions exactly cover their original plate.
Parking roofs replace solid generic building bodies: ground underneath stays
open, while nine inset supports have matching collision and remain clear of
native traffic lanes. Private compound bodies remain
closed and provide no generic interior doors.

Prepared two islands from the native closed road loop `13516619`, subtracting
every native lane including the dividing road. Added low white edging, eighteen
bounded patterned wall panels, forty-nine compacted-earth verge pieces and six
low-cost static palms. Ground is clipped around all local native buildings and
road lanes, and excludes the memorial parcel. Derived ground clipping uses
millimetre precision for robustness; native building coordinates are unchanged.
Round road-end/join buffers remove narrow ground fragments at junctions. Low
kerb ribbons retain the island outline without a separate box for every segment.

Rebuild with:

```sh
node scripts/realism/build-castle-east.mjs
```

## Playable access

Search **Castle Drive eastern frontage**, **Castle Drive east** or **Castle Drive
junction**. The outdoor arrival connects the historical frontage guide and roof
photo activity. Both reuse the existing player-controlled E start/stop behavior.
Two bounded visitors remain off the road and do not replace the memorial crowd.

An approximately **602 m** collision-tested player route connects the existing
Asomdwe approach to Osu Castle's viewing walk. It leaves through the existing
park gate and goes around the fence, rather than crossing it. The route includes
native road/entrance crossings; no invented zebra crossing, signal or promise of
traffic-free passage is added. It is a verified possible walk, not a new
automatic walking or transport system.

## Rendering and verification

The package has **16,542 vertices / twelve batched model draws**, including
ground, wall and palms. It uses the existing construction worker, cached locally
filtered colliders and shared procedural materials. There is no clipping in the
frame loop, model animation callback, new GPU light or shadow pass. No global
streaming/LOD budget is raised. The unchanged 45-static/two-human LOD bundle is
**6,496,298 compressed bytes**, under its existing 6.5 MB limit.

`npm run check` passed **131 smoke tests**; the LOD asset suite passed **six**
checks; the production build passed. New checks cover ownership/partitions and
source hashes, prepared-ground clearance, the actual walker going out and back,
clear activities/visitors, open canopy ground versus solid supports, patterned
wall collision, searchable arrivals, worker transfer and geometry bounds.

Use `/game/benchmarks/castle-east-visual.html` for an isolated model review. Its
flat context ground/roads, diagnostic route and lighting differ from gameplay.
Model measurements do not prove smooth FPS. Current facade/stair/gate evidence,
live entry/activity start-stop/resume, physical phones and multiplayer acceptance
remain open in the inventory and WF-023 / WF-024 / WF-002.

The final browser fixture loaded through the worker and was inspected in its
overview, frontage, parking-roof and route views, with no captured warnings or
errors. One isolated construction observation was **29.7 ms**, hydration
**3.4 ms**. The fixture road proxies include round joins; they are not a live
gameplay render. Evidence is ignored under `review-artifacts/castle-east-*`.
Local source only: no commit, push or deployment for this batch.

## Next bounded place

The separate **Geese Park / Accra Recreation and Leisure Park**, ACC-293, is now
an explicit Research record. The municipal commissioning notice establishes a
separate project, not its current parcel, operating facilities or visitor access.
Resolve those with dated views before implementing it; do not repurpose the
Asomdwe memorial as a leisure park.

ACC-293 now has a separate [bounded roadside implementation](geese-park.md).
Its current leisure parcel and facilities remain unverified; the memorial is
not reused as the Geese Park model.
