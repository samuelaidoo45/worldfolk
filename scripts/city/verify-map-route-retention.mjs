// Offline, public control routes only. Never opens accounts, player state, D1
// or a network connection. A report is evidence, not transition approval.
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {ACTIVE_MAP_RELEASE} from '../../public/game/map-release.js';
import {createRouter, readRoadGraph} from '../../public/game/osm-routing.js';
import {MALL_ARRIVAL} from '../../public/game/accra-mall-data.js';
import {HOTEL_ARRIVAL} from '../../public/game/airport-view-data.js';
import {VILLAGGIO_ARRIVAL} from '../../public/game/villaggio-data.js';
import {T3_PUBLIC_ARRIVAL} from '../../public/game/airport-access-data.js';
import {compareRouteRetention, witnessRouteOnGraph} from './route-retention-witness.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const root = fileURLToPath(new URL('../../', import.meta.url));
const require = (condition, message) => { if (!condition) throw Error(message); };
async function fileHash(file) {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest('hex');
}
function packed(bytes) { return readRoadGraph(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); }

export function checkRouteSourcePins({active, candidate, bundle, audit, pin, hashes, auditRecipeSha256}) {
  const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  require(hex(candidate.sha256) && hex(auditRecipeSha256)
    && ['candidateSource', 'nativeGraph', 'nativeProvenance'].every(key => hex(hashes[key])), 'Explicit source and input fingerprints required');
  require(active.sourceSha256 === ACTIVE_MAP_RELEASE.sourceSha256 && JSON.stringify(active.bounds) === JSON.stringify(ACTIVE_MAP_RELEASE.bounds), 'Active manifest differs from the compiled release');
  require(bundle.bundleId !== ACTIVE_MAP_RELEASE.id && /^accra-[a-z0-9-]+$/.test(bundle.bundleId), 'Distinct immutable target required');
  require(candidate.sha256 === bundle.sourceSha256 && candidate.sha256 === audit.sourceSha256 && candidate.sha256 === pin.sha256, 'Target source pins differ');
  require(typeof pin.url === 'string' && /^https:\/\//.test(pin.url) && candidate.source === pin.url && audit.sourceUrl === pin.url && bundle.source === pin.url && !pin.url.includes('latest'), 'An exact dated target source is required');
  require(typeof pin.providerDataThrough === 'string' && Number.isFinite(Date.parse(pin.providerDataThrough))
    && audit.sourceDataThrough === pin.providerDataThrough && bundle.sourceDataThrough === pin.providerDataThrough, 'Target data-through timestamps differ');
  require(audit.status === 'represented-native-edges-and-coast-witnessed' && audit.mapActivationAccepted === false && audit.auditScriptSha256 === auditRecipeSha256, 'Native audit is missing or for another recipe');
  for (const [key, file] of [['candidateSource', 'source.json'], ['nativeGraph', 'graph.json'], ['nativeProvenance', 'graph-provenance.json']]) {
    require(hashes[key] === audit.inputSha256?.[file], 'Native graph witness differs: ' + file);
    if (file !== 'graph-provenance.json') require(hashes[key] === bundle.inputSha256?.[file], 'Bundle uses a different input: ' + file);
  }
}

function summary(proof) {
  const {chain, ...rest} = proof;
  return {...rest, ...(chain?.[0]?.nativeWay ? {nativeWays: [...new Set(chain.map(step => step.nativeWay))]} : {})};
}

export async function verifyPublicRouteControls(options) {
  const started = performance.now(), paths = {}, hashes = {};
  async function read(key, file, limit = 1024 * 1024) {
    const absolute = path.resolve(file), stat = await fs.stat(absolute);
    require(stat.isFile() && stat.size <= limit, 'Route evidence input exceeds the file limit: ' + key);
    const bytes = await fs.readFile(absolute);
    require(bytes.length <= limit, 'Route evidence input grew beyond the file limit');
    paths[key] = absolute; hashes[key] = hash(bytes); return bytes;
  }
  async function json(key, file, limit) { return JSON.parse(await read(key, file, limit)); }
  const active = await json('activeManifest', path.join(options.active, 'manifest.json'));
  const candidate = await json('candidateSource', path.join(options.candidate, 'source.json'));
  const bundle = await json('bundleManifest', path.join(options.bundle, 'manifest.json'));
  const audit = await json('nativeAudit', options.audit);
  const pin = await json('sourcePin', options.pin);
  const fromBytes = await read('activeGraph', path.join(options.active, 'graph.bin'), 100 * 1024 * 1024);
  const toBytes = await read('packagedGraph', path.join(options.bundle, 'graph.bin'), 100 * 1024 * 1024);
  const nativeGraph = await json('nativeGraph', path.join(options.candidate, 'graph.json'), 100 * 1024 * 1024);
  const provenance = await json('nativeProvenance', path.join(options.candidate, 'graph-provenance.json'), 32 * 1024 * 1024);
  const auditRecipe = await read('nativeAuditRecipe', path.join(root, 'scripts/city/audit-regional-context.py'));
  await read('witnessRecipe', path.join(root, 'scripts/city/route-retention-witness.mjs'));
  await read('runnerRecipe', fileURLToPath(import.meta.url));
  for (const file of ['public/game/osm-routing.js', 'public/game/airport-access-data.js', 'public/game/airport-t3-space.js', 'public/game/accra-mall-data.js', 'public/game/airport-view-data.js', 'public/game/villaggio-data.js']) await read(file, path.join(root, file));
  checkRouteSourcePins({active, candidate, bundle, audit, pin, hashes, auditRecipeSha256: hash(auditRecipe)});
  const integrity = await json('bundleIntegrity', path.join(options.bundle, 'integrity.json'), 8 * 1024 * 1024);
  require(hashes.bundleIntegrity === bundle.integrity?.sha256 && integrity['graph.bin']?.sha256 === hashes.packagedGraph
    && integrity['graph.bin']?.bytes === toBytes.length, 'Packaged graph inventory mismatch');
  const fromGraph = packed(fromBytes), toGraph = packed(toBytes);
  require(nativeGraph.nodes.length === audit.graphNodesWitnessed && nativeGraph.edges.length === audit.nativeConsecutiveEdges
    && toGraph.nodeData.length / 2 === bundle.graph.nodes && toGraph.edgeData.length / 6 === bundle.graph.edges, 'Graph counts differ from pinned witnesses');
  const fixture = await json('lokkoControl', path.join(root, 'tests/fixtures/lokko-transit-clearance.json'), 2 * 1024 * 1024);
  require(fixture.source.graphSha256 === hashes.activeGraph && fixture.source.sourceSha256 === active.sourceSha256, 'Historical Lokko route uses another active graph');
  const router = createRouter(fromGraph);
  const controls = [
    {id: 'lokko-state-house-saved-polyline', mode: 'driving', coordinates: fixture.coordinates},
    {id: 'mall-airport-view', mode: 'driving', from: MALL_ARRIVAL, to: HOTEL_ARRIVAL},
    {id: 'villaggio-mall', mode: 'walking', from: VILLAGGIO_ARRIVAL, to: MALL_ARRIVAL},
    {id: 'airport-view-t3-public-approach', mode: 'driving', from: HOTEL_ARRIVAL, to: T3_PUBLIC_ARRIVAL},
  ];
  const results = [];
  for (const control of controls) {
    let coordinates;
    try { coordinates = control.coordinates || router.route(control.from, control.to, control.mode).geometry.coordinates; }
    catch (error) { results.push({id: control.id, mode: control.mode, status: 'held', reason: 'historical-route-unavailable', message: error.message}); continue; }
    const proof = compareRouteRetention(coordinates, fromGraph, nativeGraph, {mode: control.mode, targetProvenance: provenance});
    const packagedProof = witnessRouteOnGraph(coordinates, toGraph, {mode: control.mode});
    results.push({id: control.id, mode: control.mode, status: proof.status === 'route-retained-at-encoding-precision' && packagedProof.status === 'represented-permitted-chain' ? proof.status : 'held',
      routeSha256: proof.routeSha256, start: coordinates[0], end: coordinates.at(-1), from: summary(proof.from), nativeTarget: summary(proof.to), packagedTarget: summary(packagedProof)});
  }
  // Re-read every source before publishing: interrupted/stale inputs cannot
  // silently create a proof for another bundle. Reports never modify inputs.
  for (const [key, file] of Object.entries(paths)) require(await fileHash(file) === hashes[key], 'Evidence input changed during verification: ' + key);
  return {schema: 1, status: 'public-route-controls-witnessed-not-accepted', mapActivationAccepted: false, savedDataRead: false,
    from: {id: ACTIVE_MAP_RELEASE.id, sourceSha256: active.sourceSha256}, to: {id: bundle.bundleId, sourceSha256: bundle.sourceSha256},
    reviewedAt: new Date().toISOString(), targetDataThrough: pin.providerDataThrough, inputSha256: hashes,
    preserved: results.filter(r => r.status === 'route-retained-at-encoding-precision').length,
    held: results.filter(r => r.status === 'held').length, controls: results,
    elapsedSeconds: Number(((performance.now() - started) / 1000).toFixed(3)), peakRssBytes: process.resourceUsage().maxRSS * 1024,
    limitations: ['Fixed public controls are not a survey of actual saved journeys or all routes.', 'Six-decimal geometry encoding is retained; native node connectivity, direction, turn rules and the existing T3 closure are checked.', 'No current street imagery, physical vehicle clearance, private access, persistent property references, operator acceptance or D1 transition is certified.'],
    _inputPaths: paths};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {values} = parseArgs({options: Object.fromEntries(['active', 'candidate', 'bundle', 'audit', 'pin', 'output'].map(key => [key, {type: 'string'}]))});
  for (const key of ['active', 'candidate', 'bundle', 'audit', 'pin', 'output']) require(values[key], 'Explicit --' + key + ' required');
  const result = await verifyPublicRouteControls(values), target = path.resolve(values.output);
  await fs.mkdir(path.dirname(target), {recursive: true});
  const parent = await fs.realpath(path.dirname(target)), resolved = path.join(parent, path.basename(target));
  const protectedRoots = await Promise.all([values.active, values.candidate, values.bundle, path.join(root, 'public/maps')].map(dir => fs.realpath(dir)));
  require(!protectedRoots.some(dir => resolved === dir || resolved.startsWith(dir + path.sep)), 'Report cannot overwrite map assets');
  const inputTargets = await Promise.all(Object.values(result._inputPaths).map(file => fs.realpath(file)));
  require(!inputTargets.includes(resolved), 'Report cannot overwrite an input');
  try { require(!(await fs.lstat(target)).isSymbolicLink(), 'Report cannot be a symlink'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  delete result._inputPaths;
  const encoded = JSON.stringify(result, null, 2) + '\n'; require(Buffer.byteLength(encoded) <= 8 * 1024 * 1024, 'Report exceeds the byte budget');
  const temporary = resolved + '.tmp-' + process.pid;
  let created = false;
  try { await fs.writeFile(temporary, encoded, {flag: 'wx'}); created = true; await fs.rename(temporary, resolved); }
  finally { if (created) await fs.rm(temporary, {force: true}); }
  console.log(JSON.stringify({status: result.status, preserved: result.preserved, held: result.held, mapActivationAccepted: false, peakRssBytes: result.peakRssBytes}));
}
