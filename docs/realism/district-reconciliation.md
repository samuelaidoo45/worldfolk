# Greater Accra district reconciliation

**Reviewed 24 October 2026. A source comparison, not city completion or current
legal-boundary approval.**

The [Ghana Statistical Service StatsBank](https://statsbank.statsghana.gov.gh/index.html)
links its [census geo-files](https://statsbank.statsghana.gov.gh/assets/geofiles.zip).
The pinned archive contains the 261-district geography used for PHC 2021 and an
alternate archive whose directory says `271` while its files contain `272`.
This comparison explicitly selects **District_261**. The server's 2023 modification
date and our 2026 download do not make the census boundaries current in 2026.

See the [source pin](gss-boundary-source.json), [full report](district-reconciliation.json)
and [29-row crosswalk](district-reconciliation.csv). The original downloaded
geometry stays in the ignored research cache; redistribution rights have not
been established. No new raw official geometry is bundled with the game.

## Result

- All **29 planning checkpoints** match one native OSM district and one GSS
  census district by normalized identity. Explicit aliases cover **Adenta /
  Adentan** and **Okaikoi North / Okaikwei North**; ambiguous aliases are rejected.
- The original WGS84 shapefile, rather than quantized TopoJSON, supplies comparison
  geometry. All original OSM polygons validate; **Ada East's original GSS polygon
  has a ring self-intersection**. It is excluded from area calculations without
  being silently repaired. The report compares 28 valid polygon pairs.
- Quantized TopoJSON additionally invalidates Ledzokuku and Krowor. Their original
  shapefile geometries validate, so a quantized-download problem must not be
  attributed automatically to the native OSM map.
- The largest valid source disagreements include **Tema** (intersection/union
  0.652640), **Ablekuma West** (0.723387), **Tema West** (0.771784) and
  **Ga Central** (0.828029). These are polygon agreement ratios, **not completion
  percentages or estimates of which boundary is legally correct**. Dates,
  coastal/port coverage and municipal changes need review before assigning cause.
- The aggregate agreement metric in the JSON includes only the 28 valid pairs;
  it is not an entire-region accuracy score. A local metre approximation is used,
  not cadastral surveying. No current legal boundary or whole district is accepted.

## Reproduce

Build-only environment (outside the browser dependency graph):

```sh
python3 -m venv .cache/city-map-tools
.cache/city-map-tools/bin/python -m pip install -r scripts/city/requirements-maps.txt
.cache/city-map-tools/bin/python scripts/city/reconcile-districts.py \
  --archive .cache/city-production/sources/gss-geofiles-2021.zip \
  --source-pin docs/realism/gss-boundary-source.json \
  --native-boundaries .cache/city-production/regional-boundaries.json \
  --planning docs/realism/accra-administrative-coverage.csv \
  --output docs/realism/district-reconciliation.json \
  --csv-output docs/realism/district-reconciliation.csv
node --test tests/city-district-reconciliation.test.mjs
```

Use the pinned official download; verify its SHA-256 before parsing. These
commands neither download a new source automatically nor activate a map version.
Do not recreate an existing virtual environment or player database as a repair.
The tests require the explicit build-only tools and report skips if absent.

## Next work

Preserve the source disagreements while preparing a reversible map-version
migration. Review current district/community records and disputed strips, the
Ada East source defect and complete locality/address coverage. Keep authored T3
covers despite their missing snapshot IDs until current references justify a
change. Shared terrain grounding and actual regional gameplay/device acceptance
also remain open. Identity reconciliation does not verify a single building's
appearance, entrance, surface material or activity.
