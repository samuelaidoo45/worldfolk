# Selected supermarket road-facing paving

Latest continuation: [connected apron, 9 November 2026](valco-connected-apron.md). Earlier checkpoint dimensions and resource counts below are historical snapshots; the connected selected paving now totals 225.54 m².

9 November 2026 · Osu OSU-01 · ACC-287 · native road 514454853.

**Implemented and locally verified, historical estimated construction.** Checkpoint: `osu-01-valco-roadside-paving-local-verified`. This batch does not complete the forecourt, public-road network, whole property or Osu.

## Source and work extent

[Construction source](valco-roadside-paving-source.json), [finite observations](valco-finite-kerb-source.json) and [conditional correspondence review](valco-finite-kerb-review.json) retain exact URLs, image hashes, separate camera origins/native frames, August 2024 capture month, unknown publication/upload dates, 8 November reference inspection and 9 November construction review. Credit: Google Street View. Research-only source pixels are excluded from runtime; no imagery licence is inferred.

The work frame follows only the 5.59 m common longitudinal review span, inset 0.40 m at each end and 0.50 m into the visible paved forecourt, with a selected 4 m depth. These are conservative work-coverage choices, not measurements of a full paving boundary. The retained road width is a game estimate, not a surveyed 9 m. Offline clipping against native structures, existing authored surfaces/inner paving and all retained local road strips reduces 19.16 m² to 9.67 m². It omits 9.50 m² conflicting with the game carriageway. Twenty independent edge samples keep at least 0.32 m road clearance. No native contour, road width or source ID is shifted to force a match.

The surface retains game floor 0 and a 0.017 m rendering offset; that offset is not surveyed grade or a walkable platform. The kerb/road vertical datum, raised edge, grate placement and drain slope are still held. No averaged edge polygon or unsupported infinite-line extension is activated. A 9 November search for `"CLOGSAG" "supermarket" "2026" photos Accra` did not establish a newer dated exterior capture; crawl dates and copyright years do not certify present conditions.

## Rendering and access

The new original tile surface reuses the existing local atlas and material batch. UV scale samples that atlas at the retained approximate paver density. Packed distance policy stays texture free. There is no new light, texture allocation, shadow pass, frame callback, collider, height field or public/private admission. The existing 112.93 m² inner paving, six rises, landing, persistent exterior photo activity and finite utility fixture are preserved.

Native 878693900 keeps its observed faces 0/3, closed body, roof, solar arrays and collision. Unobserved faces 1/2 now retain neutral paint in place of invented window strips/fascia. The new ground uses four near vertices; removing sixteen unsupported vertices makes the package twelve vertices smaller. This is an evidence correction within unchanged budgets, not a broader engine optimization.

Near: 34,514 vertices /18 draws. Packed: 19,903 /17. Connected near plus 936 reserved: 499,987 /500,000. Static/human gzip: 6,499,438 /6,500,000 bytes, 142 bytes below the previous package. The other 66 near models and204 packed files remain identical. No acceptance gate was raised.

## Verification

23 focused checks, 686 connected checks, 838 smoke checks and the production build pass. Tests cover pinned historical extent, native/older-ground exclusion, real walking across/returning with authoritative floor validation, actual near and shipped ground rays, retained original atlas texels, porch access and existing geometry contracts. All 144 public arrival results are unchanged. Block, area and frontage inputs/outputs reproduce. All 14,784 public files /231,454,115 bytes match the built bundle exactly.

Four built Chrome views (near paving, forced packed paving, retained utility/street context and shop entrance) use worker construction and report no recorded errors/warnings. Fixture lighting and forced LOD are distinct from gameplay. Proof is retained privately in `.cache/city-valco-roadside-paving-review/`. No new full browser playthrough, FPS or physical-phone acceptance is claimed. No account/database schema or saved life was modified; existing activity IDs/elevation rules stay unchanged.

```sh
node scripts/realism/build-valco-roadside-paving.mjs --verify
node --test tests/valco-roadside-paving.test.mjs tests/valco-main-forecourt.test.mjs tests/trade-west-properties.test.mjs tests/trade-drive-small-annex.test.mjs
npm run city:block -- build
npm run city:block -- verify
npm run check
npm run build
```

The durable stage follows the finite source audit. It acquires its own lease standalone or validates its parent production lease. Inputs include pinned research captures, native roads, retained structures/surfaces and the original inner paving. Outputs are generated, not hand-edited.

## Next construction

Continue Osu/OSU-01 with the remaining continuous supermarket paved apron and its connection to the main porch, using overlapping dated frames and native exclusions. The 9.67 m² road-facing piece is selected coverage only; do not treat its cut as an exact material boundary or complete forecourt. Reconcile retained road/kerb alignment and shared vertical datum before building the raised kerb/drains; retain 32 cm game-road clearance. Preserve the 112.93 m² inner paving, walkable porch, persistent photo stop, utility collision and both tree/native-wing holds. Seek recent dated corroboration; August 2024 is historical. Finish adjoining public surfaces, full perimeter/rear, Starlets fixtures, civic/coastal structures, environment and everyday life before another Osu batch/locality. Keep unchanged resource gates and accepted-count gaps; no release.
