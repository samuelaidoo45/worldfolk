# Native footprint and reference-frame audit

28 October 2026. Offline construction-source targeting, not new city geometry or
appearance acceptance. This helps contributors choose a usable reference view
before assigning details to a native property. It does not replace image review.

## Reproduce the Finance Close audit

```sh
npm run city:reference-frames -- \
  --survey docs/realism/osu-civic-roadside-survey.json \
  --references docs/realism/reference-images.json \
  --native tests/fixtures/independence-neighbourhood-context.json \
  --identity-encoding legacy-osmium-area \
  --targets 1215731844,1215731864,1275502160 \
  --review docs/realism/finance-ordinary-source-review.json \
  --output .cache/city-finance-ordinary-bindings
```

The native input uses the project's explicit **legacy osmium area IDs**: twice
the OSM way ID, or twice the relation ID plus one. Do not pass raw way/node IDs
through this interface. The project's saved/published IDs are retained.

The command acquires the production lease, reads canonical source controls and
native polygons, and writes ignored `report.json` plus original vector diagrams.
It writes no source pixels, runtime geometry, maps, saved lives or completion
counters. A maintained snapshot is [finance-ordinary-reference-targets.json](finance-ordinary-reference-targets.json).
The [review masks](finance-ordinary-source-review.json) are conservative research
exclusions, not measured physical canopy/ground extents. Unknown image dates stay
unknown; review/publication/upload dates cannot certify image capture.

For another block, supply a survey containing `referenceFrames`, each with a
registered `id`, exact matching `url`, pixel `viewport` and geographic `controls`.
The existing Finance Close `financeCloseRearRoofContext.sourceFrames` shape is
also supported. Review masks are optional and must name existing frames. This
implementation supports **explicitly north-up, locally linear overhead views**;
it rejects perspective/Street View, degenerate spans, south-up controls and large
residuals. Use a separately reviewed perspective solver for oblique panoramas.

## What the current source evidence actually covers

Both canonical aerial references have unknown capture/publication/upload dates,
were reviewed27October and re-audited28October2026. Their exact Google Maps URLs
and source rights are retained in the [reference register](reference-images.json).
The1280×720 source controls are assumptions from the earlier map review, not
surveyed ground control. Two controls fit exactly without independent accuracy;
8px alignment allowance is an estimated review margin, not a confidence interval.
Roof parallax, camera stitching, topography and source/native changes remain open.

| Native area / original way | Western frame | Rear frame | Construction decision |
| --- | --- | --- | --- |
| 1215731844 / 607865922 | Entirely north of frame, y−163..−122 | Entirely north, y−66..−25 | Obtain a calibrated northern view. Do not assign the nearest visible roof. |
| 1215731864 / 607865932 | North/east of frame | x1044..1084, y14..50, within saved toolbar exclusion | Obtain an unobscured source view; geometric in-frame overlap does not expose the roof. |
| 1275502160 / 637751080 | x741..831, y300..378; largely within conservative canopy exclusion | x405..496, y397..475; within canopy exclusion | Obtain a different view of the roof/facade. Do not copy a neighbouring roof or remove native geometry because the image is obscured. |

A saved northern pan exists, but its exact viewer URL and independent geographic
controls were not retained. It is an **unregistered research lead**, not a new
bound construction reference. No business, roof form, height override, public
admission or current condition is assigned to these three ordinary properties.
All retain their native contours, IDs, owners, empty names and source heights
**4m / 3m / 4.5m** respectively. Their roof tasks become review-open with the
specific evidence gaps; their appearance bindings and whole-property acceptance
remain open. Planned/built/review-open work accounting is not completion percent.

## Accuracy and safe use

The diagnostic preserves native holes, original geometry hashes and published
area IDs alongside explicit legacy OSM identity. Viewport clipping is only for
image targeting; it never trims a gameplay polygon. A target can be outside,
partly outside, review-excluded, or require visual correspondence. None of these
states accepts the target. An in-frame polygon may still be under canopy, text,
shadow or a taller building. Review exclusions are explicit, bounded polygons;
there is no inferred species/vegetation survey or automatic image matching.

The reusable implementation has nine focused checks covering geographic
round-trip precision, redundant-control residuals, strict dates/source identity,
holes and partial clipping, invalid geometry, uncertainty, explicit UI/canopy
exclusions and safe original SVG output. No extra game draw/material/light,
main-thread construction loop or shipped byte cost is introduced.

A bounded current-reference search reviewed the official Ministry of Finance
[relocation notice](https://mofep.gov.gh/sites/default/files/news/Press_Release_on_Relocation_to_Kanda.pdf)
and the Tourism Ministry's
[former annex handover lead](https://www.motcca.gov.gh/government-strengthens-tourism-culture-and-creative-arts-sector-with-handover-of-former-ministry-of-finance-facility/).
These identify institutional changes, not these individual unnamed native plates.
The latter full-page fetch failed; its indexed publication date20July2026 is not
image capture or a parcel binding. No tenant assignment or photo reproduction
rights are inferred. Google Maps/Street View imagery remains research only.

The prior tree/tank model's visual review remains open. The maintainer selected
the in-app browser; the separate app-panel backend has no tabs and must not be
confused with it. Its old local error page remains policy-blocked; no interstitial
is bypassed and no model screenshot is invented. A fresh independent northern
Google Maps source was opened, but its canvas became blank and no usable new
calibration or capture proof was retained. The unsuccessful attempt is not a
registered reference. The temporary research tab was closed and viewport restored.
The existing local Worker process handle remains live. Continue the same Osu block; this audit
neither opens another locality nor completes the world-construction goal.

Final local verification:249connected checks and498smoke checks pass. All9batch
receipts match1198input/output hashes; the maintained diagnostic source pins match.
Every prior public/game source/asset hash remains unchanged. This offline-tooling
change needs no Worker rebuild and adds no game rendering cost.

## Later28October street-source binding

The [guardhouse street batch](finance-north-guardhouse.md) independently binds
1215731864from a January2016panorama. Its old aerial toolbar exclusion remains
true, but it no longer means the property lacks every appearance reference. The
new partial facade/roof is historical, not current or whole-property acceptance.
1844/2160remain unbound.
