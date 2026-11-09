import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {intersectPanoramaSilhouettes} from '../scripts/city/panorama-intervals.mjs';
import {auditGroundControl, captureDimensions} from '../scripts/city/panorama-ground.mjs';
import {prepareCivicBranchTree} from '../scripts/realism/civic-branch-tree.mjs';
import {offsetMetres} from '../public/game/motion.js';
import {CIVIC_BUILDINGS} from '../public/game/independence-neighbourhood-map.js';
import {VALCO_ROADSIDE_PAVING} from '../public/game/valco-roadside-paving-data.js';
const read = p => JSON.parse(fs.readFileSync(p));
const source = read('docs/realism/valco-tree-envelope-source.json');
const audit = () => intersectPanoramaSilhouettes(source.captures, source.captures.map(c => c.baseSilhouettePixels), source.intervalPolicy);
const inside = (point, ring) => {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i], [X, Y] = ring[j];
    if ((y > point[1]) !== (Y > point[1]) && point[0] < (X - x) * (point[1] - y) / (Y - y) + x) result = !result;
  }
  return result;
};
function synthetic() {
  const point = [-.19685, 5.55105];
  const offsets = [[-8, 12], [8, 12], [0, 16]];
  const cameras = offsets.map(([x, y], i) => ({id: 'origin-' + i, pano: 'pano-' + i, position: offsetMetres(point, x, y), viewport: [800, 600], pitchDegrees: 0, headingDegrees: Math.atan2(-x, -y) * 180 / Math.PI, verticalFovDegreesEstimated: 65}));
  return {point, cameras, rectangles: cameras.map(() => [390, 350, 410, 370])};
}
test('conditional intersection contains an independent known target and survives input permutation without moving observations', () => {
  const s = synthetic(), before = structuredClone(s), a = intersectPanoramaSilhouettes(s.cameras, s.rectangles);
  assert.ok(inside(s.point, a.rings[0])); assert.ok(a.areaMetres2 > 0 && a.diameterMetres < 1.5);
  const b = intersectPanoramaSilhouettes([...s.cameras].reverse(), [...s.rectangles].reverse());
  assert.ok(inside(s.point, b.rings[0])); assert.ok(Math.abs(a.areaMetres2 - b.areaMetres2) < 1e-6); assert.deepEqual(s, before);
});
test('incompatible independent views fail closed instead of widening a fit or clipping an invented work boundary', () => {
  const s = synthetic(); s.rectangles[2] = [600, 350, 610, 370];
  assert.throws(() => intersectPanoramaSilhouettes(s.cameras, s.rectangles), /no common support/);
  const far = synthetic(); far.cameras.forEach(c => c.headingDegrees = 0);
  assert.throws(() => intersectPanoramaSilhouettes(far.cameras, far.rectangles), /weakly conditioned/);
  const wide = synthetic(); wide.rectangles.forEach(r => {r[0] = 330; r[2] = 470;});
  assert.throws(() => intersectPanoramaSilhouettes(wide.cameras, wide.rectangles, {maximumAreaMetres2: .01}), /overly broad/);
  assert.throws(() => intersectPanoramaSilhouettes(...[synthetic().cameras, synthetic().rectangles], {maximumDistanceMetres: 2}), /distant support/);
});
test('duplicate views, pitched/mismatched or out-of-frame observations and unsafe bounds are rejected', () => {
  const mutations = [s => s.cameras[1].position = [...s.cameras[0].position], s => s.cameras[1].pano = s.cameras[0].pano,
    s => s.cameras[0].pitchDegrees = 1, s => s.cameras[0].verticalFovDegreesEstimated = NaN,
    s => s.rectangles[0][0] = -1, s => s.rectangles[0][1] = 299, s => s.rectangles[0][3] = 601,
    s => s.rectangles[0][2] = 700, s => s.cameras[0].viewport = [800, 0]];
  for (const mutate of mutations) {const s = synthetic(); mutate(s); assert.throws(() => intersectPanoramaSilhouettes(s.cameras, s.rectangles));}
  const s = synthetic(); assert.throws(() => intersectPanoramaSilhouettes(s.cameras.slice(0, 2), s.rectangles.slice(0, 2)), /independent/);
  for (const option of [{maximumDiameterMetres: Infinity}, {maximumAreaMetres2: 0}, {maximumDistanceMetres: 201}]) assert.throws(() => intersectPanoramaSilhouettes(s.cameras, s.rectangles, option));
});
test('actual historical root silhouettes bound a small region while the earlier point fit remains rejected', () => {
  const old = read(source.priorRejectedPointSource), a = audit();
  assert.throws(() => auditGroundControl(old.captures, old.observations.treeBasePixels, {maximumResidualMetres: .2}), /Inconsistent control/);
  assert.equal(a.independentOrigins, 3); assert.ok(a.areaMetres2 > 1 && a.areaMetres2 < 1.2); assert.ok(a.diameterMetres > 1.6 && a.diameterMetres < 1.8);
  assert.ok(inside(a.diagnosticCentroid, a.rings[0]));
  for (const p of a.rings[0]) assert.ok(inside(p, VALCO_ROADSIDE_PAVING.unbuiltTreeWorkHold[0]), 'prior conservative work hold remains valid');
  const sx = 111320 * Math.cos(source.captures[0].position[1] * Math.PI / 180);
  for (const c of source.captures) for (const p of a.rings[0]) {
    const x = (p[0] - c.position[0]) * sx, y = (p[1] - c.position[1]) * 111320, heading = c.headingDegrees * Math.PI / 180;
    const forward = x * Math.sin(heading) + y * Math.cos(heading), right = x * Math.cos(heading) - y * Math.sin(heading);
    const f = c.viewport[1] / 2 / Math.tan(c.verticalFovDegreesEstimated * Math.PI / 360), pixel = c.viewport[0] / 2 + right / forward * f;
    assert.ok(pixel >= c.baseSilhouettePixels[0] - 1e-6 && pixel <= c.baseSilhouettePixels[2] + 1e-6);
  }
  assert.equal(a.acceptedTreePosition, null); assert.equal(a.absoluteAccuracyMetres, null); assert.equal(a.groundHeightAssigned, null); assert.equal(a.runtimeActivationAllowed, false);
});
test('source frames, independent dates and reference-only rights remain pinned without current certification', () => {
  for (const c of source.captures) {
    const bytes = fs.readFileSync(c.file), frame = captureDimensions(bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), c.sha256); assert.deepEqual([frame.width, frame.height], c.viewport);
    assert.equal(c.captureMonth, '2024-08'); assert.equal(c.publicationDate, null); assert.equal(c.uploadDate, null); assert.equal(c.silhouetteReviewDate, '2026-11-09'); assert.match(c.rights, /[Rr]esearch|[Rr]eference/);
  }
  assert.equal(source.intervalPolicy.pixelRoundingAllowance, 0); assert.equal(source.currentConditionAccepted, false); assert.equal(source.search.newerDatedExteriorEstablished, false);
});
test('prepared original tree stays above ground, within its declared height and bounded native-free finite wood', () => {
  const a = audit(), tree = prepareCivicBranchTree({...source.tree, position: a.diagnosticCentroid});
  for (const group of [tree.geometry, tree.groups.wood, tree.mediumGroups.leaf]) {
    assert.ok(group.positions.every(Number.isFinite)); assert.ok(group.indices.every(i => Number.isInteger(i) && i >= 0 && i < group.positions.length / 3));
    for (let i = 1; i < group.positions.length; i += 3) assert.ok(group.positions[i] >= 0 && group.positions[i] <= tree.height, 'declared bounds include all near and medium geometry');
  }
  for (const c of tree.colliders) {
    assert.ok(c.minHeight >= 0 && c.height > c.minHeight && c.height - c.minHeight <= .751); assert.equal(c.noDoor, true);
    for (const b of CIVIC_BUILDINGS) if (c.minHeight < b.wallHeight) assert.deepEqual(pc.intersection(c.rings, b.rings), [], 'wood cannot pass through a native body');
  }
  assert.equal(tree.geometry.positions.length / 3 + tree.groups.wood.positions.length / 3, 488);
  assert.equal(tree.mediumGroups.wood.positions.length / 3 + tree.mediumGroups.leaf.positions.length / 3, 380);
  assert.equal(tree.groups.leaf.positions.length, 0, 'high crowns are texture cards, not opaque collision hulls');
});
test('offline receipt reproduces the prepared packet; no public module or live acceptance is emitted', () => {
  const review = read('docs/realism/valco-tree-envelope-review.json');
  for (const [file, hash] of Object.entries(review.inputs)) assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'), hash, file);
  const packet = fs.readFileSync(review.originalTreePreparation.packet);
  assert.equal(createHash('sha256').update(packet).digest('hex'), review.originalTreePreparation.packetSha256);
  assert.deepEqual(JSON.parse(packet).bounds, audit()); assert.equal(JSON.parse(packet).gameplayActivated, false);
  assert.equal(review.runtimeChanged, false); assert.equal(review.activation.allowed, false); assert.equal(review.currentConditionAccepted, false);
  assert.ok(review.originalTreePreparation.nearVertices > 55, 'activation must fund the real construction cost, not exceed the current gate');
  assert.ok(!fs.existsSync('public/game/valco-tree-envelope-data.js'));
});
