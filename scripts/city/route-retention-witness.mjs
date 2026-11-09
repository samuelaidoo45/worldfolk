// Offline graph evidence only: never snaps, replaces a route, updates a save or
// certifies photographic/public access. Inputs must be pinned by the caller.
import {crossesT3Works} from '../../public/game/airport-access-data.js';
import {transitionDigest} from './saved-map-transition.mjs';
import {createHash} from 'node:crypto';

const MAX_POINTS = 20000;
const MAX_STATES = 100000;
const MAX_MATCHED_EDGES = 50000;
const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
  && p[0] >= -180 && p[0] <= 180 && p[1] >= -85 && p[1] <= 85;
const held = reason => ({status: 'held', reason, accepted: false});

// The existing Python graph packer uses round(coord * 1e6), ties to even.
// Retain that encoding, including negative half ties; don't use a broad snap.
function roundEven(value) {
  const floor = Math.floor(value), fraction = value - floor;
  return fraction === .5 ? floor + (floor % 2 !== 0 ? 1 : 0) : Math.round(value);
}
export const routePointKey = p => p.map(v => roundEven(v * 1e6)).join(',');
const segmentKey = (a, b) => a + '>' + b;

function decodeShape(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 131072) throw Error('Invalid bounded graph shape');
  const points = [];
  let offset = 0, lat = 0, lng = 0;
  while (offset < encoded.length) {
    const values = [];
    for (let axis = 0; axis < 2; axis++) {
      let value = 0, shift = 0, part;
      do {
        if (offset >= encoded.length || shift > 30) throw Error('Truncated or overflowing graph shape');
        part = encoded.charCodeAt(offset++) - 63;
        if (part < 0 || part > 63) throw Error('Invalid graph shape character');
        value += (part & 31) * 2 ** shift;
        shift += 5;
      } while (part >= 32);
      values.push(value % 2 ? -(value + 1) / 2 : value / 2);
    }
    lat += values[0]; lng += values[1];
    const point = [lng / 1e6, lat / 1e6];
    if (!validPoint(point) || points.length >= MAX_POINTS) throw Error('Invalid graph shape extent');
    points.push(point);
  }
  if (points.length < 2) throw Error('Empty graph shape');
  return points;
}

function validateGraph(graph, provenance) {
  if (!graph || !Array.isArray(graph.names) || graph.names.length > 300000
    || !Array.isArray(graph.restrictions) || graph.restrictions.length > 50000) throw Error('Invalid bounded routing graph');
  let nodeCount, edgeCount, nodeAt, edgeAt, shapeAt;
  if (graph.nodeData instanceof Float64Array && graph.edgeData instanceof Uint32Array) {
    nodeCount = graph.nodeData.length / 2; edgeCount = graph.edgeData.length / 6;
    if (!Number.isInteger(nodeCount) || !Number.isInteger(edgeCount)
      || !(graph.shapeOffsets instanceof Uint32Array) || graph.shapeOffsets.length !== edgeCount + 1
      || !(graph.shapeBytes instanceof Uint8Array) || graph.shapeOffsets[0] !== 0
      || graph.shapeOffsets[edgeCount] !== graph.shapeBytes.length) throw Error('Invalid packed routing graph');
    for (let i = 1; i <= edgeCount; i++) if (graph.shapeOffsets[i] < graph.shapeOffsets[i - 1]) throw Error('Invalid packed shape offsets');
    const decoder = new TextDecoder('utf-8', {fatal: true});
    nodeAt = i => [graph.nodeData[i * 2], graph.nodeData[i * 2 + 1]];
    edgeAt = i => { const o = i * 6; return [graph.edgeData[o], graph.edgeData[o + 1], graph.edgeData[o + 2] / 100, graph.edgeData[o + 3] / 100, graph.edgeData[o + 4], graph.edgeData[o + 5]]; };
    shapeAt = i => decoder.decode(graph.shapeBytes.subarray(graph.shapeOffsets[i], graph.shapeOffsets[i + 1]));
  } else if (Array.isArray(graph.nodes) && Array.isArray(graph.edges)) {
    nodeCount = graph.nodes.length; edgeCount = graph.edges.length;
    nodeAt = i => graph.nodes[i]; edgeAt = i => graph.edges[i]; shapeAt = i => graph.edges[i][6];
  } else throw Error('Invalid bounded routing graph');
  if (!nodeCount || nodeCount > 2000000 || edgeCount > 2500000) throw Error('Routing graph budget exceeded');
  for (let i = 0; i < nodeCount; i++) if (!validPoint(nodeAt(i))) throw Error('Invalid graph node');
  if (provenance && (!Array.isArray(provenance.nodeIds) || provenance.nodeIds.length !== nodeCount
    || !Array.isArray(provenance.wayIds) || provenance.wayIds.length !== graph.names.length
    || ![provenance.nodeIds, provenance.wayIds].every(ids => ids.every(n => Number.isSafeInteger(n) && n > 0) && new Set(ids).size === ids.length))) {
    throw Error('Invalid native graph provenance');
  }
  const validNode = n => Number.isSafeInteger(n) && n >= 0 && n < nodeCount;
  const validWay = n => Number.isSafeInteger(n) && n >= 0 && n < graph.names.length;
  for (let i = 0; i < edgeCount; i++) {
    const e = edgeAt(i);
    if (!Array.isArray(e) || ![6, 7].includes(e.length) || !validNode(e[0]) || !validNode(e[1]) || e[0] === e[1]
      || !Number.isFinite(e[2]) || e[2] <= 0 || !Number.isFinite(e[3]) || e[3] < 0
      || !Number.isSafeInteger(e[4]) || e[4] < 1 || e[4] > 7 || !validWay(e[5])
      || e.length === 7 && typeof e[6] !== 'string') throw Error('Invalid routing edge');
  }
  const rules = new Map();
  for (const r of graph.restrictions) {
    if (!Array.isArray(r) || r.length !== 4 || !validWay(r[0]) || !validNode(r[1]) || !validWay(r[2])
      || typeof r[3] !== 'string' || !/^(no|only)_/.test(r[3])) throw Error('Unsupported turn restriction');
    const key = r[1] + ':' + r[0];
    if (!rules.has(key)) rules.set(key, []);
    rules.get(key).push(r);
  }
  return {rules, nodeAt, edgeAt, shapeAt, edgeCount};
}

// Matching uses graph node identity, not merely coincident coordinates. Two
// crossing roads/bridge levels with separate native nodes cannot be spliced.
export function witnessRouteOnGraph(coordinates, graph, {mode = 'driving', provenance = null} = {}) {
  if (!['driving', 'walking'].includes(mode)) return held('unsupported-mode');
  if (!Array.isArray(coordinates) || coordinates.length < 2 || coordinates.length > MAX_POINTS || !coordinates.every(validPoint)) return held('invalid-route');
  const keys = coordinates.map(routePointKey);
  if (keys.some((key, i) => i && key === keys[i - 1])) return held('route-degenerate-at-encoding-precision');
  if (coordinates.slice(1).some((p, i) => crossesT3Works(coordinates[i], p))) return held('route-crosses-existing-t3-closure');
  const {rules, nodeAt, edgeAt, shapeAt, edgeCount} = validateGraph(graph, provenance);
  const wanted = new Set(keys.slice(1).map((key, i) => segmentKey(keys[i], key)));
  const adjacency = new Map(), startNodes = new Set();
  let scanned = 0, matched = 0;
  function add(arc) {
    if (++matched > MAX_MATCHED_EDGES * 2) throw Error('Route evidence edge budget exceeded');
    if (!adjacency.has(arc.from)) adjacency.set(arc.from, []);
    adjacency.get(arc.from).push(arc);
    if (arc.keys[0] === keys[0]) startNodes.add(arc.from);
  }
  for (let id = 0; id < edgeCount; id++) {
    const e = edgeAt(id); scanned++;
    if (!(e[4] & (mode === 'walking' ? 4 : 3))) continue;
    const encoded = shapeAt(id), shape = encoded ? decodeShape(encoded) : [nodeAt(e[0]), nodeAt(e[1])];
    const points = shape.map(routePointKey);
    if (points[0] !== routePointKey(nodeAt(e[0])) || points.at(-1) !== routePointKey(nodeAt(e[1]))) throw Error('Graph shape endpoints differ from graph nodes');
    if (points.some((key, i) => i && key === points[i - 1])) continue;
    const forward = (mode === 'walking' || e[4] & 1) && points.slice(1).every((key, i) => wanted.has(segmentKey(points[i], key)));
    const backward = (mode === 'walking' || e[4] & 2) && points.slice(1).every((key, i) => wanted.has(segmentKey(key, points[i])));
    if ((!forward && !backward) || shape.slice(1).some((p, i) => crossesT3Works(shape[i], p))) continue;
    if (forward) add({from: e[0], to: e[1], way: e[5], edge: id, direction: 1, keys: points});
    if (backward) add({from: e[1], to: e[0], way: e[5], edge: id, direction: 2, keys: points.slice().reverse()});
  }
  const queue = [], seen = new Set();
  for (const node of startNodes) { const state = {offset: 0, node, way: -1, previous: null, arc: null}; queue.push(state); seen.add(`0:${node}:-1`); }
  let cursor = 0, end = null, furthest = 0;
  while (cursor < queue.length) {
    const state = queue[cursor++]; furthest = Math.max(furthest, state.offset);
    if (state.offset === keys.length - 1) { end = state; break; }
    for (const arc of adjacency.get(state.node) || []) {
      const offset = state.offset + arc.keys.length - 1;
      if (offset >= keys.length || !arc.keys.every((key, i) => key === keys[state.offset + i])) continue;
      if (mode === 'driving' && (rules.get(state.node + ':' + state.way) || []).some(r => r[3].startsWith('no_') ? r[2] === arc.way : r[2] !== arc.way)) continue;
      const key = `${offset}:${arc.to}:${arc.way}`;
      if (seen.has(key)) continue;
      if (seen.size >= MAX_STATES) return held('route-evidence-state-budget-exceeded');
      seen.add(key); queue.push({offset, node: arc.to, way: arc.way, previous: state, arc});
    }
  }
  if (!end) return {...held('no-permitted-connected-chain'), furthestPoint: furthest, routePoints: keys.length, scannedEdges: scanned, matchedDirectedEdges: matched};
  const chain = [];
  for (let state = end; state.arc; state = state.previous) {
    const a = state.arc, edge = edgeAt(a.edge);
    chain.push({edge: a.edge, direction: a.direction, from: a.from, to: a.to, way: a.way,
      ...(provenance ? {nativeFrom: provenance.nodeIds[a.from], nativeTo: provenance.nodeIds[a.to], nativeWay: provenance.wayIds[a.way]} : {}), flags: edge[4]});
  }
  chain.reverse();
  const chainHash = createHash('sha256');
  for (const step of chain) chainHash.update(JSON.stringify(step) + '\n');
  return {status: 'represented-permitted-chain', accepted: false, mode, routeSha256: transitionDigest(coordinates),
    routePoints: keys.length, precisionDecimals: 6, scannedEdges: scanned, matchedDirectedEdges: matched,
    visitedStates: seen.size, traversedEdges: chain.length, chainSha256: chainHash.digest('hex'), chain};
}

export function compareRouteRetention(coordinates, fromGraph, toGraph, options = {}) {
  if (!Array.isArray(coordinates) || coordinates.length < 2 || coordinates.length > MAX_POINTS || !coordinates.every(validPoint)) return {...held('invalid-route'), schema: 1, mapActivationAccepted: false, geometryChanged: false};
  const from = witnessRouteOnGraph(coordinates, fromGraph, {mode: options.mode});
  const to = witnessRouteOnGraph(coordinates, toGraph, {mode: options.mode, provenance: options.targetProvenance});
  return {schema: 1, status: from.status === 'represented-permitted-chain' && to.status === 'represented-permitted-chain' ? 'route-retained-at-encoding-precision' : 'held',
    accepted: false, mapActivationAccepted: false, geometryChanged: false,
    routeSha256: transitionDigest(coordinates), from, to,
    limitation: 'Graph evidence only. Quantized to the released six-decimal encoding; no snapping, private access, clearance, current imagery, trip identity or operator approval is certified.'};
}
