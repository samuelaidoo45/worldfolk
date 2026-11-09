import test from 'node:test';
import assert from 'node:assert/strict';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareCloseShelter} from '../scripts/realism/civic-close-shelter.mjs';
import {prepareNativeMonoRoof} from '../scripts/realism/native-hip-roof.mjs';
import {CIVIC_BUILDINGS, CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';

const building = CIVIC_BUILDINGS.find(b => b.id === 1764985638);
const seed = {id: 'finance-close-shelter', sourceId: building.id, zone: 'west-south', referenceId: 'finance-close-shelter-2016',
  postWidth: .12, postHeight: 2.7, roofLow: 2.7, roofRise: .55, frontEdgeIndex: 0, boundaryOutset: .45,
  boundaryDepth: .16, plinthHeight: 1.05, railTop: 1.95, boundaryPostHeight: 2.05, bays: 5,
  boundaryColour: '#b9b5a6', railColour: '#9a8c65'};
const clone = value => JSON.parse(JSON.stringify(value));
function roadMask(a, b, width) {
  const dx = (b[0] - a[0]) * 110800, dy = (b[1] - a[1]) * 111320, len = Math.hypot(dx, dy);
  const nx = -dy / len * width / 2, ny = dx / len * width / 2;
  return [[offsetMetres(a,nx,ny),offsetMetres(b,nx,ny),offsetMetres(b,-nx,-ny),offsetMetres(a,-nx,-ny),offsetMetres(a,nx,ny)]];
}
const obstacles = [...CIVIC_BUILDINGS.filter(b => b.id !== building.id).map(b => b.rings),
  ...CIVIC_ROADS.flatMap(r => r.coordinates.slice(1).map((p, i) => roadMask(r.coordinates[i], p, roadWidth(r.class) + .4)))];
const origin = building.rings[0][0], sx = 111320 * Math.cos(origin[1] * Math.PI / 180);
const local = p => [(p[0] - origin[0]) * sx, p[1], (origin[1] - p[2]) * 111320];
function mesh(spec) {
  const geometry = new T.BufferGeometry(), positions = [];
  for (let i = 0; i < spec.positions.length; i += 3) positions.push(...local(spec.positions.slice(i, i + 3)));
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(spec.indices); geometry.computeVertexNormals();
  const result = new T.Mesh(geometry, new T.MeshBasicMaterial({side: T.DoubleSide})); result.updateMatrixWorld(true);
  return result;
}
const dispose = mesh => {mesh.geometry.dispose(); mesh.material.dispose();};

test('four native-corner supports meet the same mono roof while leaving the shelter volume open', () => {
  const before = clone(building), result = prepareCloseShelter(seed, building, obstacles);
  assert.deepEqual(building, before);
  assert.equal(result.posts.length, 4); assert.equal(result.bays.length, 5); assert.equal(result.heldParts.length, 0);
  assert.equal(result.roofCollider.minHeight, 2.7); assert.equal(result.roofCollider.height, 3.25);
  assert.deepEqual(result.roofCollider.rings, building.rings);
  assert.ok(!result.colliders.includes(result.roofCollider), 'caller adds the separately returned roof once');
  for (const post of result.posts) {
    assert.deepEqual(pc.difference(post.rings, building.rings), []);
    assert.ok(post.height >= seed.roofLow && post.height <= seed.roofLow + seed.roofRise);
  }
  const heights = result.posts.map(p => p.height).sort((a, b) => a - b);
  assert.ok(heights[2] - heights[0] > .5, 'high-side supports do not stop short below the sloping roof');
  const center = [0, 1].map(k => building.rings[0].slice(0, -1).reduce((n, p) => n + p[k] / 4, 0));
  assert.ok(areaInside(center, building.rings));
  assert.ok(result.colliders.every(c => !areaInside(center, c.rings)), 'no ground-to-roof blanket body collider');
  const roof = prepareNativeMonoRoof({...building, wallHeight: seed.roofLow, roofRise: seed.roofRise});
  const spec = {positions: roof.surfaceTriangles.flat(2), indices: roof.surfaceTriangles.flatMap((t, i) => [i * 3, i * 3 + 1, i * 3 + 2])};
  const roofMesh = mesh(spec);
  try {
    for (const post of result.posts) {
      const p = local([post.position[0], 5, post.position[1]]);
      const hit = new T.Raycaster(new T.Vector3(...p), new T.Vector3(0, -1, 0), 0, 5).intersectObject(roofMesh)[0];
      assert.ok(hit); assert.ok(Math.abs(hit.point.y - post.height) < .001, 'actual prepared roof and support cap agree');
    }
  } finally {dispose(roofMesh);}
});

test('retained support, plinth, posts and individual rails never cross native road or neighbour exclusions', () => {
  const result = prepareCloseShelter(seed, building, obstacles);
  assert.equal(result.colliders.length, result.parts.length);
  for (const c of result.colliders) {
    assert.ok(Number.isFinite(c.minHeight) && Number.isFinite(c.height) && c.height > c.minHeight);
    assert.equal(c.noDoor, true);
    for (const obstacle of obstacles) assert.deepEqual(pc.intersection(c.rings, obstacle), [], c.id);
    assert.ok(result.parts.some(p => p.id === c.id && p.height === c.height && p.minHeight === c.minHeight));
  }
  assert.equal(result.parts.filter(p => p.kind === 'boundary-picket').length, 30);
  assert.equal(result.parts.filter(p => p.kind === 'boundary-rail').length, 10);
  const upper = result.parts.filter(p => p.minHeight > 0);
  assert.ok(upper.every(p => p.kind === 'boundary-picket' || p.kind === 'boundary-rail'));
  assert.ok(result.parts.filter(p => p.kind === 'boundary-rail').every(p => p.height - p.minHeight < .036), 'upper infill has actual thin height bands, not a full invisible panel');
});

test('conflicting complete bays and supports are held without relocating native shapes', () => {
  const baseline = prepareCloseShelter(seed, building, obstacles), blockedBay = baseline.bays[0].rings;
  const blockedSupport = baseline.posts[0].rings;
  const before = clone(building), result = prepareCloseShelter(seed, building, [...obstacles, blockedBay, blockedSupport]);
  assert.deepEqual(building, before); assert.deepEqual(result.roofCollider.rings, before.rings);
  assert.equal(result.posts.length, 3);
  assert.ok(result.bays.length < baseline.bays.length);
  assert.ok(result.heldParts.some(p => p.id.endsWith(':support:0')));
  assert.ok(result.heldParts.some(p => p.id.endsWith(':boundary-bay:0')));
  for (const c of result.colliders) {
    assert.deepEqual(pc.intersection(c.rings, blockedBay), [], 'held bay has no hidden collider fragment');
    assert.deepEqual(pc.intersection(c.rings, blockedSupport), []);
  }
});

test('near and distant support/infill geometry is bounded original solid-slot data with matching physical top levels', () => {
  const result = prepareCloseShelter(seed, building, obstacles);
  assert.ok(result.geometry.positions.length / 3 <= 1100);
  assert.ok(result.mediumGeometry.positions.length < result.geometry.positions.length);
  assert.equal(result.currentAppearanceVerified, false); assert.equal(result.publicAdmissionVerified, false);
  const north = new T.Vector3(result.normal[0], 0, -result.normal[1]);
  for (const spec of [result.geometry, result.mediumGeometry]) {
    assert.ok(spec.positions.every(Number.isFinite)); assert.ok(spec.colors.every(Number.isFinite));
    assert.equal(spec.colors.length, spec.positions.length); assert.equal(spec.uv.length, spec.positions.length / 3 * 2);
    assert.ok(spec.indices.every(i => Number.isInteger(i) && i >= 0 && i < spec.positions.length / 3));
    for (let i = 0; i < spec.uv.length; i += 2) assert.deepEqual(spec.uv.slice(i, i + 2), style.solid, 'no extra texture/atlas patch');
    const model = mesh(spec);
    try {
      for (const post of result.posts) {
        const p = local([post.position[0], 5, post.position[1]]);
        const hit = new T.Raycaster(new T.Vector3(...p), new T.Vector3(0, -1, 0), 0, 5).intersectObject(model)[0];
        assert.ok(hit); assert.ok(Math.abs(hit.point.y - post.height) < .001);
      }
      const plinth = result.parts.find(p => p.kind === 'boundary-plinth'), ring = plinth.rings[0];
      const p = [0, 1].map(k => ring.slice(0, -1).reduce((sum, p) => sum + p[k] / 4, 0));
      const origin = new T.Vector3(...local([p[0], .5, p[1]])).addScaledVector(north, 1);
      const hit = new T.Raycaster(origin, north.clone().negate(), 0, 2).intersectObject(model)[0];
      assert.ok(hit, 'actual pale plinth remains at both distances');
    } finally {dispose(model);}
  }
});
