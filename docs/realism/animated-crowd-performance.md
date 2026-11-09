# Animated crowd batching — 24 October 2026

WF-021, local implementation. This improves the two existing public/large venue
crowd controllers. It does not add people, change admission or geography, certify
real interiors, accept phone performance or deploy a release.

## Cause and repair

The 22-person loading-character regression used396 draws: tagging the roots as
humans bypassed the old rigid-instance path. Loaded skinned characters also kept
separate draw submissions. Simply flattening those models would freeze their
weighted poses and break asynchronous upgrades.

`animated-crowd.js` retains every original root, skeleton, activity API and
per-person clothing colour. Authored fallback parts use rigid instances; authored
civilian geometry uses instanced skinning with bounded float-texture palettes.
The existing material groups, texture/normal maps, skin weights and geometry
remain. Shared contact-shadow and phone geometry replace redundant per-person
allocations. Independent joints, world transforms, visibility and clothing stay
independent. The same transforms drive visible and shadow passes.

Only the two declared model layouts opt in. Unrecognized/morph/oversized rigs and
legacy WebGL renderers retain their original meshes. Pending model replacements
render normally behind the existing entry cover; after preparation settles the
crowd batches once. Replacements/LOD geometry changes rebuild owned batches.
Pose, visibility and colour changes do not rebuild geometry. Source mesh render
layers are restored on release, and original skeleton GPU textures are released
when hidden. Bones and CPU matrices remain. Identical bone/inverse bindings
within one person share a single skeleton update; no poses are shared between
people.

Limits:128 model roots,128 bones per rig,64 batches and4 MiB palette storage.
Unsupported layouts remain visible through the original renderer, without an
allocation/rebuild loop. Per-frame updates use cached parts/bone views, rather
than scene traversals or creating typed-array views. Hidden instances are
compacted out. Disposal releases instance buffers, palettes, geometry and shader
materials without disposing shared model/texture assets. No new game canvas,
light, shadow pass, remote asset, actor or account/database mutation is added.

The implementation uses the shipped Three.js revision160 interfaces, inspected
locally. API background: [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html),
[SkinnedMesh](https://threejs.org/docs/pages/SkinnedMesh.html) and
[Material](https://threejs.org/docs/pages/Material.html). No engine dependency
upgrade follows from current online documentation.

## Actual GPU comparison

Synthetic fixture:22 local male/female character rigs on one floor, fixed camera,
1728×958 CSS pixels, reported DPR2 (renderer cap1.5), desktop Chrome156. No accounts
or saved lives. Both paths retain382,054 triangles, including the floor.

| Metric | Original | Batched |
| --- | ---: | ---: |
| Colour-pass scene draws |177|16|
| Reported resident textures after switching |102|22|
| Geometry objects after switching |10|19|
| Crowd palette storage |0|720,896 bytes|
| Skeleton updates per crowd frame |88 separate rig objects|22 independent people|
| Shader failures in accepted captures |0|0|

Fixed-pose images match closely:147 of1,291,384 compared scene pixels differ
by more than2 channel levels; mean absolute channel difference0.00119/255,
maximum10/255. The comparison excludes the diagnostic
panel, not scene objects. CPU tests separately compare sampled weighted body
vertices with palette/instance results under transformed parents, to1e-4 m.
The first GPU attempt failed from duplicate shader attribute declarations; that
attempt is retained as rejected evidence and was corrected before acceptance.

One uninterrupted paired180-frame warm sample after30 warm-up frames per path:

| Metric, ms | Original | Batched |
| --- | ---: | ---: |
| Frame interval median |8.3|8.3|
| Frame interval p95 |9.1|9.3|
| Frame interval maximum |16.7|17.3|
| CPU animation/update/render submission median |6.0|4.2|
| CPU submission p95 |9.2|9.7|
| CPU submission maximum |10.9|15.7|

Draws and typical submission work improve; this sample does **not** prove a
better frame-time tail. An earlier unpooled sample also had a32.6 ms frame /38 ms
submission spike. No cold-vs-warm or device-wide FPS claim is made.

Final-build diagnostic switching cost32.8 ms and its first batched submission
92.8 ms after an original path first submission242.6 ms. These are sequential,
different shader variants, not a controlled cold-start comparison. Startup
construction/compilation is still a concrete priority, kept behind preparation.

Directional shadow rendering and a deliberate actual WebGL loss/restore complete
without shader failures in the synthetic fixture. Disposal leaves only the floor
geometry, zero crowd palette bytes and no crowd batches. Shared material inputs
remain resident. Point-light shadow, every integrated venue/activity and physical
phones still need acceptance; these figures do not describe the full city.

## Verification and reproduction

- Original WF-021 test passes without changing its `<20` budget or assertion.
- New tests cover rigid fallback matrices/joints, pending swaps, real weighted
  poses, parent transforms, private clothing colours, hidden actors, LOD changes,
  resource cleanup, unsupported/capped layouts and legacy WebGL fallback.
- All318 smoke checks,72 focused checks, production build, docs/file safety
  and whitespace pass. All14 final-built room variants pass uninterrupted with
  zero shader failures. Seven served files match source hashes and require
  revalidation on the local3002 preview. No existing database was reset.
- Current commands/results and final-built venue capture are maintained in
  [production state](city-production-state.json). Broader historical suite counts
  elsewhere are dated baselines, not a fresh full-suite run.

```sh
node --test tests/animated-crowd.test.mjs tests/human-character.test.mjs tests/venue-scenes.test.mjs tests/graphics-quality.test.mjs
npm run check
npm run build
npm run start -- --port 3002
```

Open `/game/benchmarks/animated-crowd.html`. Compare fixed poses first, then run
paired timing with the tab visible; a hidden tab invalidates the timing run.
Shadow/context controls are synthetic diagnostics. Close the tab after capture
to release its GPU context. `/game/benchmarks/interior-visual.html` checks the
existing14 room variants separately. The game and static modules must use the
same built source and no-cache/revalidation policy.

Ignored review evidence includes `crowd-{before,after,comparison}-20261024.*`,
`crowd-pixel-comparison-20261024.json`, shadow/context/disposal records and the
final-build first-submission records under `review-artifacts/`. These are local
captures, not published player telemetry or surveyed-world acceptance.
