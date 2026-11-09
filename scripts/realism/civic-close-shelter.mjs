import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
import {prepareNativeMonoRoof} from './native-hip-roof.mjs';

// Historical shelter supports and public-side boundary only. Native roof planes
// are prepared/rendered by the caller; no opaque native-body box, blanket apron,
// private entrance or current tenancy is inferred. All dimensions are estimates.
export function prepareCloseShelter(seed, building, obstacles) {
  if (seed.sourceId !== building.id) throw Error('Close shelter native ID mismatch');
  const outer = building.rings[0], corners = outer.slice(0, -1);
  if (corners.length !== 4 || outer[0][0] !== outer.at(-1)[0] || outer[0][1] !== outer.at(-1)[1]) {
    throw Error('Close shelter needs its four-corner closed native plate');
  }
  for (const key of ['postWidth', 'postHeight', 'roofLow', 'roofRise', 'boundaryOutset', 'boundaryDepth', 'plinthHeight', 'railTop', 'boundaryPostHeight']) {
    if (!Number.isFinite(seed[key]) || seed[key] <= 0) throw Error('Invalid shelter dimension ' + key);
  }
  if (!Number.isInteger(seed.bays) || seed.bays < 1 || seed.bays > 5 || seed.railTop <= seed.plinthHeight
    || seed.boundaryPostHeight < seed.railTop || seed.postHeight > seed.roofLow) throw Error('Invalid shelter boundary/roof levels');
  if (!Number.isInteger(seed.frontEdgeIndex) || seed.frontEdgeIndex < 0 || seed.frontEdgeIndex > 3) throw Error('Invalid shelter front face');
  const a = outer[seed.frontEdgeIndex], b = outer[seed.frontEdgeIndex + 1];
  const longitudeScale = 111320 * Math.cos(a[1] * Math.PI / 180), latitudeScale = 111320;
  const dx = (b[0] - a[0]) * longitudeScale, dy = (b[1] - a[1]) * latitudeScale;
  const length = Math.hypot(dx, dy), axis = [dx / length, dy / length];
  if (!Number.isFinite(length) || length < 1) throw Error('Invalid shelter front edge');
  let normal = [-axis[1], axis[0]];
  if (areaInside(offsetMetres(a.map((v, k) => (v + b[k]) / 2), ...normal), building.rings)) normal = normal.map(v => -v);
  const at = (u, out) => offsetMetres(a, axis[0] * u + normal[0] * out, axis[1] * u + normal[1] * out);
  const local = p => {
    const east = (p[0] - a[0]) * longitudeScale, north = (p[1] - a[1]) * latitudeScale;
    return [east * axis[0] + north * axis[1], east * normal[0] + north * normal[1]];
  };
  const rect = (u0, u1, v0, v1) => [[u0,v0],[u1,v0],[u1,v1],[u0,v1],[u0,v0]].map(p => at(...p));
  const geometry = {positions: [], colors: [], uv: [], indices: []};
  const mediumGeometry = {positions: [], colors: [], uv: [], indices: []};
  const colliders = [], heldParts = [], posts = [], bays = [], parts = [];
  const areaM2 = polygons => polygons.reduce((sum, rings) => sum + rings.reduce((n, ring, i) => {
    const p0 = ring[0];
    return n + (i ? -1 : 1) * Math.abs(ring.slice(1).reduce((v, p, j) => v
      + (ring[j][0] - p0[0]) * (p[1] - p0[1]) - (p[0] - p0[0]) * (ring[j][1] - p0[1]), 0)) / 2;
  }, 0), 0) * longitudeScale * latitudeScale;
  const blocked = rings => obstacles.some(obstacle => areaM2(pc.intersection(rings, obstacle)) > 1e-6);
  const quad = (g, points, colour) => {
    const start = g.positions.length / 3, color = new T.Color(colour).toArray();
    for (const [u, y, out] of points) {
      const p = at(u, out); g.positions.push(p[0], y, p[1]); g.colors.push(...color); g.uv.push(...style.solid);
    }
    g.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  function box(id, u0, u1, v0, v1, bottom, top, colour, {medium = true, buriedEnds = false, kind} = {}) {
    if (!(u1 > u0 && v1 > v0 && top > bottom)) throw Error('Invalid shelter part ' + id);
    const ring = rect(u0, u1, v0, v1);
    const targets = medium ? [geometry, mediumGeometry] : [geometry];
    for (const g of targets) {
      quad(g, [[u0,bottom,v0],[u1,bottom,v0],[u1,top,v0],[u0,top,v0]], colour);
      quad(g, [[u1,bottom,v1],[u0,bottom,v1],[u0,top,v1],[u1,top,v1]], colour);
      if (!buriedEnds) {
        quad(g, [[u0,bottom,v1],[u0,bottom,v0],[u0,top,v0],[u0,top,v1]], colour);
        quad(g, [[u1,bottom,v0],[u1,bottom,v1],[u1,top,v1],[u1,top,v0]], colour);
      }
      quad(g, [[u0,top,v0],[u1,top,v0],[u1,top,v1],[u0,top,v1]], colour);
      // Rail undersides are exposed; ground/plinth-based bottoms are buried.
      if (buriedEnds) quad(g, [[u0,bottom,v1],[u1,bottom,v1],[u1,bottom,v0],[u0,bottom,v0]], colour);
    }
    const collider = {id: seed.id + ':' + id, rings: [ring], minHeight: bottom, height: top, noDoor: true};
    colliders.push(collider); parts.push({id: collider.id, kind, rings: [ring], minHeight: bottom, height: top});
    return collider;
  }

  const roofSlopeSign = seed.roofSlopeSign ?? building.roofSlopeSign ?? 1;
  const roof = prepareNativeMonoRoof({...building, wallHeight: seed.roofLow, roofRise: seed.roofRise, roofSlopeSign});
  // Sample the very same authored roof triangles. A constant2.7m support under
  // the high mono end would visibly stop0.55m short of its roof.
  function roofHeight(p) {
    const [x, y] = local(p);
    for (const triangle of roof.surfaceTriangles) {
      const [A, B, C] = triangle.map(q => [...local([q[0], q[2]]), q[1]]);
      const determinant = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if (Math.abs(determinant) < 1e-9) continue;
      const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / determinant;
      const v = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / determinant, w = 1 - u - v;
      if (Math.min(u, v, w) >= -1e-7) return u * A[2] + v * B[2] + w * C[2];
    }
    throw Error('Shelter support outside prepared roof');
  }
  for (let i = 0; i < 4; i++) {
    const p = corners[i], previous = corners[(i + 3) % 4], next = corners[(i + 1) % 4];
    const P = local(p), vectors = [previous, next].map(q => {
      const Q = local(q), length = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
      return [(Q[0] - P[0]) / length, (Q[1] - P[1]) / length];
    });
    const inset = seed.postInset ?? seed.postWidth / 2 + .08;
    const u = P[0] + (vectors[0][0] + vectors[1][0]) * inset, out = P[1] + (vectors[0][1] + vectors[1][1]) * inset;
    const ring = rect(u - seed.postWidth / 2, u + seed.postWidth / 2, out - seed.postWidth / 2, out + seed.postWidth / 2);
    const id = 'support:' + i;
    if (areaM2(pc.difference([ring], building.rings)) > 1e-6 || blocked([ring])) {
      heldParts.push({id: seed.id + ':' + id, rings: [ring], reason: 'support-conflicts-with-native-hole-building-or-road'}); continue;
    }
    const position = at(u, out), height = roofHeight(position);
    const collider = box(id, u - seed.postWidth / 2, u + seed.postWidth / 2, out - seed.postWidth / 2,
      out + seed.postWidth / 2, 0, height, seed.boundaryColour, {kind: 'roof-support'});
    posts.push({id: collider.id, position, rings: collider.rings, minHeight: 0, height});
  }

  const retainedPosts = new Set(), postWidth = seed.boundaryPostWidth ?? .22;
  const bayWidth = length / seed.bays, v0 = seed.boundaryOutset - seed.boundaryDepth / 2, v1 = seed.boundaryOutset + seed.boundaryDepth / 2;
  const railWidth = .035, railDepth = .03, picketWidth = .025, picketDepth = .025, picketsPerBay = 6;
  for (let i = 0; i < seed.bays; i++) {
    const u0 = i * bayWidth + postWidth / 2, u1 = (i + 1) * bayWidth - postWidth / 2;
    const ring = rect(i * bayWidth, (i + 1) * bayWidth, v0, v1);
    if (blocked([ring])) {
      heldParts.push({id: seed.id + ':boundary-bay:' + i, rings: [ring], reason: 'boundary-bay-conflicts-with-native-building-or-road'}); continue;
    }
    retainedPosts.add(i); retainedPosts.add(i + 1);
    box('plinth:' + i, u0, u1, v0, v1, 0, seed.plinthHeight, seed.boundaryColour, {kind: 'boundary-plinth'});
    for (const [j, top] of [seed.plinthHeight + .12, seed.railTop].entries()) {
      box('rail:' + i + ':' + j, u0, u1, seed.boundaryOutset - railDepth / 2, seed.boundaryOutset + railDepth / 2,
        top - railWidth, top, seed.railColour, {buriedEnds: true, kind: 'boundary-rail'});
    }
    for (let j = 0; j < picketsPerBay; j++) {
      const u = u0 + (u1 - u0) * (j + 1) / (picketsPerBay + 1);
      box('picket:' + i + ':' + j, u - picketWidth / 2, u + picketWidth / 2,
        seed.boundaryOutset - picketDepth / 2, seed.boundaryOutset + picketDepth / 2,
        seed.plinthHeight, seed.railTop, seed.railColour, {medium: j % 2 === 0, kind: 'boundary-picket'});
    }
    bays.push({id: seed.id + ':boundary-bay:' + i, rings: [ring], a: at(i * bayWidth, seed.boundaryOutset), b: at((i + 1) * bayWidth, seed.boundaryOutset)});
  }
  for (const i of retainedPosts) {
    const u = i * bayWidth, ring = rect(u - postWidth / 2, u + postWidth / 2,
      seed.boundaryOutset - postWidth / 2, seed.boundaryOutset + postWidth / 2);
    if (blocked([ring])) {
      heldParts.push({id: seed.id + ':boundary-post:' + i, rings: [ring], reason: 'boundary-post-conflicts-with-native-building-or-road'}); continue;
    }
    box('boundary-post:' + i, u - postWidth / 2, u + postWidth / 2,
      seed.boundaryOutset - postWidth / 2, seed.boundaryOutset + postWidth / 2,
      0, seed.boundaryPostHeight, seed.boundaryColour, {kind: 'boundary-post'});
  }
  const roofCollider = {id: seed.id + ':roof', rings: building.rings.map(r => r.map(p => [...p])),
    minHeight: seed.roofLow, height: seed.roofLow + seed.roofRise, noDoor: true};
  if (geometry.positions.length / 3 > 1100) throw Error('Shelter helper exceeds1100-vertex construction allowance');
  return {...seed, axis, normal, frontEdge: [a, b], length, geometry, mediumGeometry,
    colliders, roofCollider, posts, bays, parts, heldParts, roofSlopeSign,
    dimensionsEstimated: true, currentAppearanceVerified: false, publicAdmissionVerified: false};
}
