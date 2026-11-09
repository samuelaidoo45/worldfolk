// Fixed public catalogue only; never read accounts or arbitrary saved positions.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {VectorTile} from '@mapbox/vector-tile';
import Pbf from 'pbf';
import {readRoadGraph, createRouter} from '../../public/game/osm-routing.js';
import {ACTIVE_MAP_RELEASE} from '../../public/game/map-release.js';
import {CITY_PLACES} from '../../public/game/city-places.js';
import {HOMES, TERMINALS} from '../../public/game/life-catalog.js';
import {landmarkArrival} from '../../public/game/landmark-arrival.js';
import {offsetMetres, distanceMetres} from '../../public/game/motion.js';
import {runtimeReferenceCatalog} from './build-save-reference-catalog.mjs';
import {createEntryClearanceProbe} from './entry-clearance.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const require = (condition, message) => { if (!condition) throw Error(message); };
function tileAt([lng, lat], z) { return {x: Math.floor((lng + 180) / 360 * 2 ** z), y: Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z)}; }
function packed(bytes) { return readRoadGraph(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); }

export function nearbyWalkingStarts(router, position, original) {
  const found = new Map(), originalKey = original.join(',');
  // Queries discover existing foot-allowed graph nodes, never arbitrary open
  // land or a replacement spawn. This affects offline evidence only.
  for (const radius of [16,32,64]) for(let i=0;i<8;i++) {
    const angle=i*Math.PI/4, query=offsetMetres(position,Math.cos(angle)*radius,Math.sin(angle)*radius);
    try {
      const candidate=router.walkingArrival(query),key=candidate.join(',');
      if(key!==originalKey&&distanceMetres(position,candidate)<=100)found.set(key,candidate);
    }catch{}
  }
  return [...found.values()].sort((a,b)=>distanceMetres(position,a)-distanceMetres(position,b)||a[0]-b[0]||a[1]-b[1]).slice(0,8);
}

export function createOfflineTileScene(base, z, inventory = null) {
  const cache = new Map(), fingerprints = new Map();
  let reads = 0;
  async function tile(name) {
    if (cache.has(name)) { const value = cache.get(name); cache.delete(name); cache.set(name, value); return value; }
    let bytes;
    try { bytes = await fs.readFile(path.join(base, name)); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    require(bytes.length <= 4 * 1024 * 1024, 'Tile exceeds offline context budget');
    const digest = hash(bytes);
    if (inventory) require(inventory[name]?.sha256 === digest && inventory[name]?.bytes === bytes.length, 'Target tile differs from immutable inventory');
    require(!fingerprints.has(name) || fingerprints.get(name) === digest, 'Tile changed during clearance audit');
    fingerprints.set(name, digest); reads++;
    const data = new VectorTile(new Pbf(bytes)), buildings = [];
    const [zoom, x, y] = name.split('/').map(v => Number(v.replace('.pbf', ''))), layer = data.layers.building;
    require(!layer || layer.length <= 50000, 'Tile building count exceeds budget');
    if (layer) for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i); let geometry;
      buildings.push({id: feature.id, properties: feature.properties,
        get geometry() { return geometry ||= feature.toGeoJSON(x, y, zoom).geometry; }});
    }
    const result = {buildings}; cache.set(name, result);
    while (cache.size > 24) cache.delete(cache.keys().next().value);
    return result;
  }
  return {
    async at(position) {
      const centre = tileAt(position, z), buildings = []; let complete = true;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const data = await tile(`${z}/${centre.x + dx}/${centre.y + dy}.pbf`);
        if (!data) complete = false; else buildings.push(...data.buildings);
      }
      return {buildings, complete};
    },
    async verify() {
      for (const [name, expected] of fingerprints) require(hash(await fs.readFile(path.join(base, name))) === expected, 'Tile changed before report publication');
    },
    summary: () => ({distinctTiles: fingerprints.size, diskReads: reads, cacheCapacity: 24, tileSha256: Object.fromEntries([...fingerprints].sort())}),
  };
}

export async function auditPublicEntries(options) {
  const started = performance.now(), paths = {}, inputSha256 = {};
  async function read(key, file, limit = 1024 * 1024) {
    require((await fs.stat(file)).size <= limit, 'Clearance input exceeds budget');
    const bytes = await fs.readFile(file); require(bytes.length <= limit, 'Clearance input grew beyond budget');
    paths[key] = path.resolve(file); inputSha256[key] = hash(bytes); return bytes;
  }
  const active = JSON.parse(await read('activeManifest', path.join(options.active, 'manifest.json')));
  const target = JSON.parse(await read('targetManifest', path.join(options.target, 'manifest.json')));
  const integrity = JSON.parse(await read('targetIntegrity', path.join(options.target, 'integrity.json'), 8 * 1024 * 1024));
  require(active.sourceSha256 === ACTIVE_MAP_RELEASE.sourceSha256 && JSON.stringify(active.bounds) === JSON.stringify(ACTIVE_MAP_RELEASE.bounds), 'Active source differs from compiled release');
  require(/^accra-[a-z0-9-]+$/.test(target.bundleId) && target.bundleId !== ACTIVE_MAP_RELEASE.id
    && /^[a-f0-9]{64}$/.test(target.sourceSha256) && target.sourceSha256 !== active.sourceSha256
    && Number.isInteger(target.maxzoom) && target.maxzoom >= 10 && target.maxzoom <= 18, 'Distinct bounded target source required');
  require(inputSha256.targetIntegrity === target.integrity?.sha256, 'Target inventory fingerprint differs');
  const activeGraphBytes = await read('activeGraph', path.join(options.active, 'graph.bin'), 100 * 1024 * 1024);
  const targetGraphBytes = await read('targetGraph', path.join(options.target, 'graph.bin'), 100 * 1024 * 1024);
  require(integrity['graph.bin']?.sha256 === inputSha256.targetGraph, 'Target graph differs from inventory');
  for (const file of ['scripts/city/entry-clearance.mjs', 'scripts/city/audit-entry-clearance.mjs']) await read(file, path.join(root, file));
  const catalog = await runtimeReferenceCatalog(), activeRouter = createRouter(packed(activeGraphBytes)), targetRouter = createRouter(packed(targetGraphBytes));
  const oldScene = createOfflineTileScene(options.active, active.maxzoom), newScene = createOfflineTileScene(options.target, target.maxzoom, integrity);
  const oldProbe = createEntryClearanceProbe(p => oldScene.at(p)), newProbe = createEntryClearanceProbe(p => newScene.at(p));
  const anchors = [];
  for (const place of CITY_PLACES.filter(p => p.id !== 'home')) {
    let position;
    try { position = landmarkArrival(place)?.position || activeRouter.walkingArrival([place.lng, place.lat]); }
    catch (error) { anchors.push({id: place.id, kind: 'public-arrival', unavailable: error.message}); continue; }
    anchors.push({id: place.id, kind: 'public-arrival', position});
  }
  for (const home of HOMES) anchors.push({id: home.id, kind: 'home-door', position: [home.lng, home.lat]});
  for (const terminal of TERMINALS) anchors.push({id: terminal.id, kind: 'game-terminal', position: [terminal.lng, terminal.lat]});
  const results = [];
  for (const anchor of anchors) {
    if (anchor.unavailable) { results.push({...anchor, status: 'held', accepted: false}); continue; }
    const result = {...anchor, accepted: false};
    try {
      result.active = await oldProbe.point(anchor.position); result.target = await newProbe.point(anchor.position);
      let road;
      try { road = targetRouter.walkingArrival(anchor.position); } catch { result.approach = {status: 'held', reason: 'no-target-walking-node', accepted: false}; }
      if (road) {
        result.approach = {from: road, ...await newProbe.straightApproach(road, anchor.position)};
        if(result.approach.status==='straight-approach-blocked')result.curvedApproach=await newProbe.curvedApproach(road,anchor.position);
        if(result.approach.status!=='straight-approach-clear-under-current-ground-contract'&&result.curvedApproach?.status!=='curved-approach-clear-under-current-ground-contract'){
          let attempted=0;
          for(const from of nearbyWalkingStarts(targetRouter,anchor.position,road)){
            attempted++;
            if((await newProbe.point(from)).collider)continue;
            const straight=await newProbe.straightApproach(from,anchor.position);
            const route=straight.status==='straight-approach-clear-under-current-ground-contract'?straight:await newProbe.curvedApproach(from,anchor.position);
            if(route.status==='straight-approach-clear-under-current-ground-contract'||route.status==='curved-approach-clear-under-current-ground-contract'){
              result.alternativeApproach={from,...route,method:'bounded-existing-walking-nodes',runtimeSpawnChanged:false};break;
            }
          }
          result.alternativeStartsTested=attempted;
        }
      }
      result.status = result.active.collider || result.target.collider ? 'endpoint-review-required' : 'endpoint-clear-not-access-accepted';
    } catch (error) { result.status = 'held'; result.error = error.message; }
    results.push(result);
    if (results.length % 25 === 0) options.onProgress?.({completed: results.length, total: anchors.length});
  }
  await oldScene.verify(); await newScene.verify();
  for (const [key, file] of Object.entries(paths)) require(hash(await fs.readFile(file)) === inputSha256[key], 'Clearance input changed during audit');
  for (const [file, expected] of Object.entries(catalog.sourceSha256)) require(hash(await fs.readFile(path.join(root, file))) === expected, 'Runtime collider/catalogue source changed');
  return {schemaVersion: 1, status: 'public-entry-clearance-baseline-not-accepted', mapActivationAccepted: false, playerDataRead: false,
    active: {id: ACTIVE_MAP_RELEASE.id, sourceSha256: active.sourceSha256}, target: {id: target.bundleId, sourceSha256: target.sourceSha256},
    catalogSha256: catalog.catalog.catalogSha256, runtimeSourceSha256: catalog.sourceSha256, inputSha256,
    counts: {anchors: results.length, blockedEndpoints: results.filter(r => r.status === 'endpoint-review-required').length,
      held: results.filter(r => r.status === 'held').length, clearEndpoints: results.filter(r => r.status === 'endpoint-clear-not-access-accepted').length,
      straightApproachesClear: results.filter(r => r.approach?.status === 'straight-approach-clear-under-current-ground-contract').length,
      curvedApproachesClear:results.filter(r=>r.curvedApproach?.status==='curved-approach-clear-under-current-ground-contract').length,
      alternativeApproachesClear:results.filter(r=>!!r.alternativeApproach).length,
      approachesHeld:results.filter(r=>r.approach?.status!=='straight-approach-clear-under-current-ground-contract'&&r.curvedApproach?.status!=='curved-approach-clear-under-current-ground-contract'&&!r.alternativeApproach).length},
    results, tiles: {active: oldScene.summary(), target: newScene.summary()},
    elapsedSeconds: Number(((performance.now() - started) / 1000).toFixed(3)), peakRssBytes: process.resourceUsage().maxRSS * 1024,
    limitations: ['Current flat-ground building/authored/precinct collision only; water, environment trunks, moving traffic and DEM grounding are not accepted.',
      'A blocked straight segment does not prove that no curved public approach exists. Alternative road nodes are offline witnesses; runtime nearest-node selection is unchanged. No path, collider or saved position is changed.',
      'Source ownership, imagery, private access, actual saved journeys and phones remain separate acceptance gates.'], _inputPaths: paths};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {values} = parseArgs({options: Object.fromEntries(['active', 'target', 'output'].map(key => [key, {type: 'string'}]))});
  for (const key of ['active', 'target', 'output']) require(values[key], 'Explicit --' + key + ' required');
  const result = await auditPublicEntries({...values, onProgress: progress => console.error(JSON.stringify(progress))}), target = path.resolve(values.output);
  await fs.mkdir(path.dirname(target), {recursive: true});
  const resolved = path.join(await fs.realpath(path.dirname(target)), path.basename(target));
  const roots = await Promise.all([values.active, values.target, path.join(root, 'public/maps'), path.join(root, 'public/game'), path.join(root, 'scripts')].map(file => fs.realpath(file)));
  require(!roots.some(dir => resolved === dir || resolved.startsWith(dir + path.sep)), 'Report cannot overwrite code or assets');
  require(!(await Promise.all(Object.values(result._inputPaths).map(file => fs.realpath(file)))).includes(resolved), 'Report cannot overwrite its input');
  try { require(!(await fs.lstat(target)).isSymbolicLink(), 'Report cannot be a symlink'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  delete result._inputPaths;
  const encoded = JSON.stringify(result, null, 2) + '\n'; require(Buffer.byteLength(encoded) <= 4 * 1024 * 1024, 'Clearance report exceeds budget');
  const temporary = resolved + '.tmp-' + process.pid; let created = false;
  try { await fs.writeFile(temporary, encoded, {flag: 'wx'}); created = true; await fs.rename(temporary, resolved); }
  finally { if (created) await fs.rm(temporary, {force: true}); }
  console.log(JSON.stringify({status: result.status, ...result.counts, elapsedSeconds: result.elapsedSeconds, peakRssBytes: result.peakRssBytes}));
}
