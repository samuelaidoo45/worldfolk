# State House, Parliament and Job 600 — ACC-018

**23 October 2026 · local, In progress / Partial.** Four separate native exterior
plates and the Castle Road connection to the AICC. This is a bounded first pass,
not a completed parliamentary campus or a claim of current public admission.

## Reference record

- [Guido Sohne / Wgsohne historical State House photograph](https://commons.wikimedia.org/wiki/File:Parliament_House_(State_House)_%E2%80%93_Parliament_of_Ghana.jpg):
  white two-storey colonnade, recessed gallery, lower windows, central panel and
  tiled hip roof. Exact capture date unknown; the Commons category says 2006,
  upload is 22 July 2012. Neither upload nor later page-edit dates prove a current
  facade. The source photograph is CC BY-SA 3.0; no pixels are redistributed.
- [Job 600 reopening](https://www.modernghana.com/news/654519/job-600-re-opens.html):
  Emmanuel Kubi's credited tower photograph establishes the white window grid,
  blue vertical glazing, roof caps and grey patterned end face. Publication is
  **7 November 2015**; capture date unknown. The covered bridge and extra annexes
  visible in research remain outside this package's owned plates.
- [Commonwealth Parliamentary Association chamber photograph](https://www.cpahq.org/knowledge-centre/blogs/the-next-commonwealth-secretary-general/csg-candidates-ghana/):
  wide projecting roof/sloping soffit, tall glazing/mullion grid, pale panels,
  civic panel and national-colour strip, successive broad/narrow stair flights.
  Article published **11 July 2024**; capture date and photographer unspecified.
  A plain original civic panel is used; no exact coat-of-arms replica is claimed.
- [State House overhead view](https://www.google.com/maps/place/State+House/@5.5571033,-0.1910644,214m/data=!3m1!1e3!4m6!3m5!1s0xfdf908153082e49:0xf09fc52e174f14cf!8m2!3d5.5571033!4d-0.1910644!16s%2Fg%2F1td0pctn):
  two zoom levels reviewed to distinguish the colonnade, tower, chamber and
  separate Banquet Hall. Capture unknown; 2026 attribution is not capture evidence.
- [Castle Road contributor panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgICupee8MQ&heading=35&pitch=0):
  Krelov Franklin, displayed **August 2022**, snapped origin
  `5.5553833,-0.192618`. Pale hip-roof gate pavilion, dark security grille, public
  pavement/kerbs and landscaped road context. Contributor heading/calibration
  is not a surveyed axis. Native geometry fixes placement. The game keeps the
  grille closed; it does not infer current security policy from this old view.
- [Official Parliament repository record](https://repository.parliament.gh/items/4c61b1c5-fbac-476d-a36f-e8eebdda562f),
  **19 July 2011**, confirms State House / Job 600 parliamentary office use.
  It is identity evidence, not a room survey or current visitor-admission policy.

Full URLs, credits, rights and separate capture/publication dates are in the
[reference register](reference-images.json). Historical/undated photographs are
not accepted as current-condition evidence. No photographs, Google tiles,
remote textures, fonts or new services are shipped by this implementation.

## Native ownership and access

| Native plate | Owned treatment |
| --- | --- |
| 1168917500 | Older State House: tiled hip roof, colonnade and recessed gallery |
| 50827896 | Job 600 office tower: window rows, blue spines, grey patterned end |
| 50827862 | Parliament: native chamber/annex partitions, projecting roof and glazing |
| 1197268428 | Castle Road gate pavilion: hip roof, closed wings and security grille |

These are the only generic building plates suppressed. Offline contour clipping
preserves the complete chamber/annex union and gate wings. The native road
network remains intact. Elevations, roof breaks, fine motifs, facade proportions,
side/rear finishes and stair dimensions are estimates. No invented whole-campus
lawn/paving mask, hidden rooms or bridge geometry is introduced.

Search **State House**, **Job 600**, **Job Six Hundred**, **State House Tower Block**,
**Parliament House**, **Parliament of Ghana** or **Ghana Parliament House**.
Canonical arrivals stay on the Castle Road public viewing strip, connected to
AICC's existing arrival. The **98 m out-and-return** walk provides an outdoor
history activity and two photo poses using the existing explicit E start/stop
flow. These viewpoints do not teleport players into offices or imply admission.

Parliament's two stair flights and landing share their 27 surfaces between model,
client and server elevation. Physics tests climb to **3.9 m**, stop at the closed
chamber and return. The gate pavilion is not a solid block: its roof has vertical
clearance but the visible front grille is a closed collision barrier. Seven
cached local shapes cover three closed buildings, two gate wings, roof/lintel
and grille. No public-road obstacle, signal, crowd or new NPC is added.

## Rendering and verification

The static package uses two batched draws, opaque vertex-coloured materials,
worker construction, a simpler authored medium model and the existing streamed
LOD loader. Fine mullions and tower window density are reduced at distance.
There is no animation callback, extra gameplay GPU context, light, shadow caster
or frame-loop survey/clipping work.

Package caps: **15,000 near / 5,000 authored medium vertices, three draws,
750,000 transfer bytes and ten colliders**. The global asset gate stays **6.5 MB**.
An offline gzip match-table/index-width comparison reduces transfer size without
changing decoded geometry. All **50 existing assets** have unchanged attribute,
index and group hashes after normalization of index width. This is a transfer
optimization, not evidence of higher gameplay FPS.

Final near cost is **13,338 vertices / two draws / 586,200 transfer bytes**;
authored medium is **4,974 / two / 218,184**. The shipped model is **2,818 vertices /
two draws / 16,319 gzip bytes**. The complete catalog is **6,158,202 gzip bytes**
(49 static + two human entries), 336,750 bytes less than before this batch.
**146 smoke tests, twelve LOD checks, production build and documentation checks
pass.** All six fixture views were inspected, with zero browser warnings/errors.
One fixture sample recorded 28.3 ms worker build, 2.3 ms packing and 0.3 ms hydration.
These are not full-world frame-time measurements.

Further measurements and browser observations are recorded in the
[implementation log](implementation-progress.md). Local fixture:
`/game/benchmarks/state-house-visual.html`. It has near colonnade, chamber, gate,
stairs, overview and actual shipped distant-model views; flat context and fixture
lighting differ from the live world. Private review evidence is ignored under
`review-artifacts/state-*`.

```sh
node scripts/realism/build-state-house.mjs
npm run assets:lods
node --test tests/state-house.test.mjs tests/render-lod-assets.test.mjs
npm run check
npm run build
```

Current dated facade/access evidence, dimensions, finer emblem/roof likeness,
remaining annexes and bridge, landscaping/entrance survey and full live visits
remain open. WF-023 / WF-024 / WF-002 remain backlogged, including full-game
frame-time and physical-phone acceptance. **Local only; not committed, pushed
or deployed.** Next: survey the separately owned Banquet Hall / Grand Arena
connection and remaining Castle Road frontage before modelling those plates.
