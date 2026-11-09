// Prepared DEM access. This module never turns on terrain or makes frame-loop
// requests: missing data is null, not fabricated zero-height land.
export const TERRAIN_GRID = 257;
export const TERRAIN_BYTES = TERRAIN_GRID * TERRAIN_GRID * 4;
export const TERRAIN_NO_DATA = -2147483648;
export function terrainPosition(lon, lat, zoom) {
  if (![lon, lat, zoom].every(Number.isFinite) || Math.abs(lon) > 180 || Math.abs(lat) > 85.05112878 || !Number.isInteger(zoom) || zoom < 0 || zoom > 15) return null;
  const n = 2 ** zoom;
  return [(lon + 180) / 360 * n * 256 - .5, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n * 256 - .5];
}
export function terrainCoordinate(pixelX, pixelY, zoom) {
  const n = 2 ** zoom * 256;
  return [(pixelX + .5) / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (pixelY + .5) / n))) * 180 / Math.PI];
}
async function readBounded(stream, limit) {
  if (!stream) throw Error('Missing terrain response');
  const reader = stream.getReader(), chunks = []; let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > limit) {await reader.cancel(); throw Error('Terrain response exceeds byte budget');}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const result = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) {result.set(chunk, offset); offset += chunk.byteLength;}
  return result;
}
export async function loadTerrainChunk(entry, {base = new URL('./assets/terrain/', import.meta.url), fetcher = fetch, signal} = {}) {
  if (!entry || entry.bytes !== TERRAIN_BYTES || !/^[a-f0-9]{64}$/.test(entry.sha256 || '') || !/^\d+\/\d+$/.test(entry.key || '') || !Number.isInteger(entry.x) || !Number.isInteger(entry.y) || entry.key !== `${entry.x}/${entry.y}`) throw Error('Invalid terrain descriptor');
  const url = new URL(entry.url, base);
  if (!url.href.startsWith(new URL(base).href)) throw Error('Terrain chunk escapes its local asset prefix');
  signal?.throwIfAborted();
  const response = await fetcher(url, {signal});
  if (!response.ok) throw Error('Terrain unavailable: ' + response.status);
  // Some hosts send Content-Encoding:gzip, others serve the raw .gz file.
  let bytes = await readBounded(response.body, TERRAIN_BYTES);
  if (bytes[0] === 31 && bytes[1] === 139) bytes = await readBounded(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')), TERRAIN_BYTES);
  if (bytes.length !== TERRAIN_BYTES) throw Error('Terrain decoded length mismatch');
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(v => v.toString(16).padStart(2, '0')).join('');
  if (digest !== entry.sha256) throw Error('Terrain checksum mismatch');
  signal?.throwIfAborted();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), values = new Int32Array(TERRAIN_GRID ** 2);
  for (let i = 0; i < values.length; i++) {
    const value = view.getInt32(i * 4, true);
    if (value !== TERRAIN_NO_DATA && (value < -2500 || value > 15000)) throw Error('Invalid terrain height');
    values[i] = value;
  }
  return {key: entry.key, x: entry.x, y: entry.y, values};
}

export class TerrainSampler {
  constructor(manifest, {maxTiles = 12} = {}) {
    if (manifest?.schemaVersion !== 1 || manifest.gridSize !== TERRAIN_GRID || manifest.encoding !== 'int32-le-decimetres' || !Number.isInteger(manifest.zoom) || manifest.zoom < 0 || manifest.zoom > 15 || !Number.isInteger(maxTiles) || maxTiles < 1 || maxTiles > 12 || !Array.isArray(manifest.bounds) || manifest.bounds.length !== 4 || !manifest.bounds.every(Number.isFinite)) throw Error('Invalid terrain manifest/budget');
    this.zoom = manifest.zoom; this.bounds = [...manifest.bounds]; this.maxTiles = maxTiles; this.tiles = new Map();
  }
  set(tile) {
    if (!tile || tile.key !== `${tile.x}/${tile.y}` || !(tile.values instanceof Int32Array) || tile.values.length !== TERRAIN_GRID ** 2) throw Error('Invalid decoded terrain tile');
    this.tiles.delete(tile.key); this.tiles.set(tile.key, tile);
    while (this.tiles.size > this.maxTiles) this.tiles.delete(this.tiles.keys().next().value);
  }
  sample(lon, lat) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < this.bounds[0] || lat < this.bounds[1] || lon > this.bounds[2] || lat > this.bounds[3]) return null;
    const p = terrainPosition(lon, lat, this.zoom); if (!p) return null;
    const x = Math.floor(p[0] / 256), y = Math.floor(p[1] / 256), key = `${x}/${y}`, tile = this.tiles.get(key);
    if (!tile) return null;
    this.tiles.delete(key); this.tiles.set(key, tile);
    const u = p[0] - x * 256, v = p[1] - y * 256, ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
    const i = iy * TERRAIN_GRID + ix;
    if (tile.values[i] === TERRAIN_NO_DATA || tile.values[i + 1] === TERRAIN_NO_DATA || tile.values[i + TERRAIN_GRID] === TERRAIN_NO_DATA || tile.values[i + TERRAIN_GRID + 1] === TERRAIN_NO_DATA) return null;
    const a = tile.values[i] * (1 - fx) + tile.values[i + 1] * fx, b = tile.values[i + TERRAIN_GRID] * (1 - fx) + tile.values[i + TERRAIN_GRID + 1] * fx;
    return (a * (1 - fy) + b * fy) / 10;
  }
  clear() {this.tiles.clear();}
  get bytes() {return this.tiles.size * TERRAIN_BYTES;}
}
