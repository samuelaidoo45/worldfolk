# Staged interior startup — 24 October 2026

WF-001 / WF-024, local implementation. Preparation now runs before completed
room frames count toward entry. No deployment, geography, architectural model,
activity, camera selection, saved life or admission rule changes.

## Pipeline

1. Observe existing actor roots and up to64 declared preparation groups once.
   Wait for the existing character/PBR loads and crowd replacements, including
   hidden cohort members. Asset failures hold entry; they are not accepted as
   finished graphics. Keep original model roots and poses.
2. Build a crowd batch per update. Keep its original source meshes available
   until the complete replacement is published. Cancel unfinished construction
   on disposal. The existing128-character /128-bone /64-batch /4 MiB palette
   ceilings remain. No geometry reduction or invented people.
3. Plan at most4,096 meshes /2,048 preparation jobs. Upload existing textures and
   bone palettes, submit colour/shadow shader variants with the actual room's
   lighting/environment, and poll/finalize completed programs on room frames.
   Compiler-only views never reparent live scene objects or clone their GPU
   geometry/instance buffers.
4. Limit each pump to four actions and stop after an action reaches a2 ms soft
   allowance. This is **not a hard2 ms frame guarantee**: a single driver upload,
   reflection conversion or finalization can exceed it. Do not combine further
   actions after an overrun. Begin the full draw on a later frame.
5. Require two completed outer room renders after preparation; reflection-map
   recursion cannot count. An explicit preparation notification immediately
   activates the opaque loading/input gate for a late rebuild, bypassing the
   ordinary status-poll interval. Launcher escape remains available.

The steady path avoids preparation plans/uploads/compilation and graph surveys.
It checks cached actor/group state and environment identity, then renders with
ordinary animation. Clothing changes, rests, seating, poses and positions retain
their existing owners. Floor/area visibility continues to control NPC instances.
Crowd batching now also covers generic residents and the existing Accra Mall,
Airport View, City Galleria, Lancaster, Marina, Oak Plaza, Regus and Villa
Monticello NPC cohorts; player controls remain separate.

## Renderer contract and cancellation

The shipped Three.js revision160 `compileAsync()` submits through `compile()`
and checks `renderer.properties.get(material).currentProgram.isReady()` with
scheduled polling. The local adapter uses the same vendored readiness/uniform
interfaces but owns frame-based polling; there are **no preparation timers or
pending callback promises** that can outlive disposed materials. Missing program
interfaces, errors or resource limits hold entry. An engine upgrade must verify
this adapter against its new program/cache lifecycle.

Context generation and crowd revision changes invalidate plans. Closing cancels
queues and releases preparation-owned shadow materials. Original scene/material
ownership is unchanged. Existing renderer health catches failed shader links
before admission. Texture data and diagnostics stay local; no player records,
shader sources or URLs enter the preparation counters.

The renderer/extension background is documented by
[Three.js](https://threejs.org/docs/pages/WebGLRenderer.html) and the
[Khronos KHR extension specification](https://registry.khronos.org/webgl/extensions/KHR_parallel_shader_compile/).
The latter distinguishes non-blocking completion polling from potentially
blocking link checks. Current online Three.js documentation is not a dependency
upgrade: the actual vendored implementation is the adapter contract.

## Evidence and limits

The final-built14-variant fixture passes without shader failures at1240×950 CSS
pixels /reported DPR2 (interior renderer cap1.5). Every accepted result has two
actual room frames. Per-case observed preparation is0.73–3.50 seconds, maximum
preparation pump12.9–36.0 ms and first full draw35.8–76.4 ms. These are diagnostic
runs, **not frame-time acceptance**. They change neither current-image nor public
access acceptance. GPU probes and OS scheduling affect their timing.

An earlier1728×958 staged22-person crowd test recorded a4.6 ms synchronous
switch,3.6 ms maximum batch-construction step,4.4 ms maximum preparation step
and11.5 ms first full draw. It predates the final budget/control refinements and
is not a controlled before/after benchmark. Its unbatched control still recorded
a968 ms first draw; this is retained adverse evidence, not discarded. First-use
geometry/VAO work and driver/reflection stalls remain concrete priorities.

The final diagnostic rejects a deliberately bad vertex shader before any actual
room frame (frame0, readiness false/error true). Synthetic desktop context
loss/restoration succeeds. An early-close capture shows a room closed with21 of
68 jobs complete and zero actual room frames; subsequent room state is absent.
Offline tests cover cancellation, pending programmes, generation/revision
changes, resource limits, failure handling and the immediate input gate.

All325 smoke tests,79 focused checks, production build, documentation/file
safety and whitespace pass. Nine served files match source hashes and require
revalidation on local3002. Public reference/access reports were regenerated;
selected input hashes match and all143 entry endpoints remain geometrically
clear without map activation. Signed-in Continue Story displayed the opaque
preparation cover before a readable home; movement and return to the launcher
work, with no new console errors. The late-rebuild event is verified offline;
it was not forcibly triggered in the integrated saved player session.
The production state records exact source hashes and evidence scope. Full activity/floor transitions, real
phones, long sessions, multi-player rooms and all-city smoothness remain open.
The previous intermittent empty-log shader cause remains unproven.

## Reproduce

```sh
node --test tests/interior-preparation.test.mjs tests/interior-entry.test.mjs tests/animated-crowd.test.mjs tests/world-entry.test.mjs
npm run check
npm run build
npm run start -- --port 3002
```

Open `/game/benchmarks/interior-visual.html` for current room readiness costs;
`/game/benchmarks/animated-crowd.html` separates startup construction, preparation
and actual first submission. Keep the tab visible and record its viewport.
Synthetic diagnostics use no account/API writes. Close their tabs before real
world/frame-time tests. Do not treat a preparation budget as proof of smoothness.

Ignored local evidence: `prewarm-final-built-venues-20261024.json`, forced-failure,
context loss/restore, early-close records and prototype crowd/venue reports under
`review-artifacts/`. Current final-build results supersede prototype timing for
current claims, without deleting adverse or historical evidence.
