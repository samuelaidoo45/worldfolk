import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {withProductionLease} from '../city/block-runner.mjs';
import {captureDimensions, auditGroundControl} from '../city/panorama-ground.mjs';
import {intersectPanoramaSilhouettes} from '../city/panorama-intervals.mjs';
import {prepareCivicBranchTree} from './civic-branch-tree.mjs';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
const root = new URL('../../', import.meta.url), sourceFile = 'docs/realism/valco-tree-envelope-source.json';
const output = 'docs/realism/valco-tree-envelope-review.json', packetFile = '.cache/city-valco-tree-envelope/prepared.json';
const hash = b => createHash('sha256').update(b).digest('hex');
async function prepare() {
  const inputs = {}, pin = async (file, expected) => {const b = await readFile(new URL(file, root)); inputs[file] = hash(b); if (expected) assert.equal(inputs[file], expected, file); return b;};
  const source = JSON.parse(await pin(sourceFile));
  for (const file of ['scripts/realism/build-valco-tree-envelope.mjs', 'scripts/city/panorama-intervals.mjs', 'scripts/city/panorama-ground.mjs', 'scripts/city/panorama-sightlines.mjs', 'scripts/realism/civic-branch-tree.mjs', 'public/game/motion.js', 'public/game/civic-street-style.js', 'public/game/independence-neighbourhood-map.js', 'package-lock.json']) await pin(file);
  const old = JSON.parse(await pin(source.priorRejectedPointSource)); await pin(source.priorRejectedPointReview);
  for (const capture of source.captures) {
    const bytes = await pin(capture.file, capture.sha256), frame = captureDimensions(bytes);
    assert.deepEqual([frame.width, frame.height], capture.viewport);
    assert.equal(capture.captureMonth, '2024-08'); assert.equal(capture.publicationDate, null); assert.equal(capture.uploadDate, null);
    assert.match(capture.rights, /[Rr]eference|[Rr]esearch/);
  }
  assert.throws(() => auditGroundControl(old.captures, old.observations.treeBasePixels, {maximumResidualMetres: .2}), /Inconsistent control/);
  assert.equal(source.runtimeActivationAllowed, false); assert.equal(source.currentConditionAccepted, false);
  const bounds = intersectPanoramaSilhouettes(source.captures, source.captures.map(c => c.baseSilhouettePixels), source.intervalPolicy);
  // This packet is offline review only; no accepted/runtime position is emitted.
  const tree = prepareCivicBranchTree({...source.tree, position: bounds.diagnosticCentroid, preparedOnly: true, runtimeActivationAllowed: false});
  const allGroups = [tree.geometry, tree.groups.wood, tree.mediumGroups.leaf];
  const heights = allGroups.flatMap(g => g.positions.filter((_, i) => i % 3 === 1));
  assert.ok(heights.every(y => Number.isFinite(y) && y >= 0 && y <= tree.height), 'Every leaf/wood vertex must fit declared ground/streaming bounds');
  const grounds = tree.colliders.filter(c => c.minHeight < .245);
  const nativeIntersections = grounds.flatMap(c => CIVIC_BUILDINGS.filter(b => pc.intersection(c.rings, b.rings).length).map(b => b.id));
  assert.deepEqual(nativeIntersections, [], 'Prepared basal wood may not overlap native buildings');
  const vertices = tree.geometry.positions.length / 3 + tree.groups.wood.positions.length / 3;
  const packedVertices = tree.mediumGroups.wood.positions.length / 3 + tree.mediumGroups.leaf.positions.length / 3;
  const packet = JSON.stringify({id: source.id, bounds, tree, gameplayActivated: false}) + '\n';
  const review = {schemaVersion: 1, sourceFile, inputs, reviewed: source.reviewed, bounds, priorPointFitStillRejected: true,
    originalTreePreparation: {packet: packetFile, packetSha256: hash(packet), nearVertices: vertices, mediumVertices: packedVertices,
      actualMinHeight: Math.min(...heights), actualMaxHeight: Math.max(...heights), colliders: tree.colliders.length, basalBands: grounds.length, nativeBasalIntersections: nativeIntersections,
      dimensionsEstimated: true, speciesVerified: false, sourcePixelsShipped: false},
    activation: {allowed: false, reason: 'Conditional optics/datum and source uncertainty remain; prepared original model is not active construction. Live budget replacement and matching route/save/collision review must precede activation.'},
    currentConditionAccepted: false, wholePropertyAccepted: false, runtimeChanged: false};
  return {packet, review};
}
async function write() {
  const {packet, review} = await prepare();
  await mkdir(new URL('.cache/city-valco-tree-envelope/', root), {recursive: true});
  await writeFile(new URL(packetFile, root), packet); await writeFile(new URL(output, root), JSON.stringify(review, null, 2) + '\n');
  console.log(JSON.stringify({supportArea: review.bounds.areaMetres2, diameter: review.bounds.diameterMetres, tree: review.originalTreePreparation, active: false}));
}
if (process.argv.includes('--verify')) {
  const {packet, review} = await prepare();
  assert.deepEqual(JSON.parse(await readFile(new URL(output, root))), review);
  assert.equal(await readFile(new URL(packetFile, root), 'utf8'), packet);
  console.log('Conditional tree bounds and original offline geometry reproduced; no runtime activation');
} else if (process.argv.includes('--production-stage')) {
  const lease = JSON.parse(await readFile(new URL('.cache/city-production/run.lock', root)));
  assert.equal(lease.pid, process.ppid); assert.match(lease.command, /^city:block build /); await write();
} else await withProductionLease(root.pathname, 'prepare-valco-tree-envelope', write);
