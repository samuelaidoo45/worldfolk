import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {bounds, project, unproject} from './geometry.mjs';
import {CITY_LANDMARKS} from '../../public/game/city-landmarks.js';

const root = new URL('../../', import.meta.url), source = new URL('public/maps/accra-v1/', root);
const layers = ['building', 'road', 'landuse', 'water', 'waterway'];
const sourceHashes = {}, counts = {}, uniqueIds = {}, cells = new Map(), classes = {};
const owned = new Set(CITY_LANDMARKS.flatMap(site => site.sourceIds || (site.sourceId === undefined ? [] : [site.sourceId])).map(String));
const size = 1024;
let ownedBuildings = 0; const uniqueOwned = new Set();
for (const layer of layers) {
  counts[layer] = 0; classes[layer] = {}; uniqueIds[layer] = new Set();
  for (const name of (await fs.readdir(source)).sort().filter(n => n.startsWith('source-' + layer + '-') && n.endsWith('.geojson.gz'))) {
    const raw = await fs.readFile(new URL(name, source));
    sourceHashes['public/maps/accra-v1/' + name] = createHash('sha256').update(raw).digest('hex');
    const data = JSON.parse(gunzipSync(raw));
    for (const feature of data.features) {
      const b = bounds(feature.geometry.coordinates), centre = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], p = project(centre);
      const x = Math.floor(p[0] / size), y = Math.floor(p[1] / size), key = x + '_' + y;
      if (!cells.has(key)) cells.set(key, {id: key, bounds: [...unproject([x * size, y * size]), ...unproject([(x + 1) * size, (y + 1) * size])], counts: Object.fromEntries(layers.map(l => [l, 0])), authoredBuildings: 0, status: 'indexed-not-accepted'});
      cells.get(key).counts[layer]++; counts[layer]++; uniqueIds[layer].add(String(feature.id));
      const type = feature.properties.class || 'unknown'; classes[layer][type] = (classes[layer][type] || 0) + 1;
      if (layer === 'building' && owned.has(String(feature.id))) { cells.get(key).authoredBuildings++; ownedBuildings++; uniqueOwned.add(String(feature.id)); }
    }
  }
}
const ordered = [...cells.values()].sort((a, b) => a.id.localeCompare(b.id, 'en', {numeric: true}));
const manifest = JSON.parse(await fs.readFile(new URL('manifest.json', source)));
for (const layer of layers) if (counts[layer] !== manifest.layers[layer]) throw Error('Source count mismatch: ' + layer);
const index = {schemaVersion: 1, reviewed: '2026-10-23', sourceBounds: manifest.bounds, sourceGeneratedAt: manifest.generatedAt, attribution: 'OpenStreetMap contributors / ODbL 1.0', frameMetres: size, assignment: 'Each native feature counted once by bounding-box centre. This is a production accounting grid, not geographic clipping, a legal MMDA boundary or a list of accepted models.', counts, uniqueSourceIds: Object.fromEntries(layers.map(layer => [layer, uniqueIds[layer].size])), authoredUniqueSourceIds: uniqueOwned.size, recordCountNote: 'Counts describe source records. Repeated native IDs may represent tile fragments; do not equate records to unique buildings or combine fragments as separate completed addresses.', classes, authoredBuildings: ownedBuildings, authoredOwnershipSha256: createHash('sha256').update(JSON.stringify([...owned].sort())).digest('hex'), acceptedBuildings: null, sourceHashes, cells: ordered};
await fs.writeFile(new URL('docs/realism/city-production-index.json', root), JSON.stringify(index) + '\n');
console.log(JSON.stringify({cells: cells.size, counts, ownedBuildings, acceptedBuildings: null}));
