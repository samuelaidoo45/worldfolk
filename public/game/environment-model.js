import * as T from './three.module.js';
import {tagSurface} from './graphics-materials.js';
import {disposeScene} from './render-utils.js';

export const ENVIRONMENT_BUDGETS = Object.freeze({
  desktop: {trees: 192, shrubs: 128, grass: 256, draws: 4, vertices: 100000, matrixBytes: 65536},
  mobile: {trees: 64, shrubs: 64, grass: 96, draws: 4, vertices: 35000, matrixBytes: 24576},
});
const M = 111320;
const positionOf = row => [row[2] / 1e7, row[3] / 1e7];
function mergedGeometry(parts) {
  const positions = [], normals = [];
  for (const part of parts) {
    const geometry = part.index ? part.toNonIndexed() : part;
    positions.push(...geometry.getAttribute('position').array); normals.push(...geometry.getAttribute('normal').array);
    if (geometry !== part) geometry.dispose(); part.dispose();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  return geometry;
}
function treeGeometry() {
  const trunks = [new T.CylinderGeometry(.13, .22, 5.2, 5).translate(0, 2.6, 0)];
  const up = new T.Vector3(0, 1, 0);
  for (const [x, y, z] of [[-1.2, 1.7, .3], [1.1, 2.0, -.2], [.2, 1.5, 1.3]]) {
    const direction = new T.Vector3(x, y, z), branch = new T.CylinderGeometry(.04, .09, direction.length(), 5, 1, true);
    branch.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, direction.clone().normalize()));
    branch.translate(x / 2, 3.7 + y / 2, z / 2); trunks.push(branch);
  }
  const crowns = [[-1.35, 5.55, .25, 1.9, 1.65, 1.7], [1.35, 5.95, .1, 1.8, 1.8, 1.6], [0, 6.9, -.65, 1.65, 1.85, 1.6], [.25, 5.6, 1.3, 1.6, 1.5, 1.9]];
  return [mergedGeometry(trunks), mergedGeometry(crowns.map(([x, y, z, sx, sy, sz]) => new T.IcosahedronGeometry(1, 0).scale(sx, sy, sz).translate(x, y, z)))];
}

// Original broadleaf / scrub / grass geometry. These inferred instances are
// renderable production assets, not an assertion of surveyed trees or species.
export function createEnvironmentModel(rows, {origin, mobile = false} = {}) {
  if (!origin?.every(Number.isFinite)) throw Error('Environment model needs a finite geographic origin');
  const budget = ENVIRONMENT_BUDGETS[mobile ? 'mobile' : 'desktop'];
  const scaleX = M * Math.cos(origin[1] * Math.PI / 180), seen = new Set();
  const groups = [[], [], []], group = new T.Group(), matrix = new T.Matrix4(), rotation = new T.Quaternion(), scale = new T.Vector3();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 6 || !row.every(Number.isFinite) || ![0, 1, 2].includes(row[1]) || row[4] < 85 || row[4] > 124 || Math.abs(row[2]) > 180e7 || Math.abs(row[3]) > 90e7) throw Error('Invalid environment instance');
    const key = row.slice(1, 4).join(':');
    if (seen.has(key)) continue;
    seen.add(key);
    const p = positionOf(row), x = (p[0] - origin[0]) * scaleX, z = (origin[1] - p[1]) * M;
    groups[row[1]].push({row, p, x, z, distance: x * x + z * z});
  }
  for (let kind = 0; kind < 3; kind++) groups[kind] = groups[kind].sort((a, b) => a.distance - b.distance || a.row[2] - b.row[2] || a.row[3] - b.row[3]).slice(0, [budget.trees, budget.shrubs, budget.grass][kind]);
  const bark = tagSurface(new T.MeshStandardMaterial({color: '#716653', roughness: .99}), 'wood');
  const leaf = tagSurface(new T.MeshStandardMaterial({color: '#648953', roughness: .96}), 'foliage');
  const shrubs = tagSurface(new T.MeshStandardMaterial({color: '#758950', roughness: 1}), 'foliage');
  const grass = tagSurface(new T.MeshStandardMaterial({color: '#87935a', roughness: 1, side: T.DoubleSide}), 'foliage');
  const colliders = [];
  function instances(geometry, material, list, y, shapeScale) {
    if (!list.length) { geometry.dispose(); material.dispose(); return; }
    const mesh = new T.InstancedMesh(geometry, material, list.length);
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.userData.releaseResources = () => mesh.dispose();
    list.forEach((item, i) => {
      const amount = item.row[4] / 100;
      rotation.setFromAxisAngle(new T.Vector3(0, 1, 0), item.row[5] * Math.PI / 180);
      scale.set(shapeScale[0] * amount, shapeScale[1] * amount, shapeScale[2] * amount);
      matrix.compose(new T.Vector3(item.x, y * amount, item.z), rotation, scale);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere(); group.add(mesh);
  }
  const [trunks, crowns] = treeGeometry();
  instances(trunks, bark, groups[0], 0, [1, 1, 1]);
  instances(crowns, leaf, groups[0], 0, [1, 1, 1]);
  instances(new T.IcosahedronGeometry(1, 0), shrubs, groups[1], .65, [1.15, .8, 1.05]);
  const blade = new T.BufferGeometry();
  blade.setAttribute('position', new T.Float32BufferAttribute([-.3, 0, 0, .06, .42, 0, .3, 0, 0, 0, 0, -.3, 0, .5, .04, 0, 0, .3, -.21, 0, -.21, .04, .34, .04, .21, 0, .21], 3));
  blade.computeVertexNormals(); instances(blade, grass, groups[2], 0, [1, 1, 1]);
  for (const item of groups[0]) {
    const radius = .22 * item.row[4] / 100, ring = [];
    for (let n = 0; n <= 8; n++) { const a = n * Math.PI / 4; ring.push([item.p[0] + Math.cos(a) * radius / scaleX, item.p[1] + Math.sin(a) * radius / M]); }
    colliders.push({id: 'environment-tree-' + item.row.slice(0, 4).join('-'), rings: [ring], minHeight: 0, height: 5.2 * item.row[4] / 100, noDoor: true});
  }
  const counts = groups.map(g => g.length);
  const matrices = group.children.reduce((n, mesh) => n + mesh.instanceMatrix.array.byteLength, 0);
  const vertices = group.children.reduce((n, mesh) => n + mesh.geometry.attributes.position.count * mesh.count, 0);
  if (group.children.length > budget.draws || matrices > budget.matrixBytes || vertices > budget.vertices) { disposeScene(group); throw Error('Environment model budget exceeded'); }
  group.userData.environment = {estimated: true, counts, matrixBytes: matrices, instanceVertices: vertices, draws: group.children.length};
  return {group, colliders, treePositions: groups[0].map(item => item.p), cost: group.userData.environment};
}
