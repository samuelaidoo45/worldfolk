import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {bearingTo,projectOnSegment} from '../public/game/motion.js';
const read = file => JSON.parse(fs.readFileSync(file));
const native = read('docs/realism/trade-west-boundary-native.json');
const review = read('docs/realism/trade-west-boundary-review.json');
// osmium's area serialization can rotate/reverse a closed raw way. Compare
// every exact undirected edge, without rounding, dropping or moving a vertex.
const ringEdges = ring => ring.slice(1).map((b,i) => JSON.stringify([ring[i],b].map(p => JSON.stringify(p)).sort())).sort();
const feature = (file,id) => JSON.parse(gunzipSync(fs.readFileSync(file))).features.find(f => f.id === id);

test('western boundary snapshot retains full native node/way identity and every active coordinate without clipping', () => {
  for (const [file,hash] of Object.entries(review.inputSha256)) {
    assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,file);
  }
  assert.equal(native.sourceSha256,read('docs/realism/map-source-candidate.json').sha256);
  assert.deepEqual(native.missingCoordinateWays,[]);
  assert.ok(native.selectedNodes <= native.selectedNodeBudget);
  for (const road of review.roads) {
    const way = native.ways.find(w => w.osmType === 'way' && w.osmId === road.osmId);
    assert.deepEqual(way.coordinates,feature(road.sourceFile,road.osmId).geometry.coordinates);
    assert.equal(way.coordinates.length,way.nodeIds.length);
  }
  for (const way of native.ways.filter(w => w.tags.building)) {
    assert.deepEqual(ringEdges(way.coordinates),ringEdges(feature('public/maps/accra-v1/source-building-1.geojson.gz',way.osmId * 2).geometry.coordinates[0]));
  }
  const service = native.ways.find(w => w.osmId === 1080265814);
  assert.ok(service.coordinates[0][0] < native.bounds[0],'whole parent extends beyond review rectangle');
  assert.equal(native.activated,false);
});

test('mapped gate is a node on the retained service way and never an invented red-gate building binding', () => {
  assert.equal(native.barrierNodes.length,1);
  assert.equal(native.ways.filter(w => w.tags.barrier).length,0);
  const gate = native.barrierNodes[0];
  assert.equal(gate.osmType,'node');
  assert.equal(gate.osmId,9901764852);
  assert.deepEqual(gate.tags,{barrier:'gate'});
  const parents = native.ways.filter(w => w.nodeIds.includes(gate.osmId));
  assert.deepEqual(parents.map(w => w.osmId),review.gate.parentWayIds);
  assert.equal(parents[0].tags.highway,'service');
  assert.equal(parents[0].nodeIds[review.gate.pointIndex],gate.osmId);
  assert.deepEqual(parents[0].coordinates[review.gate.pointIndex],gate.position);
  assert.deepEqual(gate.position,review.gate.position);
  assert.equal(review.gate.buildingSourceId,null);
  assert.equal(review.gate.redGateBindingAccepted,false);
  assert.equal(review.gate.constructed,false);
  assert.ok(Math.abs(bearingTo(review.street.camera,gate.position)-269.27992178796205)<1e-9);
});

test('missing source surface/width/access and native endpoint gap cannot become paving or admission evidence', () => {
  const service = native.ways.find(w => w.osmId === 1080265814);
  const main = native.ways.find(w => w.osmId === 522486267);
  for (const key of ['surface','width','access']) assert.equal(service.tags[key],undefined);
  assert.equal(feature(review.roads[1].sourceFile,service.osmId).properties.surface,'paved');
  assert.equal(review.roads[1].rawSurface,null);
  assert.equal(review.roads[1].widthVerified,false);
  assert.ok(!service.nodeIds.some(id => main.nodeIds.includes(id)));
  const endpoint = service.coordinates.at(-1);
  const distance = Math.min(...main.coordinates.slice(1).map((b,i) => projectOnSegment(endpoint,main.coordinates[i],b).distance));
  assert.ok(Math.abs(distance-9.24029478405913)<1e-9);
  for (const key of ['leafWidthMetres','leafHeightMetres','orientationDegrees','currentOpenClosedState','accessPermission']) assert.equal(review.gate[key],null);
});

test('map freshness and historical street review do not certify current boundaries or activate a route obstacle', () => {
  assert.equal(review.map.dataThrough,native.sourceDataThrough);
  assert.equal(review.map.mapEditIsImageCapture,false);
  assert.equal(review.street.captureMonth,'2024-09');
  for (const record of [review.map,review.street]) {
    for (const key of ['captureDate','publicationDate','uploadDate']) assert.equal(record[key],null);
    assert.equal(record.reviewDate,'2026-11-02');
  }
  for (const value of Object.values(review.safety)) assert.equal(value,false);
  assert.equal(review.gate.constructed,false);
  assert.equal(review.status,'native-gate-connected-visual-boundaries-unregistered');
});
