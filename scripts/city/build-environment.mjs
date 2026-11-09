import fs from 'node:fs/promises';
import {gunzipSync, gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {CITY_LANDMARKS} from '../../public/game/city-landmarks.js';
import {FRAME, bounds, project, unproject, inPolygon, edgeDistance, projectedPolygons, projectedLines, hash, cellKey} from './geometry.mjs';

const root = new URL('../../', import.meta.url), source = new URL('public/maps/accra-v1/', root);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const files = (await fs.readdir(source)).sort(), sourceHashes = {};
async function readLayer(layer, visit) {
  for (const file of files.filter(f => f.startsWith('source-' + layer + '-') && f.endsWith('.geojson.gz'))) {
    const bytes = await fs.readFile(new URL(file, source));
    sourceHashes['public/maps/accra-v1/' + file] = digest(bytes);
    for (const feature of JSON.parse(gunzipSync(bytes)).features) visit(feature);
  }
}
const settings = {wood: {kind: 0, spacing: 32, radius: 3.6}, scrub: {kind: 1, spacing: 24, radius: 1.4}, grass: {kind: 2, spacing: 32, radius: .5}};
const candidates = new Map(), perSource = [], bins = new Map();
const protectedSites = CITY_LANDMARKS.map(site => ({position: project(site.position), radius: Math.hypot(site.width || 0, site.depth || 0) / 2 + 10}));
let attempted = 0, protectedCount = 0, duplicateCount = 0;
await readLayer('landuse', feature => {
  const setting = settings[feature.properties.class];
  if (!setting) return;
  let proposed = 0;
  for (const polygon of projectedPolygons(feature)) {
    const b = bounds(polygon), step = setting.spacing;
    for (let x = Math.floor(b[0] / step); x <= Math.floor(b[2] / step); x++) for (let y = Math.floor(b[1] / step); y <= Math.floor(b[3] / step); y++) {
      if (++attempted > 1000000) throw Error('Candidate audit budget exceeded; split the extract before building');
      const id = setting.kind + ':' + x + ':' + y, seed = hash(id);
      const point = [(x + .25 + (seed % 500) / 1000) * step, (y + .25 + ((seed >>> 9) % 500) / 1000) * step];
      if (!inPolygon(point, polygon) || edgeDistance(point, polygon) < setting.radius + 1) continue;
      if (protectedSites.some(s => Math.hypot(point[0] - s.position[0], point[1] - s.position[1]) < s.radius)) { protectedCount++; continue; }
      proposed++;
      if (candidates.has(id)) { duplicateCount++; continue; }
      candidates.set(id, {id, point, sourceId: feature.id, kind: setting.kind, radius: setting.radius, seed});
      bins.set(cellKey(point), []);
    }
  }
  perSource.push({id: feature.id, class: feature.properties.class, name: feature.properties.name || '', proposed, status: 'inferred-not-surveyed'});
});
// Only nearby candidate buckets retain obstacle geometry. The full city never
// becomes a runtime collision or geometry-construction loop.
function addObstacle(feature, type, clearance) {
  const b = bounds(feature.geometry.coordinates), lo = project([b[0], b[1]]), hi = project([b[2], b[3]]), keys = [];
  for (let x = Math.floor((lo[0] - clearance) / 256); x <= Math.floor((hi[0] + clearance) / 256); x++) for (let y = Math.floor((lo[1] - clearance) / 256); y <= Math.floor((hi[1] + clearance) / 256); y++) {
    const key = x + '_' + y;
    if (bins.has(key)) keys.push(key);
  }
  if (!keys.length) return;
  const polygons = projectedPolygons(feature), lines = polygons.length ? polygons.flat() : projectedLines(feature);
  const obstacle = {id: feature.id, type, clearance, polygons, lines, bounds: [lo[0] - clearance, lo[1] - clearance, hi[0] + clearance, hi[1] + clearance]};
  for (const key of keys) bins.get(key).push(obstacle);
}
await readLayer('building', f => addObstacle(f, 'building', 6));
const roadWidths = {motorway: 18, trunk: 16, primary: 13, secondary: 11, tertiary: 10, street: 9, street_limited: 8, service: 7, path: 4, steps: 4, pedestrian: 6};
await readLayer('road', f => addObstacle(f, 'road', (roadWidths[f.properties.class] || 10) / 2 + 5));
await readLayer('water', f => addObstacle(f, 'water', 6));
await readLayer('waterway', f => addObstacle(f, 'waterway', f.properties.class === 'river' ? 12 : 6));
const chunks = new Map(), rejected = {building: 0, road: 0, water: 0, waterway: 0}, counts = [0, 0, 0];
for (const candidate of candidates.values()) {
  const {point} = candidate;
  const hit = bins.get(cellKey(point)).find(o => point[0] >= o.bounds[0] && point[0] <= o.bounds[2] && point[1] >= o.bounds[1] && point[1] <= o.bounds[3] && (o.polygons.some(p => inPolygon(point, p)) || edgeDistance(point, o.lines) < o.clearance));
  if (hit) { rejected[hit.type]++; continue; }
  const key = cellKey(point);
  if (!chunks.has(key)) chunks.set(key, []);
  chunks.get(key).push(candidate);
}
for (const file of ['scripts/city/build-environment.mjs', 'scripts/city/geometry.mjs', 'public/game/city-landmarks.js']) sourceHashes[file] = digest(await fs.readFile(new URL(file, root)));
const protectedSitesSha256 = digest(JSON.stringify(protectedSites));
const version = digest(JSON.stringify({sourceHashes, protectedSitesSha256})).slice(0, 16), output = new URL('public/game/assets/environment/' + version + '/', root);
await fs.mkdir(output, {recursive: true});
const entries = [], cap = [64, 96, 96];
let thinned = 0, compressedBytes = 0;
for (const [key, all] of [...chunks].sort(([a], [b]) => a.localeCompare(b, 'en', {numeric: true}))) {
  const used = [0, 0, 0], selected = all.sort((a, b) => a.seed - b.seed).filter(c => { if (used[c.kind] >= cap[c.kind]) { thinned++; return false; } used[c.kind]++; return true; });
  const points = selected.map(c => { const position = unproject(c.point); counts[c.kind]++; return [c.sourceId, c.kind, Math.round(position[0] * 1e7), Math.round(position[1] * 1e7), 85 + c.seed % 40, c.seed % 360]; });
  const bytes = Buffer.from(JSON.stringify({schemaVersion: 1, key, estimated: true, points})), compressed = gzipSync(bytes, {level: 9});
  if (bytes.length > 32768) throw Error('Chunk decode budget exceeded: ' + key);
  await fs.writeFile(new URL(key + '.json.gz', output), compressed);
  compressedBytes += compressed.length;
  entries.push({key, url: './' + version + '/' + key + '.json.gz', count: points.length, counts: used, bytes: bytes.length, compressedBytes: compressed.length, sha256: digest(bytes)});
}
if (compressedBytes > 2000000) throw Error('Environment transfer budget exceeded; do not raise the gate');
const manifest = {schemaVersion: 1, version, protectedSitesSha256, frame: FRAME, cellMetres: 256, attribution: 'OpenStreetMap contributors / ODbL 1.0; original inferred vegetation geometry', representation: 'Inferred samples inside mapped wood/scrub/grass only. Individual trees, species, heights and planting are not surveyed. Authored landmark envelopes, buildings, roads and water are excluded. Not accepted city completion.', pointSchema: ['sourceLanduseId', 'kind:0-tree/1-shrub/2-grass', 'longitudeE7', 'latitudeE7', 'scalePercent', 'headingDegrees'], counts, compressedBytes, maxDecodedChunkBytes: 32768, chunks: entries, sourceHashes};
await fs.writeFile(new URL('public/game/assets/environment/manifest.json', root), JSON.stringify(manifest) + '\n');
const audit = {version, sourceLandcoverRecords: perSource.length, attempted, proposed: candidates.size, protectedCount, duplicateCount, rejected, thinned, chunks: entries.length, counts, compressedBytes, perSource, status: 'generated-estimated; runtime/shared-physics acceptance pending'};
await fs.writeFile(new URL('docs/realism/environment-generation-summary.json', root), JSON.stringify(audit, null, 2) + '\n');
console.log(JSON.stringify({...audit, perSource: undefined}));
