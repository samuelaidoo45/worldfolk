// Conservative broad phase only: narrow-phase shape/elevation tests stay with
// building physics. Rebuilt atomically with each streamed collider snapshot.
const CELL = 16 / 111320;
const MAX_FEATURE_CELLS = 256, MAX_QUERY_CELLS = 256, CACHE_SIZE = 64;
const boxes = new WeakMap();
function bounds(rings) {
  let box = boxes.get(rings);
  if (!box) {
    box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ring of rings) for (const p of ring) {
      box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]);
      box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]);
    }
    boxes.set(rings, box);
  }
  return box;
}
export function createCollisionIndex(features) {
  const cells = new Map(), large = [], cache = new Map();
  for (let i = 0; i < features.length; i++) {
    const b = bounds(features[i].rings);
    if (!b.every(Number.isFinite)) { large.push(i); continue; }
    const x0 = Math.floor(b[0] / CELL), x1 = Math.floor(b[2] / CELL);
    const y0 = Math.floor(b[1] / CELL), y1 = Math.floor(b[3] / CELL);
    // A large compound must not allocate a city-sized grid. It remains a
    // candidate for every query and is rejected by the existing shape checks.
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_FEATURE_CELLS) { large.push(i); continue; }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const key = `${x},${y}`;
      let entries = cells.get(key);
      if (!entries) cells.set(key, entries = []);
      entries.push(i);
    }
  }
  return {
    query(position, radius) {
      const dy = Math.max(0, radius) / 110000 + 1e-12;
      const dx = Math.max(dy, Math.max(0, radius) / (111320 * Math.abs(Math.cos(position[1] * Math.PI / 180)))) + 1e-12;
      const x0 = Math.floor((position[0] - dx) / CELL), x1 = Math.floor((position[0] + dx) / CELL);
      const y0 = Math.floor((position[1] - dy) / CELL), y1 = Math.floor((position[1] + dy) / CELL);
      if (![x0, x1, y0, y1].every(Number.isFinite) || (x1 - x0 + 1) * (y1 - y0 + 1) > MAX_QUERY_CELLS) return features;
      const key = `${x0},${x1},${y0},${y1}`;
      let found = cache.get(key);
      if (found) return found;
      const ids = new Set(large);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        for (const i of cells.get(`${x},${y}`) || []) ids.add(i);
      }
      // Preserve first-hit and slide tie ordering from the source snapshot.
      found = [...ids].sort((a, b) => a - b).map(i => features[i]);
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value);
      cache.set(key, found);
      return found;
    }
  };
}
