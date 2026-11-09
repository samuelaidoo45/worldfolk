# Interior rear roofs and environment — OSU-01 / ACC-287

**24 October 2026 · estimated components; current-condition and whole-area acceptance open.**

## Source binding

The [overhead view](https://www.google.com/maps/@5.55220,-0.19520,20z/data=!3m1!1e3)
was compared with the north-up native-ID survey. It distinguishes beige rear
hip `1759472882`, pale green long hip `1759472884` and weathered grey shallow
northern roof `413670074`. Their original unnamed labels, contours, notches,
holes, source height metadata and ownership remain intact. The map's nearby
National Population Council label is a research lead, not a verified occupant.
The [official Immigration location](https://gis.gov.gh/greater-accra-region/)
establishes vicinity only, not a building identity for these records.

The provider does not expose an imagery capture timestamp in this view. Its
2026 copyright does not establish current capture. Rear Street View highlights
were not available in this inspected view; the preceding direct Interior-lane
request returned no imagery. Hidden facades, actual heights/materials, public
admission and precise compound boundaries remain unverified. Small record
`1759472896` and earlier ambiguous parking records remain unchanged.

Reference `interior-rear-overhead-undated` records this evidence. Original roof
geometry/materials contain no provider image pixels. These are three roof
context treatments, not three complete/current-verified buildings.

## Native roof construction

`native-hip-roof.mjs` prepares four planar hip regions in each native long-edge
frame. Clipping retains original notches and holes; triangulation happens
offline. Raised cut edges have skirts down to the source wall top, preventing
floating attic gaps. Prepared global vertices include height in metres; the
client only converts them into the package's existing local frame.

`build-civic-roadside.mjs` exports these faces/caps and source geometry hashes.
The civic renderer's optional roof hook uses them for the three annotated IDs.
Other buildings/roof conventions are unchanged. Explicit reference-estimate
colours retain beige, sage green and weathered grey rather than being rounded
into a general brown roof palette. Rises and colours remain estimates, not
survey measurements or a texture licence. Collision and descriptor heights
include the new roof envelope. No rooftop walking is implied.

## Ground, path and vegetation

A small mixed bare/compacted rear court, a visible northeast lawn and a narrow
bent light path are represented with estimated extents/materials. Source roads
and buildings are offline exclusions. Path segments are unioned before clipping;
other ground layers exclude them and preceding patches, avoiding coplanar
layer overlap. This is not a surveyed parcel or right of way. The unseen drain
network is left open for evidence rather than invented.

Two canopy locations were picked in the map at `[-0.195645,5.552185]` and
`[-0.195179,5.551805]`. These are estimated canopy centres, not surveyed trunks;
height, radius and species remain uncertain. Trunks are clear of mapped roads
and native plates. Rendered six-sided trunk bases share coordinates/radii with
cached collision, and distant models retain the broad canopy silhouettes.
The eastern package descriptor includes their full height. No new light,
frame callback, crowd or private-room/public-admission claim is added.

## Rebuild and verify

Use the producer order in the [preceding frontage brief](osu-interior-frontage.md).
`build-civic-roadside.mjs` also imports the new offline roof helper. Rebuild
source-dependent Finance/public-space/coastal layouts and LODs afterwards.

Tests compare actual roof area with native contours, exercise a synthetic
courtyard hole, check cap/normal/height data, prevent native ground coverage and
coplanar ground overlap, verify real tree collision and keep distant crowns.
Existing ministry stairs/door, public photo route, original ownership and
precinct budgets remain checked. The [review fixture](../../public/game/benchmarks/civic-rear-visual.html)
uses the actual worker and registered LOD. Its lighting/camera are not actual
gameplay; source date, full access/persistence and physical-phone acceptance
remain open. Final measured results are in production state and the log.

## Continue the same area

The immediate ledger remains158buildings/151intersecting road features:
131native-context records and27partial authored records. Eight context records
now have roof notes; no town completion percentage is inferred. Continue the
northern bar/service facades, rear compound boundaries/drains and adjacent
ordinary civic properties from dated references before another Osu batch/town.
