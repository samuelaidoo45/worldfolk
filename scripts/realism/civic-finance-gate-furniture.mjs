import * as T from '../../public/game/three.module.js';
import pc from 'polygon-clipping';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

const empty = () => ({positions: [], colors: [], uv: [], indices: []});

// Fixed source-observed furniture beside the gate, never a guessed gate state.
// Original geometry joins the existing paint batch during offline preparation.
export function prepareFinanceGateFurniture(seed, guard, gateWay, obstacles) {
  if (seed.id !== 'finance-guard-gate-furniture' || seed.zone !== 'west-south'
    || seed.sourceId !== 1215731864 || guard.sourceId !== seed.sourceId
    || seed.referenceId !== 'finance-guard-gate-furniture-2016' || seed.face !== 2
    || seed.mappedGate?.nativeId !== 'node/5759914279'
    || seed.mappedGate.wayId !== 607815920 || seed.mappedGate.access !== 'permissive'
    || !Array.isArray(seed.mappedGate.position) || seed.mappedGate.position.length !== 2
    || seed.mappedGate.position[0] !== -.1961218 || seed.mappedGate.position[1] !== 5.5492599
    || gateWay.id !== seed.mappedGate.wayId
    || !gateWay.coordinates.some(p => p.every((v, i) => v === seed.mappedGate.position[i]))) {
    throw Error('Gate furniture requires its native guardhouse and mapped service gate');
  }
  const frame = guard.frames.find(f => f.index === seed.face);
  if (!frame) throw Error('Missing observed guardhouse south frame');
  const post = seed.post, tyre = seed.tyre;
  for (const spec of [post, tyre]) {
    for (const value of Object.values(spec)) {
      if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Nonfinite gate furniture');
      if (typeof value === 'string' && !/^#[0-9a-f]{6}$/i.test(value)) throw Error('Invalid furniture colour');
    }
  }
  if (post.along < -.95 || post.along > -.75 || post.outset !== 0 || post.base !== 0
    || post.width < .3 || post.width > .36 || post.depth < .3 || post.depth > .4
    || post.height < 1.9 || post.height > 2.15 || post.capWidth < post.width
    || post.capWidth > .46 || post.capDepth < post.depth || post.capDepth > .5
    || post.capHeight < .06 || post.capHeight > .12
    || tyre.along < -.55 || tyre.along > -.4 || tyre.outset < .2 || tyre.outset > .3
    || tyre.base !== 0 || tyre.radius < .29 || tyre.radius > .35
    || tyre.innerRadius < .17 || tyre.innerRadius > .22 || tyre.depth < .12 || tyre.depth > .18
    || tyre.leanDegrees < 5 || tyre.leanDegrees > 15 || tyre.segments !== 16) {
    throw Error('Furniture exceeds the selected historical source bounds');
  }
  const geometry = empty(), mediumGeometry = empty(), colliders = [];
  const at = (u, y, v) => {
    const p = offsetMetres(frame.a, frame.axis[0] * u + frame.normal[0] * v,
      frame.axis[1] * u + frame.normal[1] * v);
    return [p[0], y, p[1]];
  };
  const quad = (g, points, colour) => {
    const start = g.positions.length / 3, rgb = new T.Color(colour).toArray();
    for (const point of points) {
      g.positions.push(...at(...point)); g.colors.push(...rgb); g.uv.push(...style.solid);
    }
    g.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const box = (id, width, depth, bottom, top) => {
    const x0 = post.along - width / 2, x1 = post.along + width / 2;
    const v0 = post.outset - depth / 2, v1 = post.outset + depth / 2;
    const faces = [
      [[x0,bottom,v0],[x1,bottom,v0],[x1,top,v0],[x0,top,v0]],
      [[x1,bottom,v1],[x0,bottom,v1],[x0,top,v1],[x1,top,v1]],
      [[x0,bottom,v1],[x0,bottom,v0],[x0,top,v0],[x0,top,v1]],
      [[x1,bottom,v0],[x1,bottom,v1],[x1,top,v1],[x1,top,v0]],
      [[x0,top,v0],[x1,top,v0],[x1,top,v1],[x0,top,v1]],
      [[x0,bottom,v1],[x1,bottom,v1],[x1,bottom,v0],[x0,bottom,v0]],
    ];
    for (const g of [geometry, mediumGeometry]) for (const face of faces) quad(g, face, post.colour);
    const ring = [[x0,v0],[x1,v0],[x1,v1],[x0,v1],[x0,v0]].map(([u,v]) => {
      const p = at(u,0,v); return [p[0],p[2]];
    });
    colliders.push({id: seed.id + ':' + id, rings: [ring], minHeight: bottom,
      height: top, noDoor: true, walkerRecoveryNormal: [...frame.normal]});
  };
  box('pier', post.width, post.depth, post.base, post.base + post.height - post.capHeight);
  box('cap', post.capWidth, post.capDepth, post.base + post.height - post.capHeight, post.base + post.height);

  // Four-point closed rubber cross-section, with a real open centre. The small
  // centre is below avatar clearance; a finite low hull bounds collision only.
  const lean = tyre.leanDegrees * Math.PI / 180, n = tyre.segments;
  const radius = tyre.radius, centreY = tyre.base + radius * Math.cos(lean) + tyre.depth / 2 * Math.sin(lean);
  const profile = [[radius,-tyre.depth/2],[tyre.innerRadius,-tyre.depth/2],
    [tyre.innerRadius,tyre.depth/2],[radius,tyre.depth/2]];
  const tyrePoints = [];
  for (const [r,d] of profile) for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, y = Math.sin(a) * r;
    tyrePoints.push([tyre.along + Math.cos(a) * r,
      centreY + y * Math.cos(lean) - d * Math.sin(lean),
      tyre.outset - y * Math.sin(lean) - d * Math.cos(lean)]);
  }
  for (const g of [geometry, mediumGeometry]) {
    const start = g.positions.length / 3, rgb = new T.Color(tyre.colour).toArray();
    for (const p of tyrePoints) {g.positions.push(...at(...p)); g.colors.push(...rgb); g.uv.push(...style.solid);}
    for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) {
      const a = start + k * n + i, b = start + k * n + (i + 1) % n;
      const c = start + ((k + 1) % 4) * n + (i + 1) % n, d = start + ((k + 1) % 4) * n + i;
      g.indices.push(a,c,b,a,d,c);
    }
  }
  const minV = Math.min(...tyrePoints.map(p => p[2])), maxV = Math.max(...tyrePoints.map(p => p[2]));
  const ring = [[tyre.along-radius,minV],[tyre.along+radius,minV],
    [tyre.along+radius,maxV],[tyre.along-radius,maxV],[tyre.along-radius,minV]].map(([u,v]) => {
    const p = at(u,0,v); return [p[0],p[2]];
  });
  colliders.push({id: seed.id + ':resting-tyre', rings: [ring], minHeight: tyre.base,
    height: Math.max(...tyrePoints.map(p => p[1])), noDoor: true, walkerRecoveryNormal: [...frame.normal]});
  for (const collider of colliders) for (const mask of obstacles) {
    if (pc.intersection(collider.rings, mask).length) throw Error('Furniture conflicts with a retained native building or road');
  }
  if (geometry.positions.length / 3 > 112 || mediumGeometry.positions.length / 3 > 112) {
    throw Error('Furniture exceeds its fixed shared-batch allowance');
  }
  return {...seed, frame: {...frame}, geometry, mediumGeometry, colliders,
    tyreCentre: at(tyre.along,centreY,tyre.outset), dimensionsEstimated: true,
    currentAppearanceVerified: false, gateLeafBuilt: false, roadAccessChanged: false,
    publicAdmissionVerified: false, newLights: 0};
}
