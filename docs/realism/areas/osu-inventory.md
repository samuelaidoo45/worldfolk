# Osu construction inventory and next connected batch

**30 October 2026. Offline candidate reconciliation, not constructed buildings.**

The [inventory report](osu-inventory.json), [compressed feature ledger](osu-native-candidates.json.gz)
and [cell queue](osu-block-queue.csv) account for the released map and the pinned
22 October retained candidate in the **Korle-Klottey municipal context**. The
municipal enclosure is not an accepted Osu boundary, and is not asserted to
contain every historical/traditional Osu property. It includes adjoining
localities. No whole-town completion percentage is measurable from these files.
The active locality stays Osu and its civic/coastal OSU-01 work stays partial.

## What is accounted for

The scan reconciles **1,612,498 source records**, including 35,529 intersecting
records, into **19,092 candidate feature keys** in 209 accounting cells:

| Layer | Candidate keys |
| --- | ---: |
| Buildings | 13,818 |
| Roads / paths | 2,413 |
| Land use | 270 |
| Water areas | 5 |
| Waterways / drains | 25 |
| Vegetation | 1,085 |
| Surface polygons | 29 |
| POIs | 1,423 |
| Place labels | 24 |

These are source-layer features, **not addresses, separate towns, completed
models or accepted properties**. Named and unnamed records remain included.
There are 13,814 building keys present in both versions and four present only
in the prepared candidate. Identity presence does not prove unchanged geometry
or current appearance. The 24 place keys include legacy/staged counterparts;
they do not imply 24 distinct localities. All 724 unresolved legacy point
identities remain separate. The two derived ocean entries are source-version
specific, not invented OSM entities or two distinct bodies of water.

The compiler preserves typed native identity and documented area-ID encoding.
Geometry hashes, full bounds, record/fragment multiplicity, source-file pins,
source names, unknown surface/access tags, crossing status and existing owners
remain inspectable for each version. Repeated source fragments count once per
candidate key without disappearing from the source-record totals. Same numeric
IDs in different entity types or layers do not overwrite each other. Derived
water and ambiguous legacy POI centroids never get fabricated node/way IDs.
Native geometry is not clipped, shifted or activated in the runtime.

Actual geometry intersections, including polygon holes and roads whose ends
lie outside the enclosure, determine inclusion. A 256 m cell is a production
accounting unit, not a cadastral parcel, street frontage or construction grant.
Home cells are derived from a representative point of the enclosure
intersection; all source fragment candidate cells remain available. This is
not an exhaustive list of every cell touched by a long feature. Cross-cell and
cross-municipality geometry requires a whole-feature ownership review.

## Next connected civic reconciliation

[Four-cell candidate packet](osu-civic-candidate-batch.json) gathers 128 building
and 71 road keys in cells `87_64`, `88_64`, `87_65` and `88_65`. It retains all
31 existing Finance pilot links, including context records and their reasons.
It does not assign the other candidates or mark the pilot complete. Review
whole native geometry, current owners, exact source components and adjoining
approaches before creating the next connected construction manifest. Main
Finance parcel `16546541` remains a separate partial/context assignment;
held roofs/sheds and current/private access gaps are retained.

This replaces an unbounded landmark-only checklist with a source-reproducible
queue for larger street batches. It does not expand construction to another
locality. Ordinary unmapped properties, utilities, pavement/soil/grass extents,
vegetation, drainage connections and appropriate daily life still need imagery,
field/map reconciliation, construction and connected activity/persistence review.

## Planning evidence and rights

[Planning review](osu-planning-review.json) records exact public URLs and
separate unknown capture/publication/upload dates. On 30 October the LUSPA
spatial-plan and GAMA structure-plan catalogs were accessible, but did not
establish a matched Osu local-plan polygon in this review. Direct KoKMA HTTPS
requests failed expired-certificate verification; web retrieval timed out/502.
Do not disable TLS or treat search-index document leads as inspected map data.
The existing 2021 GSS district comparison remains historical context rather
than current legal-boundary approval. No official polygon is copied into the
new public ledger. Map-derived data retains OSM/ODbL attribution; public research
images and official planning documents keep their own rights and are not
licensed runtime textures by implication.

The released map's source data-through timestamp remains unknown; its
8 October generation date is recorded separately. The prepared map's provider
data-through is 22 October 2026 20:21:33 UTC. Neither date captures a facade,
occupant, surface material, tree or entrance. Sources and hashes are pinned in
[scope configuration](osu.scope.json). A changed source/owner requires explicit
review and repinning, rather than silently changing saved geography.

## Reproduce and resume

```sh
npm run city:area -- status osu
npm run city:area -- build osu
npm run city:area -- verify osu
node --test tests/city-area-inventory.test.mjs
```

Build/verify use the existing production lease and Node 22/Python build tools
from [district reconciliation](../district-reconciliation.md). The configured
build-only Python defaults to `.cache/city-map-tools/bin/python`, with an
explicit `CITY_MAP_PYTHON` override. Existing map preparation inputs and their
hashes are required; they are not downloaded or synthesized automatically.
A clean clone can inspect the public outputs and run their artifact checks;
full reconstruction requires the pinned ignored preparation sources. Missing
build tools/sources are reported as explicit fixture/source-test skips, not
successful native reconstruction.

The prepared 483 MB layer file is streamed through the existing bounded decoder
(peak 120,748 characters in this run). Released source shards are processed
separately. Compression is streamed into a temporary stage. A failed output
write preserves the previous report; report-last atomic renames and hash checks
reject interrupted mixtures. Status checks output/configuration/builder
integrity; verify reruns the complete source scan and reproduces all four
outputs byte for byte. Source hashes are checked before and after the scan.
The commands never alter player state, active geography, runtime assets or DEM,
open a provider login, purchase a service or deploy the game.

## Verification and open acceptance

Nine focused checks passed without skips: namespace/derived-water identity,
actual hole/crossing intersection, fragment/version accounting and ownership,
invalid geometry rejection, injected disk-full output failure, interrupted/stale
status rejection, generated artifact accounting and all available source pins.
The independent full rebuild reproduced the four outputs byte for byte.
Existing 600 smoke checks passed and all connected Finance construction receipts
remain valid. No new runtime geometry, transfer, draw or GPU resource is added;
no application build or browser/phone performance certification is implied.
Current-image comparison, all properties, public/private admission, connected
visits/save-resume and whole Osu/city acceptance remain open.
