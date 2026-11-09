import * as T from './three.module.js';
import {terrainCoordinate, TERRAIN_NO_DATA} from './terrain-data.js';

// Review mesh only. No height exaggeration. Up to four tiles / 16,900 vertices;
// reuses the existing Three renderer and owns no lights, contexts or shadow pass.
export function createTerrainReviewModel(tiles, {origin, zoom, step = 4} = {}) {
  if (!Array.isArray(tiles) || tiles.length > 4 || ![4, 8, 16].includes(step) || !origin?.every(Number.isFinite)) throw Error('Terrain review budget exceeded');
  const group = new T.Group(), material = new T.MeshStandardMaterial({vertexColors: true, roughness: 1}), size = 256 / step + 1;
  const metres = 111320, scaleX = metres * Math.cos(origin[1] * Math.PI / 180);
  let vertexCount = 0, triangleCount = 0;
  for (const tile of tiles) {
    const positions = [], colours = [], indices = [], valid = [], colour = new T.Color();
    for (let y = 0; y <= 256; y += step) for (let x = 0; x <= 256; x += step) {
      const coordinate = terrainCoordinate(tile.x * 256 + x, tile.y * 256 + y, zoom), value = tile.values[y * 257 + x];
      valid.push(value !== TERRAIN_NO_DATA);
      const height = value === TERRAIN_NO_DATA ? 0 : value / 10;
      positions.push((coordinate[0] - origin[0]) * scaleX, height, (origin[1] - coordinate[1]) * metres);
      // Hypsometric review colours, not an assertion of actual grass or soil.
      colour.setHSL(.27 - Math.min(Math.max(height, 0) / 700, 1) * .15, .17, .39 + Math.min(Math.max(height, 0) / 700, 1) * .15);
      colours.push(colour.r, colour.g, colour.b);
    }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const a = y * size + x, b = a + size;
      if ([a, b, a + 1, b + 1].every(i => valid[i])) indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    group.add(new T.Mesh(geometry, material)); vertexCount += positions.length / 3; triangleCount += indices.length / 3;
  }
  return {group, material, cost: {draws: tiles.length, vertices: vertexCount, triangles: triangleCount, heightExaggeration: 1}};
}
