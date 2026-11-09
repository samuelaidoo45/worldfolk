# Osu Castle exterior — ACC-009

Implemented locally on 23 October 2026. **Partial historical reconstruction**, not
current photographic acceptance or permission to enter the real castle.

## Evidence and bounded scope

- [Ghana Tourism Authority, 19 April 2025](https://visitghana.com/christiansborg-osu-castle/): coastal fort, former government seat, museum project. This publication date does not date a photograph or establish today's opening arrangements.
- [Macabe5387 entrance photograph, captured 17 June 2017](https://commons.wikimedia.org/wiki/File:Fort_Christiansborg_-_entrance_in_2017.jpg): white ramparts, arched portal, plaque, narrow openings and clay roof. Red entrance stairs are visible, but their exact current alignment is unverified.
- [Fquasie, Osu Castle 1](https://commons.wikimedia.org/wiki/File:Osu_Castle_1.jpg): high white wing with arched awnings and lower tiled wings. Description says 5 June 2021; digitization metadata says 3 June. Exact capture is unknown.
- [Overhead context](https://www.google.com/maps/@5.5468,-0.18285,20z/data=!3m1!1e3), inspected 23 October: courtyard, coast and approach relationship. Capture date unavailable; copyright year is not capture evidence.

Exact provenance and rights are in [the reference register](reference-images.json).
All photographs were inspected as research; no third-party image pixels became
game textures. Current dated facade, portal, forecourt and access views remain
required. Concealed elevations, heights, roof slopes and decorative rhythm are
estimates, not surveyed measurements.

## Geographic ownership and model

Bounds: `[-0.1844, 5.5459, -0.1821, 5.54835]`. Retains legacy model ID
`osu-castle`, destination `g_-1828_55468` and model origin. Owns three native
building plates: `17553027`, `1114610650`, `1114610652`. Other neighbours, roads,
terrain and shoreline retain their native ownership. The small northern plate
`1261612764` is deliberately not attributed to the castle without evidence.

The replacement removes the four invented corner towers. It uses white stepped
walls, a higher western wing, arched recesses and awnings, an estimated closed
portal, lower clay-tiled wings and an open courtyard. Three native plates are
partitioned into six roof regions offline; the partitions cover each plate
exactly without filling its courtyard. Original procedural materials are reused.

Rebuild native data / roof partitions with:

```sh
node scripts/realism/build-osu-castle.mjs
```

## Playable exterior

Search Osu Castle, Christiansborg Castle or Fort Christiansborg. Arrival is on
the northern verge of Castle Drive; the short viewing walk connects the history
guide and photo activity and permits returning along the same route. Activities
use the existing E start/stop behavior. Two stable visitors stay on the verge.
Ambient sound uses the existing bounded surf/wind system.

All three walls have cached native collision shapes with `noDoor`. There is no
fabricated room, climbable portal stair or assertion of unrestricted real-world
public access. No new raised platform is introduced. The inner courtyard remains
a geometric hole but is not advertised as an accessible interior.

## Performance and acceptance

Static construction uses the existing landmark worker. Arched trim is flat
geometry, repeated materials are batched, clipping is offline, and there are no
new runtime lights, shadow passes or animation callbacks. At most six model draws
and fewer than 21,000 vertices are enforced for all three plates together
(currently **19,752 vertices / six draws**). This
is larger than the former single-plate generic model (9,555 vertices / four
draws); it also replaces two additional native plates. No global geometry or LOD
download budget is increased. The castle remains below the tall-building LOD
catalog threshold, so it adds no compressed LOD payload.

Focused tests cover exact roof/ownership/source hashes, the open courtyard,
search/aliases, actual walker collision and return route, visitor clearance,
worker transfer, finite geometry and draw bounds. The visual fixture is
`/game/benchmarks/osu-castle-visual.html`; its lighting and flat review ground do
not prove live-game appearance or FPS.

The final local browser fixture was inspected from the approach and overhead:
the courtyard is open and no warnings/errors were captured. The worker path
completed with a single observed construction time of 33.0 ms and hydration of
0.5 ms. This isolated observation is not a repeatable gameplay/phone benchmark.
The unchanged 45-static/two-human LOD bundle is **6,496,298 compressed bytes**.
`npm run check` passed all 126 smoke tests, `tests/render-lod-assets.test.mjs`
passed six asset checks, and `npm run build` passed.

Live start/stop/resume acceptance and physical phones remain unverified. Complete
[WF-023 / WF-024 and the phone benchmark](../roadmap.md) before claiming smooth
gameplay. Next evidence work is the current gate/stair/approach; broader Osu
street batches can continue without inventing those details.
