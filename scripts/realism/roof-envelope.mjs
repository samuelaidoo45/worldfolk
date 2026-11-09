// Offline upper envelope. Keep each wing's roof direction, remove buried roof
// faces, and close only the exterior boundary. Never run this clipping in play.
export function prepareRoofEnvelope(parts, rings, eaves) {
 if (!Array.isArray(parts) || !parts.length || parts.length > 8 || !Number.isFinite(eaves)) throw Error('Bounded roof parts required');
 if (!rings?.length || rings.length > 32 || rings.some(r => r.length < 4 || r.length > 256 || r.some(p => p.length !== 2 || !p.every(Number.isFinite)))) throw Error('Bounded roof boundary required');
 const origin = rings[0][0], sx = 111320 * Math.cos(origin[1] * Math.PI / 180), sy = 111320;
 if (Math.abs(sx) < 1000) throw Error('Roof projection outside supported latitude');
 const local = p => [(p[0] - origin[0]) * sx, (p[1] - origin[1]) * sy];
 const geo = (p, h) => [origin[0] + p[0] / sx, h, origin[1] + p[1] / sy];
 const fields = parts.flatMap((part, partIndex) => {
  if (!Array.isArray(part.surfaceTriangles) || !part.surfaceTriangles.length || part.surfaceTriangles.length > 256) throw Error('Bounded source roof triangles required');
  const triangles = part.surfaceTriangles.flatMap(tri => {
   if (tri.length !== 3 || tri.some(v => v.length !== 3 || !v.every(Number.isFinite) || v[1] < eaves - 1e-6 || v[1] > eaves + 1000)) throw Error('Invalid source roof height');
   const p = tri.map(v => local([v[0], v[2]])), [A, B, C] = p;
   const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
   if (Math.abs(det) < 1e-8) return [];
   const a = ((tri[1][1] - tri[0][1]) * (C[1] - A[1]) - (tri[2][1] - tri[0][1]) * (B[1] - A[1])) / det;
   const b = ((B[0] - A[0]) * (tri[2][1] - tri[0][1]) - (C[0] - A[0]) * (tri[1][1] - tri[0][1])) / det;
   return [{partIndex, p, a, b, c: tri[0][1] - a * A[0] - b * A[1]}];
  });
  if (!triangles.length) throw Error('Degenerate source roof part');
  return triangles;
 });
 if (fields.length > 256) throw Error('Roof plane budget exceeded');
 const height = (f, p) => f.a * p[0] + f.b * p[1] + f.c;
 const area = r => Math.abs(r.reduce((n, B, i) => { const A = r[(i + r.length - 1) % r.length]; return n + A[0] * B[1] - B[0] * A[1]; }, 0)) / 2;
 const halfplane = (ring, a, b, c) => {
  const result = [];
  for (let i = 0; i < ring.length; i++) {
   const A = ring[i], B = ring[(i + 1) % ring.length], ha = a * A[0] + b * A[1] + c, hb = a * B[0] + b * B[1] + c;
   if (ha >= 0) result.push(A);
   if ((ha < 0) !== (hb < 0)) { const t = ha / (ha - hb); result.push(A.map((v, k) => v + (B[k] - v) * t)); }
  }
  return result.length >= 3 && area(result) > 1e-9 ? result : [];
 };
 // Subtract one convex region by retaining each outside half-plane in turn.
 // This produces disjoint convex pieces and avoids unstable polygon booleans at
 // the coincident triangle seams of adjoining hip planes.
 const subtract = (subject, cutter) => {
  const signed = cutter.reduce((n, B, i) => { const A = cutter[(i + cutter.length - 1) % cutter.length]; return n + A[0] * B[1] - B[0] * A[1]; }, 0), sign = Math.sign(signed);
  const planes = cutter.map((A, i) => { const B = cutter[(i + 1) % cutter.length], a = (A[1] - B[1]) * sign, b = (B[0] - A[0]) * sign; return [a, b, -a * A[0] - b * A[1]]; });
  let overlap = subject;
  for (const plane of planes) { overlap = halfplane(overlap, ...plane); if (!overlap.length) return [subject]; }
  const output = []; let remainder = subject;
  for (let i = 0; i < cutter.length && remainder.length; i++) {
   const A = cutter[i], B = cutter[(i + 1) % cutter.length], a = (A[1] - B[1]) * sign, b = (B[0] - A[0]) * sign, c = -a * A[0] - b * A[1];
   const outside = halfplane(remainder, -a, -b, -c);
   if (outside.length) output.push(outside);
   remainder = halfplane(remainder, a, b, c);
  }
  return output;
 };
 const surfaceTriangles = [];
 fields.forEach((f, i) => {
  let polygons = [f.p];
  fields.forEach((other, j) => {
   if (f.partIndex === other.partIndex || !polygons.length) return;
   const a = other.a - f.a, b = other.b - f.b, c = other.c - f.c;
   const tie = Math.abs(a) + Math.abs(b) + Math.abs(c) < 1e-8;
   if (tie && j < i) return;
   const higher = tie ? other.p : halfplane(other.p, a, b, c);
   if (higher.length) polygons = polygons.flatMap(polygon => subtract(polygon, higher));
   if (polygons.length > 512) throw Error('Roof partition budget exceeded');
  });
  for (const polygon of polygons) for (let j = 1; j < polygon.length - 1; j++) {
   const triangle = [polygon[0], polygon[j], polygon[j + 1]];
   if (area(triangle) > 1e-9) surfaceTriangles.push(triangle.map(p => geo(p, height(f, p))));
  }
 });
 const inside = (p, tri) => {
  let pos = false, neg = false;
  for (let i = 0; i < 3; i++) { const A = tri[i], B = tri[(i + 1) % 3], cross = (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]); const tolerance = Math.hypot(B[0] - A[0], B[1] - A[1]) * 1e-5; pos ||= cross > tolerance; neg ||= cross < -tolerance; }
  return !(pos && neg);
 };
 const at = p => {
  const values = fields.filter(f => inside(p, f.p)).map(f => height(f, p));
  if (!values.length) throw Error('Roof union does not cover outer boundary');
  return Math.max(...values);
 };
 const capTriangles = [], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
 for (const ring of rings) for (let i = 1; i < ring.length; i++) {
  const A = local(ring[i - 1]), B = local(ring[i]), D = B.map((v, k) => v - A[k]), len2 = D[0] ** 2 + D[1] ** 2;
  if (len2 < 1e-10) continue;
  const ts = [0, 1];
  // Source triangle edges can meet the boundary between vertices. Include these
  // intersections and plane crossovers so the cap follows every slope change.
  for (const f of fields) for (let k = 0; k < 3; k++) {
   const P = f.p[k], Q = f.p[(k + 1) % 3], E = Q.map((v, j) => v - P[j]), PA = P.map((v, j) => v - A[j]), det = cross(D, E);
   if (Math.abs(det) < 1e-10) {
    if (Math.abs(cross(PA, D)) < 1e-5) for (const p of [P, Q]) { const t = ((p[0] - A[0]) * D[0] + (p[1] - A[1]) * D[1]) / len2; if (t > 0 && t < 1) ts.push(t); }
   } else { const t = cross(PA, E) / det, u = cross(PA, D) / det; if (t > 0 && t < 1 && u >= -1e-8 && u <= 1 + 1e-8) ts.push(t); }
  }
  for (let j = 0; j < fields.length; j++) for (let k = j + 1; k < fields.length; k++) {
   const f = fields[j], g = fields[k], slope = (f.a - g.a) * D[0] + (f.b - g.b) * D[1];
   if (Math.abs(slope) < 1e-9) continue;
   const t = (height(g, A) - height(f, A)) / slope, p = A.map((v, n) => v + D[n] * t);
   if (t > 0 && t < 1 && inside(p, f.p) && inside(p, g.p)) ts.push(t);
  }
  const sorted = [...new Set(ts.map(t => Math.round(t * 1e8) / 1e8))].sort((a, b) => a - b);
  const nodes = [];
  for (const t of sorted) {
   const p = A.map((v, k) => v + D[k] * t); nodes.push({t, p, h:at(p)});
   while (nodes.length >= 3) {
    const [a, b, c] = nodes.slice(-3), linear = a.h + (c.h - a.h) * (b.t - a.t) / (c.t - a.t);
    if (Math.abs(b.h - linear) > 1e-5) break;
    nodes.splice(nodes.length - 2, 1);
   }
  }
  for (let j = 1; j < nodes.length; j++) {
   const {p:a, h:ha} = nodes[j - 1], {p:b, h:hb} = nodes[j];
   if (ha > eaves + 1e-6) capTriangles.push([geo(a, eaves), geo(b, eaves), geo(a, ha)]);
   if (hb > eaves + 1e-6) capTriangles.push([geo(a, ha), geo(b, eaves), geo(b, hb)]);
  }
 }
 // A higher wing can end inside a lower wing's footprint. The upper
 // envelope then has a vertical jump: removing every internal cap leaves a
 // visible slit. Close only the exposed high-to-low step, never down through
 // the lower roof to the wall top.
 const stepTriangles = [], seenEdges = new Set();
 const selected = (point, onEdge, partIndex = null) => fields.filter(f => (partIndex === null || f.partIndex === partIndex) && inside(point, f.p)).sort((a, b) => height(b, onEdge) - height(a, onEdge))[0];
 for (const owner of fields) for (let edge = 0; edge < 3; edge++) {
  const A = owner.p[edge], B = owner.p[(edge + 1) % 3], D = B.map((v, k) => v - A[k]), length = Math.hypot(...D);
  if (length < 1e-5) continue;
  const key = owner.partIndex + ':' + [A, B].map(p => p.map(v => Math.round(v * 1e5)).join(',')).sort().join(':');
  if (seenEdges.has(key)) continue; seenEdges.add(key);
  const ts = [0, 1], normal = [-D[1] / length, D[0] / length];
  for (const f of fields) for (let k = 0; k < 3; k++) {
   const P = f.p[k], Q = f.p[(k + 1) % 3], E = Q.map((v, j) => v - P[j]), PA = P.map((v, j) => v - A[j]), det = cross(D, E);
   if (Math.abs(det) < 1e-10) {
    if (Math.abs(cross(PA, D)) < 1e-5) for (const p of [P, Q]) { const t = ((p[0] - A[0]) * D[0] + (p[1] - A[1]) * D[1]) / length ** 2; if (t > 0 && t < 1) ts.push(t); }
   } else { const t = cross(PA, E) / det, u = cross(PA, D) / det; if (t > 0 && t < 1 && u >= -1e-8 && u <= 1 + 1e-8) ts.push(t); }
  }
  for (let j = 0; j < fields.length; j++) for (let k = j + 1; k < fields.length; k++) {
   const f = fields[j], g = fields[k], slope = (f.a - g.a) * D[0] + (f.b - g.b) * D[1];
   if (Math.abs(slope) < 1e-9) continue;
   const t = (height(g, A) - height(f, A)) / slope, p = A.map((v, n) => v + D[n] * t);
   if (t > 0 && t < 1 && inside(p, f.p) && inside(p, g.p)) ts.push(t);
  }
  const sorted = [...new Set(ts.map(t => Math.round(t * 1e8) / 1e8))].sort((a, b) => a - b);
  for (let j = 1; j < sorted.length; j++) {
   if ((sorted[j] - sorted[j - 1]) * length < 1e-5) continue;
   const mid = A.map((v, k) => v + D[k] * (sorted[j] + sorted[j - 1]) / 2), plus = mid.map((v, k) => v + normal[k] * .0002), minus = mid.map((v, k) => v - normal[k] * .0002);
   const ownPlus = selected(plus, mid, owner.partIndex), ownMinus = selected(minus, mid, owner.partIndex);
   if (!!ownPlus === !!ownMinus) continue;
   const high = selected(ownPlus ? plus : minus, mid), low = selected(ownPlus ? minus : plus, mid);
   if (!low || !high || height(high, mid) - height(low, mid) < 1e-5) continue;
   const a = A.map((v, k) => v + D[k] * sorted[j - 1]), b = A.map((v, k) => v + D[k] * sorted[j]), ah = height(high, a), al = height(low, a), bh = height(high, b), bl = height(low, b);
   if (ah - al > 1e-5) stepTriangles.push([geo(a, al), geo(b, bl), geo(a, ah)]);
   if (bh - bl > 1e-5) stepTriangles.push([geo(a, ah), geo(b, bl), geo(b, bh)]);
  }
 }
 capTriangles.push(...stepTriangles);
 if (surfaceTriangles.length > 512 || capTriangles.length > 256) throw Error('Roof envelope triangle budget exceeded');
 return {surfaceTriangles, capTriangles, stepTriangles, partCount: parts.length, sourceTriangleCount: fields.length};
}
