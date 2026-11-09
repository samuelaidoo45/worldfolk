# Prepared Accra terrain data

Terrain Tiles accessed on 23 October 2026 from
https://registry.opendata.aws/terrain-tiles/.

Mapzen / Tilezen terrain. SRTM and GMTED2010 data courtesy of the U.S. Geological
Survey. Global ETOPO1 terrain data courtesy of the U.S. National Oceanic and
Atmospheric Administration (NOAA).

Provider attribution and source terms:
https://github.com/tilezen/joerd/blob/master/docs/attribution.md

Encoding:
https://github.com/tilezen/joerd/blob/master/docs/formats.md

`manifest.json` retains every public source tile URL, SHA-256, provider
modification date, preparation limits and unresolved source/datum gaps.
Modification/review dates are not acquisition dates. This historical merged
DEM is not a 2026 ground survey or a navigation product.

Worldfolk modifications: decoded Terrarium RGB to metre heights, quantized to
0.1 m storage increments (not a claim of 0.1 m accuracy), duplicated east/south
edge samples for continuous interpolation, flagged implausible regional values
as no-data, and packed signed little-endian grids with gzip. Original raw
provider bytes are checksum-pinned in the ignored offline build cache.

No source agency has approved or endorsed these modifications. Research imagery
is not included. These data retain source terms independently of Worldfolk's
Apache 2.0 original source-code licence.
