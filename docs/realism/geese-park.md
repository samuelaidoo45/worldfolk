# Geese Park roadside and entrance — ACC-293

**23 October 2026 · local, In progress / Partial.** This is the public Castle
Drive approach west of the separate Asomdwe presidential memorial. The leisure
interior, exact legal parcel and current operating access remain unverified.

## Reference evidence and estimated placement

- [Wide entrance photograph](https://ghana0.com/api.php/api.php/images/576/23642595/Osu_nearOsu_Castle_HD_SMALL_DSC_0740-M1mFL-jkmTuPxVXJxRMV9A-mb2BUSLmyXZZLM7juI7BZQ.jpg)
  shows a closed grey barred gate, two tall plain pylons, dark inscription plaque
  to the viewer's right, flat-roof guard booth to the left and a paved apron.
  Capture/publication dates and exact coordinates are unknown. The associated
  Ghana0 article currently has template text; that text is not evidence.
- [GNA commissioning report, 6 January 2025](https://gna.org.gh/2025/01/phase-one-of-accra-recreation-and-leisure-park-commissioned/)
  and the [7 January reprint/photo](https://www.modernghana.com/news/1370026/phase-one-of-redeveloped-accra-recreation-and-leis.html)
  corroborate the park identity and plaque form. Publication does not establish
  the photograph's exact capture date or today's gate condition.
- [Google Street View, August 2024](https://www.google.com/maps/@?api=1&map_action=pano&pano=L-x3l22gv2if-vGgWBSg_w&heading=173&pitch=0)
  was panned along Castle Drive: pavement, sparse verge, wire boundary, mature
  trees and separate roadside compounds. It predates commissioning.
- [Undated overhead context](https://www.google.com/maps/place/Geese+Park+(Asomdwee+Park)/@5.5488669,-0.1898636,214m/data=!3m1!1e3)
  shows paths and vegetation west of the memorial. Its combined map label and
  imagery attribution do not establish a legal parcel or capture date.
- [Remo Kurka's visitor photographs](https://ghana-net.com/geese-park-beside-asomdwe-park/)
  show two round thatched shelters and vegetation. Their locations/capture dates
  and current access are not established. They are research for a later pass;
  no interior layout is inferred from this one view.
- [Citi Newsroom, 15 December 2025](https://www.citinewsroom.com/2025/12/gta-idris-elba-to-redevelop-geese-park-into-landmark-conference-centre/)
  reports a proposed conference-centre redevelopment. It is not proof of an
  as-built building, demolition or present access; no proposal is rendered.

**Placement decision:** the maintainer delegated the choice of entrance position.
The model follows the overhead approach and native road alignment, approximately
30 m west of the frontage frame centre and 9.2 m inward from the road. This is an
explicit estimate, not a located current reference or survey. Its frame carries
`placement: 'estimated'`. The gate stays closed in the reconstruction; this is
not advice about real-world opening hours.

The [reference register](reference-images.json) records URLs, credits and unknown
dates separately. Photographs are reference only. No source pixels or remote
fonts are redistributed; the plaque uses original compact bitmap lettering.

## Connected implementation and interaction

The frontage follows native Castle Drive way **524496336**. The offline builder
preserves its coordinates and input hashes. Both packages own **zero building
plates** and do not replace the memorial or any native park/water outline.
The 154 m roadside extent contains two fence/pavement spans around a separate
17.4 m entrance apron. Coplanar paving is cut away at that join. Nine capped
canopy estimates supplement existing scenery without claiming a tree survey.

`geese-park-entrance` adds the grey pylons, closed barred gate, name plaque,
solid guard booth, barred window and flat roof. Its geographic rotation is baked
into the geometry so worker construction and shipped distant models align.
No hidden booth room, pond, zoo, restaurant, playground or conference building
is invented. The separate leisure interior remains closed.

Search **Geese Park**, **Accra Recreation and Leisure Park** or **Accra Leisure
and Recreational Park**. The stable canonical visit now arrives at the public
entrance apron. The history guide and entrance photo pose use existing E
start/explicit-stop behavior. The actual walker is tested along the pavement,
into the apron, at both activity points and back; the 144 m out-and-return route
remains clear. Gate, pylons, booth, plaque, both fence joins and tree trunks are
closed obstacles with cached local collision candidates. No new NPCs are added.

Rebuild source/layout and streamed models:

```sh
node scripts/realism/build-geese-frontage.mjs
npm run assets:lods
```

## Performance and verification

Both packages use the existing static construction worker. They have no update
callback, new actor, light, shadow caster or additional GPU context. Fine wire,
bars and lettering are omitted at distance while posts, booth and plaque remain.

| Item | Frontage | Entrance |
| --- | --- | --- |
| Near vertices / batched draws | 3,990 / 4 | 958 / 3 |
| Authored medium vertices / draws | 750 / 4 | 468 / 2 |
| Shipped distant vertices / draws | 382 / 4 | 268 / 2 |
| Distant gzip bytes | 2,388 | 1,382 |
| Worker-transfer buffers | 145,836 bytes | 165,700 bytes |
| Cached collision shapes | 11 | 5 |

Per-package limits remain explicit in the two data modules. The global catalog
contains **47 static and two human entries**, totaling **6,483,509 gzip bytes**
under the unchanged **6.5 MB** cap. The offline builder now compares 16-bit and
32-bit index encodings per complete asset and ships the smaller gzip result.
Triangle order, vertex attributes, human skin weights and groups are preserved;
indices wider than 16 bits retain 32 bits. Four-byte padding protects subsequent
Float32 alignment. The binary audit found identical geometry across all **47
unchanged assets**. Including the new entrance and adjusted frontage, the full
catalog is **15,159 bytes smaller** than the preceding batch.

One isolated browser capture recorded entrance construction **3.4 ms**, packing
**0.4 ms** and hydration **0.3 ms**; frontage construction was **16.6 ms** and
hydration **1.5 ms**. These are individual fixture observations, not gameplay
frame-time percentiles or phone acceptance. The review fixture is
`/game/benchmarks/geese-frontage-visual.html`; its lighting/flat context differ
from the game. Entrance, plaque, public pavement and shipped distant views were
visually reviewed with no captured warnings/errors.

Local gates: **137 smoke tests**, **ten LOD asset checks**, production build,
documentation links and whitespace check pass. The focused place/LOD selection
contains **16 passing tests**. Coverage includes native ownership/source hashes,
actual walker routes, closed boundary joins, original texture worker roundtrip,
static geometry/transfer budgets and distinct shipped entrance silhouettes.
Private evidence is under ignored `review-artifacts/geese-entrance-*` and
`entrance-lod-lossless-result.json`.

**Open:** a precisely located dated current entrance view, separate as-built
facility plan, actual gameplay activity/reload/multiplayer acceptance, and
physical-phone performance. WF-023 / WF-024 / WF-002 remain deferred. Obtain
located shelter/facility evidence before expanding the leisure interior.
This and the preceding city batches are local; no commit, push or deployment.
