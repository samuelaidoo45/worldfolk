# Rebuild the self-hosted Accra map

Runtime maps, glyphs, search and route data are static assets on this site's own
Cloudflare deployment. No public OSM tile, Nominatim or routing servers are used.
The active `accra-v1` extract covers [-0.40, 5.40, 0.12, 5.83]. A larger
29-district candidate is prepared separately; it is **not activated**. See the
[regional summary](../../docs/realism/regional-map-candidate-summary.json) and
[bundle record](../../docs/realism/regional-map-bundle-summary.json).

## Prepare an immutable candidate

1. Use the exact dated URL and checksum in
   [`map-source-candidate.json`](../../docs/realism/map-source-candidate.json).
   Verify the downloaded PBF against that pin; do not substitute a mutable
   `ghana-latest` snapshot while retaining the old pin.
2. Create a build-only Python virtual environment with
   `osmium==4.3.1 shapely==2.2.0`. Inspect `extract.py --help` for explicit regional
   boundaries and connector/offshore context options. The current extraction
   recipe and source hashes are recorded with the candidate. Pass `--source-pin`
   and `--legacy-manifest public/maps/accra-v1/manifest.json` to retain old
   support geography from the fresh PBF. Legacy support stays outside regional
   completion accounting. Never overwrite an existing candidate.
3. Keep the raw candidate's `layers.json`, `graph.json`, `places.json` and
   `source.json` unchanged. Build into a **new** directory:

   ```sh
   node --max-old-space-size=768 scripts/maps/build-tiles.mjs \
     --input .cache/city-production/accra-20261022-retained-candidate \
     --out .cache/city-production/bundles/accra-20261022-v3 \
     --source-pin docs/realism/map-source-candidate.json
   ```

   An existing output is refused. Choose a new version for a changed recipe.
   The builder streams lossless source archives (50,000 features per chunk),
   indexes at most 10,000 features per batch and spools tile fragments to disk.
   It compacts/packs a private graph copy and generates street search. Do not
   compact the original audit graph or run the old no-argument helper commands.
4. Verify every asset against `integrity.json` and its hash in `manifest.json`.
   Run `node --test tests/map-bundle.test.mjs` plus the regional extraction and
   ownership checks. The build validates source hashes again before atomically
   renaming a complete staging directory into the final immutable prefix.
5. Font preparation is separate; review its inputs before using `fetch-fonts.mjs`.
   This builder does not download glyphs, overwrite vendor libraries, activate
   map URLs, create a hosting service or deploy anything.

An exclusive `.lock` protects each output. A killed process may leave a lock and
private staging directory. Verify that the specific owning job has terminated
before removing its own leftovers; a timeout or old timestamp is not proof.

The 24 October retained-coverage v3 build produced 10,855 tiles / 171,227,713 tile bytes with
a Node peak RSS of 604,913,664 bytes under a 768 MB heap cap. This is an offline
build measurement, excludes Python child peak memory, and is not gameplay FPS.
The prior whole-source indexing attempt exhausted a 4 GB heap. Configured tile
and asset budgets are project guards, not a statement of provider account limits.

## Activation is a separate migration

The PBF, raw intermediate layers and tools are build-time only. Use a new asset
prefix and update client `config.js`, server graph paths and region validation
together. `_headers` caches map data; reusing an immutable URL with changed bytes
is unsafe. Require the native edge/coast witness (see the [pipeline](../../docs/realism/city-production.md)),
authored ownership/T3 missing-cover
reconciliation, saved-life compatibility, official district/locality review and
playable/device acceptance before activation. Keep the current map and saved
lives unchanged while these gates remain open.

The source layers use a small documented schema aligned with the game's existing
road/building consumers. `building.height` comes from OSM height/levels, with a
4.5m default when unrecorded. Facades/interiors remain procedural game assets,
not photographic surveys. Road speed defaults and missing OSM access/turn tags
are approximations; the routing engine is for gameplay, not real navigation.
Node-via restrictions, road access, walking exclusions and one-way driving are
supported. Conditional and via-way turn restrictions are not supported yet.

Client routes run in a Web Worker using A* so pathfinding does not block drawing.
Public transport routes are recomputed server-side from the same graph; the
client cannot submit a fake path. No straight-line fallback passes through walls.
Search reads the complete place and named-street indexes locally, with paginated results.
Only locations in the extract exist. City-home exploration validates the selected
place and its name against these same indexes on the server before moving the
player to a walkable arrival point. Existing homes, inventory and balances persist.

Verified place logos are stored in `public/game/logos/`; `sources.json` records
the original official page and asset URL. `place-logo-catalog.js` matches exact
mapped names to those assets. Locations without a verified logo use category
icons. Add actual source artwork and a verified name mapping when expanding it.

Satellite is off by default. To add imagery you have rights to distribute, set
`ACCRALIFE_CONFIG.imagery = {tiles:["https://your-domain/{z}/{x}/{y}.jpg"],
attribution:"Provider attribution",maxzoom:19}`. The optional layer never uses a
Mapbox token. OpenStreetMap does not include aerial imagery.

For larger regions, move the versioned tile prefix to an owned CDN or R2 custom
domain with CORS, or build PMTiles and use its Range-request protocol. Regional
static tiles avoid introducing a tile API, server VM or R2 billing setup for the
current Accra region. Before million-player launch, separately load-test the
multiplayer database, live presence and ride computations; migration removes
Mapbox map usage charges, not all hosting costs.

## Accra rendering references (11 October 2026)

Visual review used Google Maps satellite imagery around Osu (5.556, -0.182)
and Oxford Street photographs as references only; no imagery was copied into
our tiles or textures. Mapped footprints/heights and explicit material/surface
tags take precedence. Unclassified land remains neutral instead of being
misrepresented as paved yards or grass. The next extraction retains land
`surface` and `building:material` tags; existing tiles retain their original
data and coverage. No claim of a photographic or surveyed building replica.

- Reference: https://www.google.com/maps/@5.556,-0.182,17z/data=!3m1!1e3
- Street photos: https://commons.wikimedia.org/wiki/Category:Oxford_Street_(Osu)
- Camera reference: https://www.rockstargames.com/newswire/article/25o2411812oa29/rockstar-game-tips-playing-with-perspective-in-gtav

Roadside food stalls, district-generated palm rows, umbrellas and benches are
not generated. Market interiors remain themed playable spaces. Sparse road
lighting, traffic signals, MoMo game services and ad billboards are gameplay
objects, not surveyed real-world objects. Camera defaults to third person with
speed pullback, smoothed motion and building obstruction checks; K cycles views.

### Landmark and venue pass (11 October 2026)

The named profiles in `public/game/landmark-profiles.js` use photographed identifying features while retaining mapped footprints: Accra Mall's stone/metal curved roof treatment, Balme Library's cream walls, red roof and clock tower, Legon's white/terracotta palette, Holy Trinity's brick tower, and the National Mosque's tiered domes and four minarets. Independence Square's playable area adds its inscriptions and spectator stands; Labadi has a shore programme and surf sound. These are procedural artistic reconstructions, not photographic scans, surveyed interiors or a claim of exact replicas of every building. No third-party photographs are bundled as textures.

Visual/reference sources consulted:
- https://www.accramall.com/accra-mall-about (mall use and facilities)
- https://commons.wikimedia.org/wiki/File:Balme_Library.JPG (clock tower, roof and facade reference)
- https://www.ug.edu.gh/music/about/facilities (Legon architectural context)
- https://visitghana.com/independence-square/ (distinguishes Black Star Gate from Independence Arch; spectator stands)
- https://mosqpedia.org/masajid/ghana-national-mosque/ (mosque silhouette photograph)
- https://www.lonelyplanet.com/points-of-interest/holy-trinity-cathedral/1350595 (cathedral exterior photograph)
- https://visitghana.com/venue/labadi-beach/ (beach location)

Church sermons, mosque community teaching and school/university lessons are original fictional English scripts, spoken with the browser's speech synthesis when available. They do not impersonate real clergy or institutions. Captions work without speech support. Nightclub music is synthesized original instrumental audio. Sound follows the player's sound setting and stops on exit, mute or backgrounding. NPC congregation, learners, teachers and dancers have purpose-specific poses; other venue visitors still walk normally.
