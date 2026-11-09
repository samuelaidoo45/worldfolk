import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/game/three.module.js';
import {bounds, project, unproject, inPolygon, segmentDistance, cellKey} from '../scripts/city/geometry.mjs';
import {createEnvironmentModel, ENVIRONMENT_BUDGETS} from '../public/game/environment-model.js';
import {disposeScene} from '../public/game/render-utils.js';
const root = new URL('../', import.meta.url);
test('production grid accounts for every native feature once without calling indexed models accepted', () => {
  const index = JSON.parse(fs.readFileSync(new URL('docs/realism/city-production-index.json', root)));
  const map = JSON.parse(fs.readFileSync(new URL('public/maps/accra-v1/manifest.json', root)));
  for (const [layer, count] of Object.entries(index.counts)) {
    assert.equal(count, map.layers[layer]);
    assert.equal(index.cells.reduce((n, c) => n + c.counts[layer], 0), count);
  }
  assert.equal(index.acceptedBuildings, null);
  assert.ok(index.authoredBuildings > 0 && index.authoredBuildings < index.counts.building);
  assert.equal(new Set(index.cells.map(c => c.id)).size, index.cells.length);
  for (const [file, hash] of Object.entries(index.sourceHashes)) assert.equal(createHash('sha256').update(fs.readFileSync(new URL(file, root))).digest('hex'), hash);
});
test('environment chunks are finite, hash-pinned, bounded and anchored to mapped vegetation polygons', () => {
  const base = new URL('public/game/assets/environment/', root), manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base)));
  const land = JSON.parse(gunzipSync(fs.readFileSync(new URL('public/maps/accra-v1/source-landuse-0.geojson.gz', root))));
  const polygons = new Map(land.features.map(f => [f.id, f]));
  const count = [0, 0, 0], unique = new Set();
  let compressed = 0;
  for (const entry of manifest.chunks) {
    const gz = fs.readFileSync(new URL(entry.url, base)), raw = gunzipSync(gz), data = JSON.parse(raw);
    assert.ok(raw.length <= 32768); assert.equal(raw.length, entry.bytes); assert.equal(gz.length, entry.compressedBytes);
    assert.equal(createHash('sha256').update(raw).digest('hex'), entry.sha256);
    assert.equal(data.estimated, true); assert.equal(data.points.length, entry.count);
    compressed += gz.length;
    for (const row of data.points) {
      assert.equal(row.length, 6); assert.ok(row.every(Number.isFinite));
      const p = [row[2] / 1e7, row[3] / 1e7], source = polygons.get(row[0]);
      assert.ok(source); assert.equal(source.properties.class, ['wood', 'scrub', 'grass'][row[1]]);
      const parts = source.geometry.type === 'Polygon' ? [source.geometry.coordinates] : source.geometry.coordinates;
      assert.ok(parts.some(r => inPolygon(p, r)), 'instance stays inside its source polygon and outside holes');
      assert.equal(cellKey(project(p)), entry.key);
      const key = row.slice(1, 4).join(':'); assert.ok(!unique.has(key)); unique.add(key); count[row[1]]++;
    }
  }
  assert.deepEqual(count, manifest.counts); assert.equal(compressed, manifest.compressedBytes); assert.ok(compressed < 2000000);
  for (const [file, hash] of Object.entries(manifest.sourceHashes)) assert.equal(createHash('sha256').update(fs.readFileSync(new URL(file, root))).digest('hex'), hash);
});
test('build-time geometry respects courtyard holes, segment clearance and regional metre conversion', () => {
  const rings = [[[0,0],[10,0],[10,10],[0,10],[0,0]], [[3,3],[7,3],[7,7],[3,7],[3,3]]];
  assert.ok(inPolygon([1,1], rings)); assert.equal(inPolygon([5,5], rings), false);
  assert.equal(segmentDistance([5,3], [0,0], [10,0]), 3);
  assert.deepEqual(bounds(rings), [0,0,10,10]);
  for (const p of [[-.4,5.4],[-.19,5.6],[.12,5.83]]) assert.ok(Math.hypot(...unproject(project(p)).map((v,i) => v-p[i])) < 1e-12);
});
test('vegetation instances have bounded draws/matrices and collider-aligned trunks, with no lights or animation', () => {
  const origin = [-.2,5.6], rows = Array.from({length: 1800}, (_,i) => [1,i%3,-2000000+(i%60)*100,56000000+Math.floor(i/60)*100,85+i%40,i%360]);
  for (const mobile of [false,true]) {
    const model = createEnvironmentModel(rows, {origin,mobile}), budget = ENVIRONMENT_BUDGETS[mobile?'mobile':'desktop'];
    try {assert.ok(model.cost.draws <= 4); assert.ok(model.cost.matrixBytes <= budget.matrixBytes); assert.ok(model.cost.instanceVertices <= budget.vertices); assert.equal(model.colliders.length, model.cost.counts[0]);
      model.group.traverse(o => {assert.ok(!o.isLight); if(o.isMesh) {assert.ok(o.isInstancedMesh); assert.equal(o.castShadow,false); assert.ok(o.instanceMatrix.array.every(Number.isFinite));}});
      const tree = model.group.children[0], matrix = new T.Matrix4(); tree.getMatrixAt(0,matrix); const p = new T.Vector3().setFromMatrixPosition(matrix), ring=model.colliders[0].rings[0], centre=ring.slice(0,-1).reduce((a,p)=>[a[0]+p[0]/8,a[1]+p[1]/8],[0,0]);
      assert.ok(Math.abs((centre[0]-origin[0])*111320*Math.cos(origin[1]*Math.PI/180)-p.x)<.01);
      assert.ok(Math.abs((origin[1]-centre[1])*111320-p.z)<.01);
    } finally {disposeScene(model.group);}
  }
  assert.throws(() => createEnvironmentModel([[1,0,NaN,0,100,0]],{origin}), /Invalid/);
});

test('bounded environment decode accepts gzip/auto-decoded CDN bodies and rejects corruption/cancellation', async () => {
  const {loadEnvironmentChunk} = await import('../public/game/environment-data.js');
  const base = new URL('../public/game/assets/environment/', import.meta.url), manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base))), entry = manifest.chunks[0], gz = fs.readFileSync(new URL(entry.url, base));
  for (const data of [gz,gunzipSync(gz)]) {
    const chunk = await loadEnvironmentChunk(entry,{base,fetcher:async()=>new Response(data)});
    assert.equal(chunk.points.length,entry.count);
  }
  await assert.rejects(loadEnvironmentChunk(entry,{base,fetcher:async()=>new Response('corrupt')}),/length|checksum/);
  await assert.rejects(loadEnvironmentChunk({...entry,url:'../../outside.json'},{base}),/escapes/);
  const controller=new AbortController();controller.abort();
  await assert.rejects(loadEnvironmentChunk(entry,{base,signal:controller.signal}),/Aborted/);
});
