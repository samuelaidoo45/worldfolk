# Finance Close remaining property: street sightline review

29 October 2026 · Osu / OSU-01 / ACC-287 · research and source targeting.
No new building geometry, roof assignment, private access or accepted coverage.

## Why the visible gable cannot be copied onto the rear property

The previously saved [January2016 northern gap view](https://www.google.com/maps/@?api=1&map_action=pano&pano=F3UNXXgySSQ0qn5S7pDGWQ&heading=170&pitch=8&fov=50)
shows a small pale gabled structure in front of larger office masses, with sheds,
a boundary, trees, a pole and a raised tank in the foreground. Its public Embed
a map textbox exposed nominal camera coordinates `[-.1971073742272528,5.549305425196546]`.
The requested viewpoint near the rear property had actually snapped to this
northern Finance Drive camera. A requested URL coordinate is not the resolved
camera location. The exact panorama ID and UI-returned camera coordinates are
retained in the [seed](finance-street-sightlines.seed.json).

The [second northern view](https://www.google.com/maps/@?api=1&map_action=pano&pano=5AfUqo-W4OTxtecKUx4hvQ&heading=180&pitch=8&fov=50)
uses the previously bound nominal camera `[-.19702,5.5492952]`. The gable is again
visible among nearer roofs/trees. Both viewers explicitly display January2016.
Capture day, publication and upload dates are unknown; reviewed29October2026.
The images remain historical; a 2026 copyright, fresh request or review date
cannot certify current appearance. Google retains imagery rights. Screenshots
are private research proof and supply no runtime texture pixels.

The retained native map distinguishes:

| Native area | Original way | Northern view relationship |
| --- | --- | --- |
| 1275502160 | 637751080 | Rear unresolved property, about61–63m from the two cameras |
| 1017661994 | 508830997 | Separate nearer small plate, about32m from both cameras |
| 1275502162 | 637751081 | Existing estimated tall eastern office, partly between camera and rear target |

These are not three names for the same structure. Original contours, native
holes, source heights and empty names remain unchanged. A small foreground
building can occupy nearly the same bearing as a larger rear target.

## Reusable diagnostic and actual findings

`street-sightline.mjs` partitions each camera-to-target segment by exact native
polygon edges. It tests interior intervals using all rings; courtyard holes and
concave gaps stay open. Intersections are ordered by distance, restricted to the
foreground before the target's first entry, and compared with explicit finite
height envelopes. It runs offline and adds no gameplay frame work.

The [generated report](finance-street-sightlines.json) records80rays: two cameras,
two targets, five interior sample points and four assumed sample heights
(2/4.5/7/10m). The capture height is assumed2.5m; the datum is unknown. Source/default
heights remain labelled. Existing authored14.5m eastern-office and17.3m hip-office
top envelopes are sensitivity assumptions, not new surveyed heights or a pixel fit.

- All40sampled rays toward1275502160 cross1017661994 and/or1275502162 before
  reaching the target and intersect a declared height envelope.
- The40sampled rays toward1017661994 have no mapped building blocker. This is
  **not proof of visibility or identity**: unrecorded sheds, walls, vegetation,
  vehicles, GPS/stitching error, roof form and capture elevation remain unknown.
- No observation binds the visible gable to1275502160. Its roof/facade remains
  unassigned. The nearer1017661994 also remains roof-context-only until image
  correspondence establishes its physical identity and roof shape.

This diagnostic tests explicit assumptions rather than certifying that the real
rear building is wholly invisible at every height/viewpoint. It is not a scene
reconstruction, camera calibration, photogrammetry or current-condition review.

## Continue construction from this evidence

Seek an independent southern/western baseline through the Liberia Road side,
with source-visible public access and canopy clearance. A new viewpoint request
must record the **resolved** panorama and camera, rather than assume it reached
its requested coordinates. Reconcile the nearer small gable separately; use
observable pixel/heading/height correspondence and neighbours before construction.
Do not turn its roof into a generic solution for the rear parcel.

Current browser control reports local browser use disabled in Work settings.
This prevents new UI surveys, not offline construction/data work. Saved source
screenshots were re-read from disk. No security/error-page bypass was attempted,
and source tabs could not be inspected or closed through disabled browser control.
Existing local runtime files and the previous guardhouse build remain unchanged.

## Verification and acceptance scope

Five focused tests cover ordered real polygon intersections, camera-inside cases,
concavities/courtyard holes, finite overhead/height clearance, validation/bounds,
actual native report pins and explicit non-acceptance. Report generation preserves
native source bytes and hashes every declared input. The contributor smoke suite
includes the new tests; source/proof/checkpoint fingerprints retain the handoff.
No production rebuild is required for this offline research/report change.

All town/block/current-condition, full signed-in visit/persistence, physical-phone,
FPS and multiplayer acceptance remains open. Osu and the same Finance block stay
active; no commit, push, deployment or provider/credential change was performed.

## Two-view saved-pixel consistency — 29 October 2026

The saved gap/second frames were re-inspected without browser control. Approximate
apex marks are(683,344) and(793,332) in their1280×720screenshots, with an explicit
±8pixel selection allowance. These are manual visual annotations, not surveyed
control points. The [annotation seed](finance-photo-correspondence.seed.json)
retains exact frame hashes, source URLs and separate capture/review dates.
Observed viewer heading, pitch and FOV are **unknown**. The existing URL requests
heading170/180, pitch8 and FOV50; requested values are not proof of rendered ones.
Google's [URL documentation](https://developers.google.com/maps/documentation/urls/get-started#street-view-action)
defines these controls but does not validate a saved screenshot's camera state.

The offline `photo-ray-consistency.mjs` helper checks two views and up to512native
samples. For this batch it compares each candidate's corners, edge midpoints and
centre:9samples per native plate,18total. It tries901shared-FOV values from10to100
in0.1degree steps, with a common heading correction bounded to±10degrees. Requested
pitch and nominal GPS are assumptions. Trial heading corrections balance angular
residuals; this is not a calibrated camera solver or photogrammetric bundle
adjustment. Pixel residuals are normalized by the stated selection allowance so
an extremely narrow FOV cannot pass merely because its angular error is small.

- None of the9rear1275502160samples passes the shared-camera assumptions. Its
  best sampled trial misses by roughly56/58pixels, over7times the annotation
  allowance. This is a conditional diagnostic, **not proof that the entire rear
  footprint or real building is invisible or categorically excluded**.
- Eight of9nearer1017661994samples have a conditional fit when FOV is free. The
  best sample is a native corner atFOV58.4/common correction−4.10degrees; that
  corner is not established as a physical roof apex. Its northern edge midpoint
  instead fits nearFOV93.7. Different points giving different FOVs expose the
  unresolved camera/feature correspondence rather than establish a roof shape.
- No candidate sample passes with the requestedFOV50and shared correction under
  both the0.5degree and±8pixel criteria.
- Allowing each view its **own** heading correction within±10degrees makes6of9
  samples possible for **each** native ID at the requested FOV. Since independent
  pose error is not ruled out by the saved frames, neither identity is proven.

The report always returns appearance/current/whole-feature acceptance false;
a numerical fit cannot authorize construction. Existing native source heights,
neutral roof contexts, contours, empty names, owner packages, saves and active
map remain unchanged. No gable, upper floor, facade, access or tenant is assigned.

### Resume and verification

The existing `audit-finance-sightlines.mjs` now emits this diagnostic alongside
its80native-occlusion rays. A new **reference-correspondence** stage joins the
resumable block recipe after native-context and before civic-components. It pins
the annotation seed, actual native fixture, original occlusion seed, helper and
reporter, and hashes the output report. Connected checks now include all9sightline
checks. Private screenshots are not required to run the public numeric fixture.

Four new regression checks independently project a synthetic two-view point and
recover its FOV/yaw, check pitch and compass wrap, reject malformed/unbounded
inputs, and preserve the real report's conditional/non-acceptance states. The
original5native-occlusion tests remain. Final connected/smoke and receipt/runtime
hash evidence is in the newest production checkpoint.

The next useful capture must record **actual resolved panorama/GPS and viewer
pose**, include independently identifiable native control features and retain the
capture date. The two candidates then need a calibrated native/pixel comparison,
with the nearer small gable separated from the hidden rear building. A new URL,
fresh page fetch, good numeric fit or institutional address alone cannot close
that requirement. Browser/computer inspection is unavailable in this chat; no
attempt is made to bypass it.

Current primary address leads were checked again: the [GIPC procurement notice](https://www.ghaneps.gov.gh/epps/cft/downloadNoticeForAdvSearch.do?resourceId=3065998)
sets a3July2026submission deadline for a proposed office-complex feasibility study,
and the [organisation record](https://www.ghaneps.gov.gh/epps/prepareViewCAOrganisation.do?id=12287)
was updated19October2026. These are institutional/address evidence, not parcel
photographs or proof of a completed new building. Exact image capture and notice
publication/upload dates are unknown; no geometry is authored from these leads.

## Dated aerial context supersession — 29 October 2026

[11April2025aerial review](finance-aerial-roofs.md) now adds selected colour/native-
contour context for1275502160and refreshes1017661994. The context batch has7roofs;
the previous6roof/wholly-unbound2160notes describe their earlier scope. Source
resolution0.31m and reported accuracy8.47m remain distinct. No2016street-gable
identity, pitch/height/hidden frontage, private admission or current/full-property
acceptance follows. Native contours/default body heights and old source lineage
remain. Source rasters stay private; no source pixels become textures.
