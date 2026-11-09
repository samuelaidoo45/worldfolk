// Build-time metre frame for the current regional extract; never a runtime survey.
export const FRAME = Object.freeze({origin: [-.4, 5.4], longitudeScale: 111320 * Math.cos(5.615 * Math.PI / 180), latitudeScale: 111320});
export const project = p => [(p[0] - FRAME.origin[0]) * FRAME.longitudeScale, (p[1] - FRAME.origin[1]) * FRAME.latitudeScale];
export const unproject = p => [FRAME.origin[0] + p[0] / FRAME.longitudeScale, FRAME.origin[1] + p[1] / FRAME.latitudeScale];
export function bounds(coordinates) {
  const out = [Infinity, Infinity, -Infinity, -Infinity];
  function visit(value) {
    if (typeof value[0] === 'number') {
      out[0] = Math.min(out[0], value[0]); out[1] = Math.min(out[1], value[1]);
      out[2] = Math.max(out[2], value[0]); out[3] = Math.max(out[3], value[1]);
    } else for (const child of value) visit(child);
  }
  visit(coordinates);
  return out;
}
export function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
export const inPolygon = (p, rings) => inRing(p, rings[0]) && !rings.slice(1).some(r => inRing(p, r));
export function segmentDistance(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function edgeDistance(p, lines) {
  let distance = Infinity;
  for (const line of lines) for (let i = 1; i < line.length; i++) distance = Math.min(distance, segmentDistance(p, line[i - 1], line[i]));
  return distance;
}
export function projectedPolygons(feature) {
  const g = feature.geometry;
  return (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).map(rings => rings.map(ring => ring.map(project)));
}
export function projectedLines(feature) {
  const g = feature.geometry;
  return (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []).map(line => line.map(project));
}
export function hash(value) {
  let n = 2166136261;
  for (const c of String(value)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  return n;
}
export const cellKey = (p, size = 256) => Math.floor(p[0] / size) + '_' + Math.floor(p[1] / size);
