# Main supermarket porch construction

8 November 2026 · Osu / OSU-01 · ACC-287 · native 1762890730 and 1762890722.

**Implemented and locally verified; historical estimated exterior.** Checkpoint: `osu-01-valco-main-porch-local-verified`. The main shop now has a recessed closed body/roof, low hipped canopy, four blue supports, closed glazing, original CLOGSAG WELFARE SHOP lettering and six walkable exterior rises. This does not certify current conditions, surveyed dimensions, private admission or whole-property/Osu completion. Terrain remains disabled.

## References and relative registration

The [source record](valco-supermarket-porch-source.json) pins exact panorama URLs, source-byte SHA-256, viewport witnesses, credit and research-only rights. November 2018 Daniel Apaloo imagery is corroborated by distinct January 2016 and August 2024 Street View origins. Capture, publication, upload and review dates are separate; publication/upload remain unknown where unavailable. Review date is 8 November 2026. The 11 April 2025 aerial remains historical context with 8.47 m provider positional accuracy. No source pixels are shipped as textures and none of these captures establishes current 2026 appearance.

The saved wide frame is 1728×902. The earlier private calculation assuming 958 px height is rejected. The builder checks dimensions and viewport witnesses. With an estimated 75° vertical field of view, three relative/native corners fit camera position/yaw: a 2.457 m provider-position correction and −0.179° yaw correction. An independent native annex corner, held out of fitting, differs by 0.290 px. Exact fitted-control agreement is expected with three unknowns; it is not survey evidence. Absolute accuracy is unknown.

All 27 ±2 px corner-selection cases remain bounded, with maximum estimated camera displacement 0.342 m. This expresses selection sensitivity only, excluding provider, lens, contour, reference-age and semantic uncertainty.

Three foreground supports now have observed counterparts in independent 2016, 2018 and 2024 frames. Their maximum relative multi-ray residual is 0.1375 m; this is internal fit consistency, not absolute accuracy. Door/window frames remain separate. The fourth support follows the photographed four-support rhythm and an estimated 2.4 m extrapolation; its independent counterpart is unresolved.

## Selected construction and retained alternative

The estimated visible entrance edge is 12.92 m wide. Both wall-attachment and eave interpretations remain reproducible offline. They remove 38.95 m² and 63.66 m² of the old opaque body respectively, a 24.70 m² difference. Three support positions lie under the wall-attachment canopy; the eave alternative places them 1.22–1.51 m beyond it. This relative evidence supports selecting the wall-attachment estimate for local construction without accepting surveyed/current fidelity.

The runtime stores unchanged raw native records separately from clipped body and collision parts. Stable native IDs remain; the historical authored supplement stays explicitly labelled. It cuts the recessed porch from the opaque room, closes the upper-roof edges and retains vertical roof-level steps and contour holes. Existing northern/eastern facades, the independent phone container, white annex and its steps remain intact.

The landing is estimated at 1.8 m deep and 0.9 m above the existing game datum. Five 0.3 m tread strips connect six 0.15 m rises; flared side profiles, back and base close the stair solid. Thirty indexed corners preserve the solid, coalescing only exactly collinear coplanar bottom vertices. Four blue supports meet the landing. The low roof has an estimated 0.65 m hip run, 3.10 m rear /2.88 m front heights, separate underside and fascias. Closed glazed doors/windows do not grant entry to the room. All unmeasured dimensions remain estimates.

Upper-roof corners share indices only within flat face directions. Near-exact coordinate keys and canonical unit normals retain thin caps and creases. Original local atlas extensions preserve prior north-sign pixels and distinguish the six risers without another draw, light or shadow pass. The original global atlases remain unchanged; the distant model retains the established colour-baked policy.

## Playable access and persistence

The visible landing and five tread polygons are also the shared client/server floor definition. Walker tests climb and descend every rise; rays check actual near and shipped geometry, floor heights, closed room, post bases and canopy clearance. Forged raised positions and driving height transitions remain rejected.

A narrowly scoped recovery handles old ground-level saves newly overlapped by these stairs. The ground recovery search now tests precinct collision explicitly at height zero; a regression had allowed it to return a newly occupied tread. Valid raised positions are retained. A disposable signed-in D1 test walks every rise, logs out/in on the 0.9 m landing, rejects a forged floor, recovers an old ground save and returns to ground while retaining money, MoMo balance and inventory. No saved developer or production account/database was reset.

## Resource and preservation checks

| Measure | Result | Existing limit |
| --- | ---: | ---: |
| West-south near | 34,517 vertices /18 draws | 18 draws |
| West-south distant | 19,910 vertices /17 draws | 17 draws |
| Connected near plus held signal | 499,054 +936 =499,990 vertices | 500,000 |
| Static/human gzip | 6,499,302 bytes | 6,500,000 |

Only 10 vertices and 698 compressed bytes remain. No limit was raised. A package-local lossless attribute-block arrangement reduces transfer overhead; decoded positions, normals, colours, indices and triangle order are checked exactly. The other 66 near models, 204 packed files and all 144 public arrival rows remain identical. No released URL or geography version changed.

660 connected tests, 838 smoke checks and 8 disposable signed-in D1 tests pass. Production build passes; all 14,780 public files /231,443,090 bytes match the built copy exactly. Block, area and frontage receipts are checked independently. Built Chrome front, side and packed views render with no recorded errors; the side view visibly separates six risers. These isolated fixture views and synthetic API checks are not an uninterrupted signed-in browser playthrough, FPS certification or physical-phone acceptance. No release was made.

## Reproduce and continue

From the project root:

```sh
node scripts/realism/build-valco-supermarket-porch.mjs --verify
node --test tests/panorama-resection.test.mjs tests/valco-supermarket-porch.test.mjs tests/porch-solid.test.mjs tests/valco-supermarket-porch-runtime.test.mjs
npm run city:block -- verify
npm run check
```

The porch builder acquires the production lease when run standalone. Block builds call its validated parent-lease stage before the main runtime and distant asset stages. It requires pinned captures and main preparation; changed/missing bytes fail. Ignored preparation lives in `.cache/city-valco-main-porch/`; the [receipt](valco-supermarket-porch-preparation.json) and [runtime receipt](valco-supermarket-main-runtime-review.json) pin inputs/outputs. The runtime receipt reports assembly, while production state records the subsequent access/collision/save tests; neither marks current appearance accepted.

Next: register the actual forecourt paving/ground edges and PWD entrance tree 1762890744, then connect the northern road/drain/kerb details and finish the remaining perimeter/rear and civic/coastal environment/life. Seek current dated corroboration. Retain the estimated fourth support and hidden details as gaps, public/private boundaries, disabled DEM and existing budgets. The Osu boundary/denominator, complete connected browser visit and phone acceptance remain open. Stay in OSU-01.

Later inner paving integration: [main forecourt construction](valco-main-forecourt.md). Its current metrics supersede the earlier porch-only budget above; the complete outer forecourt and PWD tree remain open.

Later local infrastructure: [roadside utility shaft and sign](valco-roadside-utility.md) adds finite roadside collision and supersedes the package resource totals above. Earlier surface/porch verification remains historical; current condition and full-property acceptance are open.
