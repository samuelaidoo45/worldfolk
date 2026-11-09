# Finance Drive and Finance Close: roadside furniture source review

**29 October 2026 · OSU-01 · partial local construction.** Continue the same
[block pilot](block-production-pilot.md); no property, block or town is accepted.

The existing road presentation scope covers native ways **11691142, 439346944,
607815920 and 607865935** inside `[-0.19755, 5.54865, -0.19610, 5.54965]`.
Their full native geometry remains unchanged. See the
[road evidence](finance-road-access-review.json) and
[presentation brief](finance-road-presentation.md).

## Evidence and limits

The saved January 2016 Finance Drive panorama was re-inspected:
`review-artifacts/finance-close-ground-source225-20261027.png`, SHA-256
`b0895d6cd19533388c4196686b89b98d3a0df6587f0773c8e94acac54df5a689`.
Its exact panorama URL and prior reference IDs remain in the generated
[audit](finance-road-furniture.json). Google imagery remains private research
material, not a runtime texture. Native map data is credited to OpenStreetMap
contributors under ODbL 1.0.

The view includes actual poles and varied compound edges. It does **not** bind
the game's evenly sampled procedural lamps or advertising structures, establish
current conditions, or prove that any kind of furniture is absent. The four-way
map review is not an exhaustive lamp, signal, sign or advertising census.
Capture is January 2016; publication/upload dates remain unknown. Review date is
29 October 2026. No newer photograph is claimed for this change.

## Construction correction

Unbound lamp candidates whose original road samples fall within the reviewed
scope are held. A billboard made from such a candidate is held with it. The
original density and advertising-selection slots remain reserved so that
neighbouring structures, advert indices and placements do not move. The held
objects are removed from the scenery collision list as well as rendering.

A simulated junction with a reviewed native approach is also held inside this
scope. It retains its selection slot to avoid replacement poles nearby. Other
junctions retain their phases and braking rules; vehicle collision and yielding
remain independent. This is not a claim about real signal installation.

The separately authored [utility pole](finance-drive-pole.md), other source-bound
objects and service records remain. Advertiser records, approval/payment flows
and authored advertising sites are unchanged. This does not globally disable ads
or street lighting, infer private admission, or change roads, heights, map data,
terrain, schemas or saved lives.

## Reproducible local verification

Run `node scripts/realism/audit-finance-road-furniture.mjs` or resume
`npm run city:block -- build osu-finance-drive-close`. The recipe now has a
**road-furniture-evidence** stage after road presentation. Its audit uses actual
native CIVIC roads around `[-0.19685, 5.54915]`. The control changes only the four
reviewed IDs to expose the original procedural baseline.

The no-obstacle fixture produces 16 candidates before the hold and 13 after it:
two unbound billboards and one lamp are held. All retained positions, IDs, kinds
and advert indices match. These are fixture candidate counts, **not** observed
live rendered counts or public-clearance acceptance; real collision filtering
can reject additional candidates.

Four new regressions cover actual native-road candidate accounting, unchanged
neighbours and collision removal, unreviewed roads/authored utilities, scoped
junctions with retained phase/braking, and bounded junction density. The broader
traffic-routing suite checks existing movement and vehicle separation.

Current imagery, remaining ordinary properties, infrastructure joins and rendered
access → activity → explicit stop → return/save-resume remain open. Browser
control is unavailable; no built-image or signed-in playtest acceptance is claimed.
Dedicated frame-time and physical-device acceptance remain separate. No release.

## Final verification

27 focused checks (including traffic routing), 324 connected checks and 575 smoke
checks pass, as does the production build. The 13 resumable receipts have 1,341
matching input/output pins. Four compatibility/source reports retain 677 matching
inputs; all 35 served module/asset hashes match. Preview port 3002 was stopped
before rebuilding and restarted with the existing persisted state.

Static models remain 498,798/500,000 connected vertices, with 1,202 headroom;
all static/human LOD gzip remains 6,474,402/6,500,000 bytes. There are no new GPU
contexts, lights, materials, textures or timers. These bounded-resource and
fixture checks are not proof of smooth gameplay or visual acceptance.
