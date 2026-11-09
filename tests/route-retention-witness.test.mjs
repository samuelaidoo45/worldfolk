import test from 'node:test';
import assert from 'node:assert/strict';
import {compareRouteRetention, routePointKey, witnessRouteOnGraph} from '../scripts/city/route-retention-witness.mjs';
import {T3_WORKS_RING} from '../public/game/airport-access-data.js';
import {checkRouteSourcePins} from '../scripts/city/verify-map-route-retention.mjs';
import {ACTIVE_MAP_RELEASE} from '../public/game/map-release.js';

const a = [-.18, 5.56], b = [-.179, 5.56], c = [-.178, 5.561], d = [-.178, 5.56];
const base = () => ({nodes: [a, b, c, d], edges: [[0, 1, 100, 10, 7, 0], [1, 2, 140, 10, 7, 1]], names: ['A', 'B'], restrictions: []});
const native = {nodeIds: [100, 101, 102, 103], wayIds: [800, 801]};
const clone = x => JSON.parse(JSON.stringify(x));
function encode(points) {
  let lastLat = 0, lastLng = 0, encoded = '';
  for (const p of points) {
    const [lng, lat] = routePointKey(p).split(',').map(Number);
    for (const delta of [lat - lastLat, lng - lastLng]) {
      let v = delta < 0 ? -delta * 2 - 1 : delta * 2;
      while (v >= 32) { encoded += String.fromCharCode((v % 32) + 95); v = Math.floor(v / 32); }
      encoded += String.fromCharCode(v + 63);
    }
    lastLat = lat; lastLng = lng;
  }
  return encoded;
}

test('graph witness preserves the route and records native directed topology without accepting migration', () => {
  const old = base(), next = base(), coordinates = [a, b, c], before = JSON.stringify({old, next, coordinates});
  const proof = compareRouteRetention(coordinates, old, next, {targetProvenance: native});
  assert.equal(proof.status, 'route-retained-at-encoding-precision');
  assert.equal(proof.accepted, false); assert.equal(proof.mapActivationAccepted, false); assert.equal(proof.geometryChanged, false);
  assert.deepEqual(proof.to.chain.map(x => [x.nativeFrom, x.nativeTo, x.nativeWay]), [[100, 101, 800], [101, 102, 801]]);
  assert.equal(JSON.stringify({old, next, coordinates}), before);
});

test('one-way, pedestrian-only and mode-specific graph access cannot be bypassed', () => {
  const g = base(); g.edges[0][4] = 5;
  assert.equal(witnessRouteOnGraph([b, a], g).status, 'held');
  assert.equal(witnessRouteOnGraph([b, a], g, {mode: 'walking'}).status, 'represented-permitted-chain');
  g.edges[0][4] = 4;
  assert.equal(witnessRouteOnGraph([a, b], g).status, 'held');
  assert.equal(witnessRouteOnGraph([a, b], g, {mode: 'walking'}).status, 'represented-permitted-chain');
  assert.equal(witnessRouteOnGraph([a, b], g, {mode: 'flying'}).reason, 'unsupported-mode');
});

test('no and only restrictions are evaluated at the actual graph node with incoming way state', () => {
  const g = base(); g.edges.push([1, 3, 100, 10, 7, 2]); g.names.push('C');
  g.restrictions = [[0, 1, 1, 'no_right_turn']];
  assert.equal(witnessRouteOnGraph([a, b, c], g).status, 'held');
  assert.equal(witnessRouteOnGraph([a, b, d], g).status, 'represented-permitted-chain');
  g.restrictions = [[0, 1, 1, 'only_straight_on']];
  assert.equal(witnessRouteOnGraph([a, b, c], g).status, 'represented-permitted-chain');
  assert.equal(witnessRouteOnGraph([a, b, d], g).status, 'held');
  assert.equal(witnessRouteOnGraph([a, b, d], g, {mode: 'walking'}).status, 'represented-permitted-chain');
});

test('coincident separate native nodes cannot join a bridge or splice disconnected roads', () => {
  const g = base(); g.nodes.push([...b]); g.edges[1][0] = 4;
  assert.equal(witnessRouteOnGraph([a, b, c], g).status, 'held');
  g.edges[1][0] = 1;
  assert.equal(witnessRouteOnGraph([a, b, c], g).status, 'represented-permitted-chain');
});

test('packed intermediate shape is matched in full, never replaced by its endpoint chord', () => {
  const compact = {nodes: [a, c], edges: [[0, 1, 250, 10, 7, 0, encode([a, b, c])]], names: ['Curve'], restrictions: []};
  assert.equal(witnessRouteOnGraph([a, b, c], compact).status, 'represented-permitted-chain');
  assert.equal(witnessRouteOnGraph([a, c], compact).status, 'held');
  assert.equal(witnessRouteOnGraph([c, b, a], compact).status, 'represented-permitted-chain');
  assert.throws(() => witnessRouteOnGraph([a, b, c], {...compact, edges: [[0, 1, 250, 10, 7, 0, encode([b, c])]]}), /endpoints/);
});

test('missing or moved roads hold the original path rather than recomputing an alternative', () => {
  const old = base(), next = base(); next.edges = [[0, 3, 100, 10, 7, 0], [3, 2, 100, 10, 7, 1]];
  const result = compareRouteRetention([a, b, c], old, next, {targetProvenance: native});
  assert.equal(result.status, 'held'); assert.equal(result.from.status, 'represented-permitted-chain');
  assert.equal(result.to.reason, 'no-permitted-connected-chain'); assert.equal(result.geometryChanged, false);
});

test('existing T3 closure rejects even segments whose two endpoints are outside the cordon', () => {
  const centre = T3_WORKS_RING.slice(0, 4).reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
  const west = [centre[0] - .003, centre[1]], east = [centre[0] + .003, centre[1]];
  const g = {nodes: [west, east], edges: [[0, 1, 600, 10, 7, 0]], names: ['Fixture'], restrictions: []};
  assert.equal(witnessRouteOnGraph([west, east], g).reason, 'route-crosses-existing-t3-closure');
});

test('six-decimal encoding is explicit, tie-even and cannot erase a degenerate route segment', () => {
  assert.equal(routePointKey([.0000005, .0000015]), '0,2');
  assert.equal(routePointKey([-.0000005, -.0000015]), '0,-2');
  assert.equal(witnessRouteOnGraph([a, [a[0] + .00000001, a[1]]], base()).reason, 'route-degenerate-at-encoding-precision');
  assert.equal(witnessRouteOnGraph([[NaN, 5], b], base()).reason, 'invalid-route');
  assert.equal(witnessRouteOnGraph(Array.from({length: 20001}, () => a), base()).reason, 'invalid-route');
});

test('corrupt topology, native identity tables and malformed packed shapes fail closed', () => {
  const g = base(), bad = clone(native); bad.nodeIds[1] = bad.nodeIds[0];
  assert.throws(() => witnessRouteOnGraph([a, b], g, {provenance: bad}), /provenance/);
  g.edges[0][1] = 99; assert.throws(() => witnessRouteOnGraph([a, b], g), /edge/);
  const malformed = base(); malformed.edges[0].push('~');
  assert.throws(() => witnessRouteOnGraph([a, b], malformed), /Truncated/);
  const strange = base(); strange.restrictions.push([0, 1, 1, 'unknown']);
  assert.throws(() => witnessRouteOnGraph([a, b], strange), /restriction/);
});

test('the actual packed graph view retains curved geometry and rejects corrupt shape offsets', () => {
  const shapeBytes = new TextEncoder().encode(encode([a, b, c]));
  const g = {nodeData: new Float64Array([...a, ...c]), edgeData: new Uint32Array([0, 1, 25000, 1000, 7, 0]),
    shapeOffsets: new Uint32Array([0, shapeBytes.length]), shapeBytes, names: ['Curve'], restrictions: []};
  assert.equal(witnessRouteOnGraph([a, b, c], g).status, 'represented-permitted-chain');
  assert.equal(witnessRouteOnGraph([a, c], g).status, 'held');
  assert.equal(witnessRouteOnGraph([c, b, a], g).status, 'represented-permitted-chain');
  g.shapeOffsets[1]++;
  assert.throws(() => witnessRouteOnGraph([a, b, c], g), /packed/);
});

test('source evidence binds exact native audit, graph, provenance, package, date and immutable release', () => {
  const hash = 'a'.repeat(64), input = 'b'.repeat(64), recipe = 'c'.repeat(64), url = 'https://example.org/ghana-261022.osm.pbf', through = '2026-10-22T20:21:33Z';
  const bundle = {bundleId: 'accra-fixture-v3', sourceSha256: hash, source: url, sourceDataThrough: through, inputSha256: {'source.json': input, 'graph.json': input}};
  const audit = {sourceSha256: hash, sourceUrl: url, sourceDataThrough: through, status: 'represented-native-edges-and-coast-witnessed', mapActivationAccepted: false, auditScriptSha256: recipe,
    inputSha256: {'source.json': input, 'graph.json': input, 'graph-provenance.json': input}};
  const args = {active: {sourceSha256: ACTIVE_MAP_RELEASE.sourceSha256, bounds: [...ACTIVE_MAP_RELEASE.bounds]}, candidate: {sha256: hash, source: url}, bundle, audit,
    pin: {sha256: hash, url, providerDataThrough: through}, hashes: {candidateSource: input, nativeGraph: input, nativeProvenance: input}, auditRecipeSha256: recipe};
  assert.doesNotThrow(() => checkRouteSourcePins(args));
  for (const change of [
    a => { a.hashes.nativeGraph = hash; },
    a => { a.hashes.nativeProvenance = hash; },
    a => { a.bundle.inputSha256['graph.json'] = hash; },
    a => { a.audit.auditScriptSha256 = hash; },
    a => { a.bundle.bundleId = ACTIVE_MAP_RELEASE.id; },
    a => { a.audit.sourceDataThrough = '2026-10-01T00:00:00Z'; },
    a => { delete a.candidate.sha256; delete a.audit.sourceSha256; delete a.bundle.sourceSha256; delete a.pin.sha256; },
    a => { a.pin.url = url.replace('261022', 'latest'); },
  ]) { const changed = clone(args); change(changed); assert.throws(() => checkRouteSourcePins(changed)); }
});
