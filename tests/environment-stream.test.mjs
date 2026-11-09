import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnvironmentStream, ENVIRONMENT_STREAM_LIMITS} from '../public/game/environment-stream.js';
import {loadEnvironmentManifest} from '../public/game/environment-data.js';
import {createEnvironmentModel} from '../public/game/environment-model.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {planLandmarkStream, STREAM_BUDGETS} from '../public/game/world-streaming.js';
import {worldEntryReadiness} from '../public/game/world-entry.js';
import {disposeScene} from '../public/game/render-utils.js';
const flush = () => new Promise(resolve => setImmediate(resolve));
const origin = [-.2, 5.6], frame = {origin, longitudeScale: 110785.866, latitudeScale: 111320};
const point = (x, y = 128) => [origin[0] + x / frame.longitudeScale, origin[1] + y / frame.latitudeScale];
const fixture = (size = 40) => ({schemaVersion: 1, version: '0123456789abcdef', cellMetres: 256, frame,
  chunks: Array.from({length: size}, (_, x) => ({key: `${x}_0`, url: `./0123456789abcdef/${x}.json.gz`, count: 1, bytes: 100, sha256: '0'.repeat(64)}))});
const data = entry => {const x = Number(entry.key.split('_')[0]), p = point(x * 256 + 96); return {key: entry.key, points: [[1, 0, Math.round(p[0] * 1e7), Math.round(p[1] * 1e7), 100, 0]]};};
function harness(options = {}) {
  const commits = [], releases = [], stages = [];
  const stream = createEnvironmentStream({loadManifest: async () => fixture(), loadChunk: async entry => data(entry),
    stage: async (rows, params) => {const model = {rows, params, cost: {instanceVertices: rows.length * 390, draws: 2}}; stages.push(model); return model;},
    activate: model => commits.push(model), release: model => {assert.ok(!releases.includes(model), 'dispose exactly once'); releases.push(model);}, ...options});
  return {stream, commits, releases, stages};
}
async function settle(stream, position, time = 0) {
  stream.update(position, time);
  await flush(); stream.update(position, time + 300);
  for (let i = 0; i < 5; i++) {await flush(); stream.pump();}
}

test('nearby chunks stage behind preparation, commit atomically on pump and respect existing budgets', async () => {
  const h = harness(); await settle(h.stream, point(128));
  assert.ok(h.stream.snapshot().ready); assert.ok(h.stream.snapshot().selected <= 9);
  assert.equal(h.stream.snapshot().peakRequests, 2); assert.equal(h.commits.length, 1);
  const first = h.stream.model;
  h.stream.update(point(180), 600); await flush(); h.stream.pump(); await flush();
  assert.equal(h.stream.model, first, 'prepared replacement is not published by a promise callback');
  h.stream.pump(); assert.notEqual(h.stream.model, first); assert.deepEqual(h.releases, [first]);
  const items = Array.from({length: 25}, (_, i) => ({data: {id: `${i}`, position: point(i * 5)}, cost: {vertices: 100000, draws: 25}}));
  for (const mobile of [false, true]) {
    const reserved = ENVIRONMENT_STREAM_LIMITS[mobile ? 'mobile' : 'desktop'];
    const plan = planLandmarkStream(items, origin, {mobile, reserved});
    assert.ok(plan.usage.vertices + reserved.vertices <= STREAM_BUDGETS[mobile ? 'mobile' : 'desktop'].vertices);
    assert.ok(plan.usage.draws + reserved.draws <= STREAM_BUDGETS[mobile ? 'mobile' : 'desktop'].draws);
  }
  h.stream.close(); assert.equal(h.stream.snapshot().cached, 0); assert.equal(h.stream.snapshot().decodedBytes, 0); assert.equal(h.stream.snapshot().pending, 0);
});

test('rapid travel and leave discard old requests without doubling concurrency or publishing stale geometry', async () => {
  const pending = [], h = harness({loadChunk: (entry, {signal}) => new Promise(resolve => pending.push({entry, signal, resolve}))});
  h.stream.update(point(128), 0); await flush(); h.stream.update(point(128), 300); await flush();
  assert.equal(pending.length, 2);
  h.stream.update(point(3000), 600); assert.ok(pending.every(p => p.signal.aborted));
  assert.equal(h.stream.snapshot().requests, 2);
  for (const request of pending.slice()) request.resolve(data(request.entry));
  await flush(); assert.equal(pending.length, 4); assert.equal(h.stream.snapshot().cached, 0);
  for (const request of pending.slice(2)) request.resolve(data(request.entry));
  await flush(); h.stream.pump(); await flush(); h.stream.pump();
  assert.ok(h.commits.every(model => !model || model.origin[0] > point(2900)[0]));
  assert.ok(h.stream.snapshot().peakRequests <= 2);
  h.stream.clear(); assert.equal(h.stream.model, null); assert.equal(h.stream.snapshot().cached, 0);
  for (const request of pending) request.resolve(data(request.entry));
  await flush(); assert.equal(h.stream.snapshot().cached, 0); h.stream.close();
});

test('cancelled asynchronous construction releases once and never activates after exit', async () => {
  let finish; const h = harness({stage: () => new Promise(resolve => {finish = resolve;})});
  h.stream.update(point(128), 0); await flush(); h.stream.update(point(128), 300); await flush(); h.stream.pump(); await flush();
  assert.equal(typeof finish, 'function'); h.stream.clear(); const model = {cost: {}}; finish(model);
  await flush(); h.stream.pump(); assert.deepEqual(h.releases, [model]); assert.deepEqual(h.commits, []); h.stream.close();
});

test('small movements which only reorder nearby cells do not rebuild vegetation', async () => {
  const h = harness({loadManifest: async () => fixture(2)});
  await settle(h.stream, point(250)); const model = h.stream.model, stages = h.stages.length;
  h.stream.update(point(262), 700); await flush(); h.stream.pump(); await flush(); h.stream.pump();
  assert.equal(h.stream.model, model); assert.equal(h.stages.length, stages); assert.ok(h.stream.snapshot().ready);
  h.stream.close();
});

test('a late trunk inside the current player position is discarded before visual or collision publication', async () => {
  for (const clearance of [4, 8]) {
  let finish; const h = harness({stage: () => new Promise(resolve => {finish = resolve;})});
  h.stream.update(point(128), 0, true, [point(128)]); await flush(); h.stream.update(point(128), 300, true, [point(128)]); await flush(); h.stream.pump(); await flush();
  h.stream.update(point(140), 600, true, [[...point(140), clearance]]);
  const model = {treePositions: [point(clearance === 8 ? 146 : 140)], cost: {}}; finish(model); await flush(); h.stream.pump();
  assert.deepEqual(h.commits, []); assert.deepEqual(h.releases, [model]); assert.equal(h.stream.snapshot().ready, false);
  h.stream.close();
  }
});

test('long travel bounds decoded residency; areas without vegetation need no model or reservation', async () => {
  for (const mobile of [false, true]) {
    const h = harness({mobile});
    for (let i = 0; i < 20; i++) await settle(h.stream, point(i * 256 + 128), i * 1000);
    const limit = ENVIRONMENT_STREAM_LIMITS[mobile ? 'mobile' : 'desktop'];
    assert.ok(h.stream.snapshot().cached <= limit.cache); assert.ok(h.stream.snapshot().decodedBytes <= limit.cache * 32768);
    await settle(h.stream, point(20000), 30000); assert.ok(h.stream.snapshot().ready); assert.equal(h.stream.model, null);
    assert.deepEqual(h.stream.reservation, {vertices: 0, draws: 0}); h.stream.close();
  }
});

test('download failures block prepared entry and retry with backoff instead of revealing missing scenery', async () => {
  let attempts = 0; const h = harness({loadManifest: async () => fixture(1), loadChunk: async entry => {if (++attempts === 1) throw Error('offline'); return data(entry);}});
  await settle(h.stream, point(128)); assert.ok(h.stream.snapshot().error); assert.equal(h.stream.snapshot().ready, false);
  h.stream.update(point(128), 1000); await flush(); assert.equal(attempts, 1);
  await settle(h.stream, point(128), 6000); assert.equal(attempts, 2); assert.ok(h.stream.snapshot().ready); h.stream.close();
  const base = {bootstrap: true, plan: {selected: []}, actors: [], preparation: {}, pbr: {textures: 0, loaded: 0, skyReady: true}, architectureSeen: true, scenerySeen: true, ambient: {}};
  assert.equal(worldEntryReadiness({...base, vegetation: {ready: false}}).ready, false);
  assert.equal(worldEntryReadiness({...base, vegetation: {ready: false, error: true}}).error, true);
  assert.equal(worldEntryReadiness({...base, vegetation: {ready: true}}).ready, true);
});

test('manifest loading is local, bounded and validates duplicate/escaping entries', async () => {
  const options = object => ({base: new URL('https://example.org/assets/environment/'), fetcher: async () => new Response(JSON.stringify(object))});
  assert.equal((await loadEnvironmentManifest(options(fixture()))).chunks.length, 40);
  const duplicate = fixture(); duplicate.chunks.push(duplicate.chunks[0]); await assert.rejects(loadEnvironmentManifest(options(duplicate)), /entry/);
  const escape = fixture(); escape.chunks[0].url = '../outside'; await assert.rejects(loadEnvironmentManifest(options(escape)), /prefix/);
  const invalidFrame = fixture(); invalidFrame.frame = {...frame, longitudeScale: 1e300}; await assert.rejects(loadEnvironmentManifest(options(invalidFrame)), /frame/);
  await assert.rejects(loadEnvironmentManifest({fetcher: async () => new Response(new Uint8Array(524289))}), /budget/);
});

test('visible trunks publish collision immediately, preserve buildings, ignore doors and clear atomically', () => {
  const treePoint = point(128), rows = [[1, 0, Math.round(treePoint[0] * 1e7), Math.round(treePoint[1] * 1e7), 100, 0]];
  const model = createEnvironmentModel(rows, {origin});
  const physics = createBuildingPhysics({queryRenderedFeatures: () => [], project: () => ({x: 0, y: 0})}); physics.refresh(origin);
  try {
    const before = physics.count; physics.setEnvironmentColliders(model.colliders);
    assert.equal(physics.count, before + 1); assert.equal(physics.collision(treePoint, .28, 0)?.id, model.colliders[0].id);
    assert.equal(physics.collision(treePoint, .28, 8), null, 'ground trunk does not block an elevated deck');
    assert.equal(physics.nearestDoor(treePoint), null);
    physics.setEnvironmentColliders([]); assert.equal(physics.count, before); assert.equal(physics.collision(treePoint, .28, 0), null);
  } finally {disposeScene(model.group);}
});
