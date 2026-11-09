# Supermarket finite kerb preparation

8 November 2026 · Osu OSU-01 · ACC-287 · roadside native 514454853.

**Prepared historical correspondence; no runtime activation.** The last live construction checkpoint remains the roadside utility. Full property, road network, current condition and Osu acceptance remain open.

## Evidence and limits

[Source observations](valco-finite-kerb-source.json) retain exact source URLs, SHA-256 pins, native frame sizes, August 2024 capture month, unknown publication/upload dates, 8 November 2026 review and Google Street View research-only rights. No source pixels are runtime textures. The new east-origin view was panned clockwise to 270° through Street View; its 1728×1080 frame is independently recorded, never rescaled from the earlier 902/958px frames. Rotating a panorama does not add a fourth camera origin.

Two different grate centres match three origins. Relative ray residuals are 0.0624 m and 0.0072 m; neither means centimetre absolute accuracy. The [generated review](valco-finite-kerb-review.json) records each control, projected finite observation interval and every camera's edge independently. The common conditional span is 5.5912 m, with maximum cross-view separation 0.3114 m under the estimated pole-base plane. Estimated pixel picks, FOV, camera levels, road grade and absolute datum remain unresolved. Earlier foreground grates were different objects: pairing them wrongly gives a seemingly intersecting horizontal point but impossible relative height. That match is explicitly rejected.

The helper clips to the intersection of observed intervals and the requested construction scope. It never bridges an unseen gap or produces an averaged paving polygon. Collinear disjoint segments remain unsupported. Horizontal projection agreement is not permission to assign road height, raise the kerb, paint a whole forecourt or certify current conditions. All runtime-activation flags remain false.

## Reproduce

Ignored research captures are required; they are neither downloaded implicitly nor distributed with the game.

```sh
node scripts/realism/audit-valco-finite-kerb.mjs
node scripts/realism/audit-valco-finite-kerb.mjs --verify
node --test tests/panorama-finite-ground.test.mjs tests/panorama-ground.test.mjs tests/street-sightline.test.mjs tests/valco-outer-forecourt.test.mjs
npm run city:block -- build
npm run city:block -- verify
```

Seven new and 16 existing focused checks pass. The connected block suite passes 682 checks; the general suite passes 838 smoke checks. Block, area and frontage receipts reproduce, and all 14,783 public files / 231,452,660 bytes still match the previous built output exactly. The new block stage validates its parent production lease and fingerprints its inputs/output. This build-time-only preparation adds no runtime vertices, draws, textures, lights or callbacks; the previous public asset build remains the runtime reference. A new production build or gameplay/FPS claim is not implied.

## Next construction

Continue Osu/OSU-01 from the prepared 5.59 m historical finite supermarket kerb overlap (valco-finite-kerb-review.json). Build a selected flat paving extension only inside the common observed ranges, clipped against existing paving, native bodies and public roads, at the retained shared game floor; its scope cut is not an exact material boundary. Fund this detail by replacing unsupported hidden local facade estimates within unchanged budgets. Resolve the road/kerb/forecourt vertical datum before raising the edge or assigning a road height; do not extrapolate the remaining frontage. Preserve the 112.93 m² inner paving, walkable porch, persistent photo stop and utility collision. Seek recent dated corroboration; historical registration is not current acceptance. Both tree holds, full perimeter/rear, Starlets fixtures and remaining civic/coastal structures, environment and life remain open. Finish Osu before another area; no release.

## 9 November surface-only continuation

The [selected road-facing paving](valco-roadside-paving.md) now covers 9.67 m² within the supported span, at the unchanged game floor and outside retained roads. The exact kerb, drain grade and full paving extent remain held; this does not activate the conditional edge/height audit or finish the forecourt.
