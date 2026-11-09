# Asomdwe memorial garden approach — OSU-01 / ACC-013

**24 October 2026 · local construction pass; whole park and Osu remain Partial.**

This closes a visible component gap in the existing memorial approach while
remaining in the active Osu precinct. No additional town, building ownership,
park boundary or private interior is introduced.

## Current visual reference

The [Presidency's 24 July 2026 ceremony article](https://presidency.gov.gh/integrity-and-service-should-be-our-greatest-tribute-to-mills-president-mahama/)
and its [front-approach photograph](https://presidency.gov.gh/wp-content/uploads/2026/07/PHOTO-2026-07-24-17-59-44-4.jpg)
were rechecked on 24 October. The original image was viewed directly in Chrome.
It shows bulbous/fluted terracotta urns, pale flared collars, tiered planted
crowns, broad white approach edging and black markers with inclined faces.
The article/event is dated July 2026; independent image EXIF capture metadata
has not been established. See reference `asomdwe-presidency-2026` in the
[register](reference-images.json).

The existing estimated frame, object positions, garden layout and overall
dimensions remain estimates. One frontal photograph cannot verify every hidden
side or a complete garden survey. The ceremony carpet, temporary tents, wreaths
and event participants are not permanent scenery. Reference pixels are not
redistributed or used as textures.

## Construction

- Eight tapered placeholders become curved, fluted urns with a narrow foot,
  rounded body and flared pale collar. Two original 64×64 material maps provide
  clay/weathering and irregular leaf detail; each is shared rather than repeated
  per object. Existing distant urn silhouettes retain their simplified profile.
- Sixteen flattened planted crowns and eight short stems replace the pointed
  leaf triangles. Their pruned shape follows the visible view; species are not
  asserted.
- Eight dedication markers have a single solid inclined profile, replacing a
  box and detached tilted cap. Unreadable inscriptions remain blank.
- Two continuous 44 m white approach shoulders flank the existing 7 m tiled
  route. Each estimated 1 m wide /0.18 m high top is generated from the same
  navigation record used by the pedestrian solver and server elevation checks.
  These are white walk edges, not invented drainage channels.

Native park/terrace/garden contours, arrival, stair layout, public game-route
gaps, reflection seats, existing people and player-controlled activities remain
intact. Urn collision bounds now contain both their collar and planted crown.
This game route does not guarantee real-world admission.

## Verification and bounds

Focused checks exercise the actual walker across each raised shoulder and
along the original approach/stair/return route. They check finite geometry,
outward normals, urn/marker containment, native ownership and prepared-source
hashes. Existing package and connected-precinct limits are unchanged.

The near park has 30,759 vertices /13 batched model draws in the offline cost
check (30,763 /14 with the browser-generated existing bust sign). The connected
Castle/civic cohort is 499,918 vertices under its 500,000 gate. No new animation
callback, GPU light, shadow pass, NPC or external texture request is added.
These are construction bounds, not a performance-optimization or FPS claim.

The review fixture is
[/game/benchmarks/asomdwe-garden-visual.html](../../public/game/benchmarks/asomdwe-garden-visual.html),
with approach, urn and dedication-marker views. It reports main-thread fixture
construction honestly; its lighting and camera differ from gameplay. Local
screenshots are retained under ignored `review-artifacts/asom-garden-*`.

Rebuild affected generated data in order:

```sh
node scripts/realism/build-castle-asomdwe-layout.mjs
node scripts/realism/build-geese-frontage.mjs
npm run assets:lods
node --test tests/castle-asomdwe.test.mjs tests/geese-frontage.test.mjs tests/render-lod-assets.test.mjs
```

The Geese frontage references the shared Castle source record; rebuilding its
provenance does not add or relocate a Geese structure.

## Remaining construction

Stay in OSU-01. Inventory and reconstruct the remaining ordinary civic/Finance
Drive roadside frontages, walls, gates, footpaths, drains and actual ground
surfaces from current views. Whole-garden placement/access, finer memorial
likeness/motifs, surrounding facade evidence and the complete area denominator
remain open. Dedicated performance/device optimization remains deferred under
the construction-first priority.
