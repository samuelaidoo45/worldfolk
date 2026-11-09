# Interior render readiness — 24 October 2026

WF-001 / WF-024, local implementation. No release, geography change or place
completion follows from this work. These are existing authored game spaces;
the check does not certify surveyed interiors or private/public admission.

## Failure and scope

Two visits in a long-running local browser produced multiple Three.js shader
validation errors with empty logs. One home view had black label planes. The
isolated home rendered normally, including with photographic reflections. A
full page reload and two later integrated home visits did not reproduce the
errors. Their original cause remains **unproven**; restarting the page is not a
verified root-cause repair. A longer integrated reproduction is still needed.

The investigation also established a readiness gap: only the generic room
reported entry readiness. Eleven other venue controllers had no such contract.
Three.js can report a shader failure without throwing from `render()`, so a
returned render call alone cannot establish a correct scene.

## Shared entry contract

All 12 existing controller families now expose renderer entry status: generic
rooms; Signature/Villaggio/Gallery apartments; Accra Mall; Airport View; City
Galleria; Lancaster; Marina; Oak Plaza; Regus; Villa Monticello; large venues;
and public venues. The shared helper waits for visible character preparation,
existing PBR texture requests, and two completed **outer room** renders.

Three.js performs internal reflection-map renders recursively. These are
excluded from both the room-frame counter and initial visible-actor snapshot.
An actual-GPU diagnostic caught premature accounting during development; the
corrected helper and a dedicated regression preserve this distinction. A thrown
render also cannot count as completed.

The helper takes one visible-actor snapshot per renderer, capped at 128 actor
references. After preparation, rendering adds scalar bookkeeping only; it does
not resurvey the scene graph. There are no new game meshes, textures, lights,
GPU contexts, shadow passes, asset URLs or simulation actors. Geometry, room
collision, wardrobe, activity/rest states and saved positions are unchanged.
The generic room's generated labels now declare sRGB colour space.

Shader diagnostics retain only the latest bounded failure details and log at
most three failures per renderer. No shader source or player data is captured.
Context loss invalidates readiness; restoration requires new completed frames.
Renderer disposal removes its listeners and prevents further rendering through
that controller. City shader failures participate in world-entry readiness too.

Six normal interior entry/restore paths start the existing opaque loading gate.
An unready replacement room or a late graphics failure also brings it back
while playing. Controls wait; persistent rest is not cancelled. Returning to the
launcher is explicitly excluded from automatic failure re-entry, so it remains
possible to leave a failed scene. Retry uses the existing reload/recovery path.
This does not prove recovery on every browser/driver.

## Verification

- **300/300 smoke checks** pass, including six new interior-entry and two shader
  checks. Pending characters/textures, failures, actor cap, hidden actors,
  context loss/restore, recursive reflection renders, disposal and thrown render
  calls are covered. Loading-controller checks cover room replacement, late
  failure and leaving for the launcher.
- Broader relevant offline selection: **65/66 pass**. Existing **WF-021** remains
  failing: the old 22-person animated-crowd fixture expects fewer than20 draws.
  Its test and crowd batching implementation were not weakened for this change.
- A current-source desktop GPU fixture passed **14 variants across12 controller
  families**, with zero shader link failures. It then deliberately injected a
  bad vertex shader; readiness remained false with an explicit error. Earlier
  cached-source results were rejected. The fixture alters GPU query timing and
  is **not a performance benchmark** or full activity/access test.
- Final-build signed-in restart-at-home and Continue Story both visibly showed
  the opaque preparation screen before the readable furnished room. Movement
  and return-to-city responded; no new console errors were captured. The saved
  session survived reload. This covers home entry, not every integrated venue
  or late-loss/replacement path. The14-variant fixture predates the last app
  changes.
- An actual desktop WebGL context was deliberately lost in the synthetic room:
  readiness became false/error true and the drawing buffer became zero. After
  restoration it became ready again with its original position and no shader
  failures. The diagnostic retains the recovery extension before losing the
  context, since requesting it afterward returns null. This does not certify
  OS/driver recovery, integrated recovery UI, phones or smooth frame times.
- Physical-phone, long-session, cold-frame timing and full gameplay acceptance
  remain open.

Ignored evidence: `review-artifacts/interior-entry-gpu-20261024.json`,
`interior-entry-forced-failure-20261024.json` and the rejected stale-fixture text.
The earlier signed-in home screenshots/observations are separate from this GPU
fixture. No real account or database is used by the diagnostic page.

## Reproduce

```sh
node --test tests/interior-entry.test.mjs tests/shader-health.test.mjs tests/world-entry.test.mjs tests/human-character.test.mjs tests/pbr-streaming.test.mjs tests/graphics-quality.test.mjs tests/public-venues.test.mjs tests/venue-scenes.test.mjs tests/apartment-interiors.test.mjs
npm run check
npm run build
npm run start -- --port 3002
```

Open `/game/benchmarks/interior-visual.html` on that preview. Wait for the module
ready message, then run the venue checks with the tab visible. Every result must
report `interior-entry-v1`; missing status is a failure. Forced shader failure
is fixture-only. Context-loss/restore buttons reproduce the synthetic desktop recovery check;
keep this separate from integrated recovery UI and physical-device acceptance. Close the fixture afterward to release
its GPU context. Public game headers require revalidation; a separate static
server must provide equivalent no-cache behavior, or stale modules invalidate
results. Keep any account-based test separate from this synthetic fixture.

Follow-up evidence (ignored): `interior-entry-integrated-home-20261024.png`,
`interior-entry-continue-home-20261024.png`, and
`interior-context-{before,lost,restored}-20261024.json` in `review-artifacts/`.
The first failed restore-button attempt is retained separately and is not a
recovery acceptance result.
