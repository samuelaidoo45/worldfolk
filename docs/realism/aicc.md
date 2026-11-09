# Accra International Conference Centre — ACC-019

**23 October 2026 · local, In progress / Partial.** First exterior pass on the
northern Independence precinct connection. This is the main conference-centre
building and a bounded viewing approach, not the adjacent Grand Arena, State
House, a complete compound or an event-admission/interior system.

## Reference and access record

- [IISD/ENB, Diego Noguera, 1 November 2022](https://enb.iisd.org/media/aicc-geo-week-2022-1nov2022-photo):
  dated original frontal photograph. Reviewed the pink/cream stepped massing,
  two vertical glazed towers and tiered roof lanterns, three stepped upper
  windows, entrance glazing/canopy, stairs and curved raised lawns with dark
  star-shaped planting. Temporary banners, fabric wraps, vehicles and event
  furniture are not treated as permanent architecture.
- [Google Maps place/photo view](https://www.google.com/maps/place/Accra+International+Conference+Centre/@5.5545602,-0.1930416,214m/data=!3m1!1e3!4m7!3m6!1s0xfdf90844f460279:0xb7114cec529d61a4!8m2!3d5.5545602!4d-0.1930416!10e5!16zL20vMGc4dmhj):
  Lukas Bartosch's oblique facade photograph was reviewed. The displayed capture
  month is **August 2025**; the photo label says October 2025. These dates are
  distinct. This was a photograph opened through Maps' imagery controls, not a
  traversed 360-degree street survey. It corroborates the entrance/tower motifs,
  lawn islands and side approach before the 2026 renovation.
- Undated overhead imagery at the same location establishes diagonal Castle Road
  alignment, main-building roof context, the separate Grand Arena and driveway
  loops. Capture date is unknown; the 2026 imagery attribution is not a date of
  capture. Native OSM contours and road coordinates remain authoritative for
  ownership, with photo-informed heights/details marked estimated.
- [Graphic Online, 27 March 2026](https://www.graphic.com.gh/news/general-news/accra-international-conference-centre-shut-down-for-renovation.html)
  reports the Ministry's temporary renovation closure.
  [GBC, 13 October 2026](https://www.gbcghanaonline.com/general/mahama-assemblies-of-god/2026/)
  subsequently reports a temporary reopening for the 14–16 October congress.
  Neither establishes unrestricted admission or completion of renovation on
  this implementation date. The game visit remains exterior-only; no false
  claim of continuous closure or general reopening is made.

Exact URLs, capture/publication distinctions, credits and rights are in the
[reference register](reference-images.json). Photographs are research only;
no source image pixels or new remote font/texture dependencies are shipped.

## Native scope and implementation

Native building **50828070** is the only claimed plate. Its stepped contour is
partitioned offline into the central volume, twin taller tower regions, wings
and open projecting portico. The full union matches the original contour.
Grand Arena and neighbouring buildings retain their own map geometry.
Heights, narrow roof partitions, side/rear treatment and detailed proportions
remain estimates. The native plate's canopy projection is rendered as an
open raised roof with four supports, not a solid block through the driveway.

The original model includes opaque dark glazing, restrained mullions, tiered
lanterns, stepped upper windows and twelve walkable front steps. Two sloping
lawn/star islands are bounded photo-informed estimates, clipped offline against
the native building and drive lanes, including round end/junction clearances.
No whole-compound lawn/paving mask is invented. A short estimated viewing strip
connects the canonical arrival and outdoor activities beside the native approach.

Search **Accra International Conference Centre**, **Accra International Conference
Center** or **AICC**. Arrival leads to an **88 m out-and-return** player walk,
with history and photo activities using the existing E start/explicit-stop flow.
The front steps share geometry/elevation data with client and server navigation:
a player can climb to 2.4 m and descend; the hall remains a closed obstacle.
No event crowd, office rooms or unverified open admission is added.

Eight cached local collision shapes cover the closed hall, planted islands,
canopy roof and posts. The driveway beneath the canopy remains open. Native
Castle Road is not replaced or blocked; no new traffic signals or parked actors
are introduced.

## Cost and local verification

| Measure | Result |
| --- | --- |
| Near geometry | 6,864 vertices / five batched draws |
| Authored medium | 3,294 vertices / five draws |
| Shipped distant model | 1,939 vertices / five draws / 11,443 gzip bytes |
| Worker-transfer buffers | 348,908 bytes near / 234,668 medium |
| Cached collision shapes | Eight |
| New NPCs / lights / shadow casters / animation callbacks | Zero |
| Complete distant catalog | 48 static + two human entries / 6,494,952 gzip bytes |

The package caps in `aicc-data.js` are 12,000 near / 3,500 authored medium
vertices, six draws, twelve colliders and 450,000 transfer bytes. The unchanged
global catalog gate is **6.5 MB**; this batch fits with only 5,048 bytes remaining.
Future additions must reclaim cost or fit that limit. Distant rendering drops
fine mullions and replaces individual stair treads with a matching endpoint
slope. The twin lanterns and drive-through canopy remain in the shipped asset.

All construction is static and worker-enabled; no new GPU context, render pass,
real-time light, shadow caster, animation loop or runtime survey/clipping is
added. A single isolated browser observation recorded **16.0 ms worker build**,
**2.2 ms packing**, **2.5 ms hydration**. These are fixture measurements, not
full-world startup or frame-time/phone acceptance.

Local gates: **141 smoke tests**, **eleven LOD checks**, production build,
documentation links and whitespace check pass. The focused place/LOD selection
passes **15 tests**: source hashes, native contour union, garden lane clearance,
actual out-and-return walking, arrival/activity lookup, canopy/post collision,
shared stair ascent/descent and closed hall, budgets, worker roundtrip and
shipped lantern/canopy identity. Browser front, stair/canopy, overview and distant
views are reviewed separately from gameplay. Fixture ground/roads/lighting are
isolated context.

Rebuild and review:

```sh
node scripts/realism/build-aicc.mjs
npm run assets:lods
node --test tests/aicc.test.mjs tests/render-lod-assets.test.mjs
```

The fixture is `/game/benchmarks/aicc-visual.html`. Ignored private review evidence
is under `review-artifacts/aicc-*`. Live visit/reload/multiplayer verification,
dated post-renovation facade/access details, measured dimensions and physical
phones remain open. WF-023 / WF-024 / WF-002 stay deferred. **Local only; no
stage, commit, push or deployment.** Next connected inventory work: State House
and the adjoining Castle Road frontage after reference verification.

Subsequent local catalog update: [ACC-018](state-house.md) adds State House /
Parliament and lossless repacking. The table above records this AICC batch's
original measurements, not the latest whole-catalog byte count.
