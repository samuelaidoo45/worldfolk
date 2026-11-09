# Western Liberia Road boundary registration

**2 November 2026 · Osu / OSU-01 · source investigation, not new construction.**

The [reproducible native snapshot](trade-west-boundary-native.json) and
[review record](trade-west-boundary-review.json) distinguish two street frontages
before assigning gates, walls or private access. The four adjoining building
exteriors retain their [existing partial construction](trade-west-properties.md).

## Exact map result

The pinned [22 October Ghana extract](https://download.geofabrik.de/africa/ghana-261022.osm.pbf)
contains one `barrier=gate` **node9901764852**, at
`[-0.1984446,5.5500962]`, within the selected rectangle. It belongs to
**service way1080265814**, not a building-area ID. The inspector retains every
node of the parent way and each selected native building/primary way; nothing
is clipped to the review rectangle. Source SHA-256 and data-through timestamp
are retained. No barrier-tagged way intersects this rectangle; untagged walls,
relations and physical absence have not been established.

Raw service tags omit width, surface and access. Its active-v1 `paved` field is a
legacy classification, not current surface evidence. The existing5m service and
11m primary class defaults remain unverified and unchanged. The full service
endpoint lies9.24m from the primary centreline, with no shared node between these
two ways. This calls for approach/connectivity review; it does not establish a
runtime-route failure or authorize extending, moving or narrowing either road.

## Two gates, separate evidence

The [public panorama](https://www.google.com/maps/@?api=1&map_action=pano&pano=2xiP0FDatJWKdfNAaMKZsg&heading=285&pitch=0)
still displays **September2024**. It shows a grey barred frontage and guardhouse
south of a separate red arched gate/cream wall. The bearing to the mapped gate
is269.28degrees, directing the next correspondence check toward the grey
frontage. Exact post/leaf/guardhouse binding and optical calibration remain
unverified. **The node is not assigned to the red gate.** A map gate tag alone
does not establish the current open/closed state, a visitor's admission, widths,
heights, tenant or a complete compound boundary.

Capture day, publication and upload dates are unknown; review date and map edit
date do not refresh the imagery. Research screenshots stay in ignored cache;
no source pixels are runtime textures. Google Street View retains its rights;
the native extract retains OpenStreetMap/ODbL attribution.

## Reproduction and safe continuation

With the existing local osmium/Shapely environment and pinned extract:

```sh
.cache/city-map-tools/bin/python scripts/city/inspect-trade-west-barriers.py --verify
node --test tests/trade-west-boundary.test.mjs
```

The inspector checks the PBF hash before/after streaming, caps selected node IDs
at500000 and compares the complete generated snapshot in verification mode.
It cannot activate map/terrain, change routes or grant admission.

Next register the red gate/cream-wall run independently against overhead and
street controls; check the southern grey frontage against the mapped gate and
service way separately. Keep exact road extents and existing approaches. No
barrier, ground fill, private room, ownership, environment point or completion
count is added by this research. Signed-in connected access/current conditions
remain open. The original Starlets boundary hold is unchanged.

Verification: pinned-PBF snapshot reproduces byte-for-byte; four focused and673
smoke checks pass, file guard covers11847 files and21 maintained documentation
link checks pass. Existing connected block-stage receipts all match. No runtime
asset changed, so no application rebuild or preview restart was needed.
