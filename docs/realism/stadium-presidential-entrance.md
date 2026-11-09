# Accra Sports Stadium Presidential Entrance

5 November 2026. Locally verified exterior component in Osu OSU-01, ACC-163 / ACC-287.

The portal is tied to OSM gate node **1803019793**, service way **169135212** and stadium parcel way **11526929**. The February 27, 2026 photographs show the dark inner faces, pale front edges and venue lettering. August 2024 Street View places it beyond the tree island on Starlets 91 Road. An undated overhead frame supports the placement across the approach. Capture dates, credits, rights, image hashes and control coordinates are in the [source record](stadium-presidential-entrance-source.json).

The authored canopy is approximately **8.5 × 4.7 m**, with a **4.15 m** underside and **6.6 m** between supports. Those are working dimensions derived from imagery and the map, rather than measured on site. The original geometric lettering is visible in the near model. The packed model retains the supports, open throat and roof, with simplified paint. The supports and raised slab use three colliders with the same bounds. Native approach coordinates, road width, venue access, saved arrivals and the existing tennis-court activity are preserved.

Two tests exercise support contact, overhead clearance, truck traversal and packed model ray hits. The before/after comparison retains **32,272 near** and **19,668 packed** triangles and confines additions to the portal. It compares the rendered attributes, excluding the unused incomplete UV channel removed from the stadium’s textureless paint batch. Other 66 near models and 204 packed files match the previous build. The stadium remains at 14 draws at both detail levels. Its packed gzip is **239,139 bytes**, 15 bytes smaller through a lossless build-time compression choice. The connected totals are **498,354 / 500,000 vertices** and **6,499,816 / 6,500,000 gzip bytes**.

594 connected checks, 35 focused tests, 837 smoke checks and the production build pass. All 144 public arrival report rows match the previous results, including collider counts. The built model was reviewed in Chrome with both explicit near and packed view URLs. The separate signed-in API check could not reach its preview endpoint. Model lighting is fixture lighting, and live gameplay or phone acceptance remains open.

The side buildings, memorial and garden, island, drainage, gate leaves and stadium interior are separate work. The February photographs support the visible portal only. The Osu boundary and whole-area acceptance remain open.
