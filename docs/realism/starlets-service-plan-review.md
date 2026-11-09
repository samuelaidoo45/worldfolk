# Starlets rear service building: native/roof correspondence review

**3 November2026 · Osu / OSU-01 · source reconciliation only.**

Candidate published building **1202583866 / OSM way601291933** is still unowned.
Its whole ten-corner native contour, north projection and notches remain unchanged.
The pinned raw way is version2, last edited5December2020, with `building=yes`
and no height/levels tags. A map-edit date is not a construction/capture date.
The released4.5m value remains legacy context, not a measured building height.

## Evidence, exact frames and uncertainty

[The source packet](starlets-service-source.json) records exact tile/panorama URLs,
source hashes, provider attributes, source-native geometry hash, viewpoints,
manual roof-pixel selection and separate capture/publication/upload/review dates.
The [generated diagnostic](starlets-service-native-review.json) retains the entire
untranslated native polygon alongside its image-space projection.

Esri/Vantor WV03 imagery was **captured11April2025**, at0.31m resolution with8.47m
reported accuracy. Tiles19/254047/261855 and261856 form a512×256 display frame.
Publication/upload dates are unknown. The2025.R07 release label is not a capture
or publication date. The capture is historical under the365-day policy.

A separately displayed Google/Airbus/Maxar overhead view also shows the wider
red roof mass. Its capture date is unknown, and acquisition independence from
Esri/Vantor is **not established**. Two display providers or two adjacent tiles do
not mean two independent captures. Copyright2026 and review date are not capture dates.

The nearest public Starlets Road panorama shows **August2024**, with February2016
as the other displayed choice. The target facade is obscured by the previously
modeled yellow frontage and trees; its windows/height must not be copied from
that foreground building. The attempted eastern Valco Drive approach resolves
to a distant **January2016** view with intervening structures/trees. It does not
establish an unambiguous target facade. Map tenant labels are not current occupancy
or public-admission evidence.

Research images and comparison screenshots stay in ignored cache. No source
pixels are redistributed or used as runtime textures; original providers retain
their rights. No newly captured present-day view has been established.

## What the diagnostic proves—and what stays open

The complete manually selected red-roof envelope differs from the native thin
northern projection and notches. Approximately41.4% of the **selected image-space
roof area** lies outside that projected native polygon;7.5% of native image-space
area lies outside the selection. These are approximate pixel-selection diagnostics,
**not survey error, a measured extension or evidence the old footprint is wrong**.
Roof overhang, later construction, parallax, source alignment and correspondence
remain unresolved explanations. Exact roof assembly/pitch, hidden walls and true
height are not accepted. Neither a hip nor a flat-deck replacement is activated.

The reusable offline `reviewAerialPlan` keeps closed native contours/holes,
requires exact bounded source-image dimensions, rejects invalid roof selections
and reports whether the whole native contour is inside the frame. It never crops
or translates the source to make a fit. A perfect overlap with a recently dated
image still cannot authorize a footprint revision, current-condition acceptance,
admission or runtime activation.

The frontage ledger records this under `candidateSourceReviewHolds`, separate
from built estimates. There is no new native owner, collider, roof, ground fill,
public approach, room, actor or activity. Private compound access and actual
pavement/drain/soil/grass/tree extents remain unverified. The existing released
map context is preserved; this candidate does not increment construction counts.

## Reproduction and continuation

Run `node scripts/city/audit-starlets-service.mjs --verify` or resume
`npm run city:block -- build osu-finance-drive-close`. The trusted recipe includes
the source review and `tests/starlets-service-source.test.mjs`. Tests cover source
pins, historical versus undated captures, complete native geometry/holes, image
bounds, mismatched/perfect overlap and the absence of unauthorized activation.
The source packet, native diagnostic and offline helper are reproducible; generated
comparison files are not accepted construction.

Next continue the same civic cells with the connected western native group
**1275502116 /way637751058**, **1275502118 /way637751059** and
**1275502132 /way637751066**. Acquire their own dated aerial/Street View evidence;
do not transfer the eastern11April2025 capture date to those properties. Preserve
all irregular corners and the connecting approach, and retain12 partial building /
1 partial road records,31 Finance links and406 pending items. Existing whole wall
and grey-booth holds remain. No locality is finished or opened by this review.

Final verification:4 focused /446 connected /691 smoke checks pass, as do the file
guard and maintained documentation links.22 receipts /2489 pins match; four area
and three frontage outputs reproduce. Every12206 runtime file (229276542bytes),
native ownership and731 save-reference input pins remain unchanged. No application
build, release, saved-life mutation or current/whole-property acceptance. The
comparator currently handles bounded Polygon records; composite/MultiPolygon
correspondence requires separate handling, never dropping native parts.
