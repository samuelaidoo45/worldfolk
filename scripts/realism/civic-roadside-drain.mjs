import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {prepareCivicPavement} from './civic-frontage-geometry.mjs';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Offline only. Historical surface observations retain the native road and
// neighbouring exclusions. A covered drain is a walkable lid, not an open ditch
// or a claim about its underground dimensions/capacity.
export function prepareCivicRoadsideDrain(seed, road, obstacles, previousSurfaces) {
  const [south, north] = seed.roadIntervalLatitude;
  const centerline = [];
  for (let i = 1; i < road.coordinates.length; i++) {
    const a = road.coordinates[i - 1], b = road.coordinates[i];
    if (b[1] <= a[1]) throw Error('Valco drain expects the retained northbound native line');
    const low = Math.max(a[1], south), high = Math.min(b[1], north);
    if (high <= low) continue;
    const at = latitude => [a[0] + (b[0] - a[0]) * (latitude - a[1]) / (b[1] - a[1]), latitude];
    if (!centerline.length) centerline.push(at(low));
    centerline.push(at(high));
  }
  if (centerline.length < 2) throw Error('Roadside interval has no native road');
  const segment = (a, b, offset) => {
    const dx = (b[0] - a[0]) * 110800, dy = (b[1] - a[1]) * 111320;
    const length = Math.hypot(dx, dy), normal = [-dy / length, dx / length];
    return {a: offsetMetres(a, normal[0] * offset, normal[1] * offset),
      b: offsetMetres(b, normal[0] * offset, normal[1] * offset), length, normal};
  };
  const segments = centerline.slice(1).map((b, i) => segment(centerline[i], b, seed.drainOffsetMetres));
  const ribbon=(parts,width)=>{
    const strips=parts.map(({a,b,normal})=>[[
      offsetMetres(a,...normal.map(v=>v*width/2)),offsetMetres(b,...normal.map(v=>v*width/2)),
      offsetMetres(b,...normal.map(v=>-v*width/2)),offsetMetres(a,...normal.map(v=>-v*width/2)),
      offsetMetres(a,...normal.map(v=>v*width/2))
    ]]);
    const joins=parts.slice(1).flatMap((s,i)=>[
      [[s.a,strips[i][0][1],strips[i+1][0][0],s.a]],
      [[s.a,strips[i][0][2],strips[i+1][0][3],s.a]]
    ]);
    return pc.union(...strips,...joins);
  };
  const area = rings => Math.abs(rings[0].slice(1).reduce((sum, p, i) => {
    const a = rings[0][i], o = rings[0][0];
    return sum + (a[0] - o[0]) * (p[1] - o[1]) - (p[0] - o[0]) * (a[1] - o[1]);
  }, 0) / 2) * 110800 * 111320;
  const exclusions = [...obstacles, ...previousSurfaces.map(s => s.rings)];
  const covers = pc.difference(ribbon(segments,seed.drainWidth), ...exclusions).filter(r => area(r) >= .05);
  // The street reference shows paving meeting the grate. Calibrated overhead
  // is tree-obscured at that edge: tie its traced apron to the retained road's
  // outer lid edge, rather than leaving an invented bare strip between them.
  const side=Math.sign(seed.drainOffsetMetres)||1;
  const ties=centerline.slice(1).map((b,i)=>segment(centerline[i],b,seed.drainOffsetMetres+side*(seed.drainWidth/2+seed.apronTieWidth/2)));
  const paving = pc.difference(pc.union(seed.groundRings,ribbon(ties,seed.apronTieWidth)), ...covers, ...exclusions).filter(r => area(r) >= .2);
  const surfaces = [...paving.map((rings, i) => ({id: seed.id + '-paving-' + i, kind: 'paving', rings})),
    ...covers.map((rings, i) => ({id: seed.id + '-cover-' + i, kind: 'covered-drain', rings}))]
    .map(s => ({...s, zone: seed.zone, referenceId: seed.referenceId, dimensionsEstimated: true}));
  const axis = {a: centerline[0], b: centerline.at(-1)};
  const walks = surfaces.map(s => prepareCivicPavement(s, {...axis,
    name: s.kind === 'covered-drain' ? 'Valco covered drain' : 'Valco paved roadside apron',
    pavingPattern: s.kind === 'covered-drain' ? 'plain' : 'block',
    colour: s.kind === 'covered-drain' ? '#414b48' : '#aaa79b'}, seed.surfaceHeight, seed.referenceId));
  for (const w of walks.filter(w => w.pavingPattern === 'plain')) {
    // Millimetre recess shades the cosmetic slots; the closed lid remains
    // walkable at its bar tops rather than exposing an underground void.
    for (let i=0; i<w.geometry.topVertexCount; i++) w.geometry.positions[i*3+1] = seed.surfaceHeight-.001;
  }
  const geometry = {positions: [], indices: [], colors: [], uv: []};
  let grateBars = 0;
  for (const s of segments) {
    const dx = (s.b[0] - s.a[0]) * 110800 / s.length, dy = (s.b[1] - s.a[1]) * 111320 / s.length;
    const count = Math.floor(s.length / seed.gratePitch);
    for (let i = 1; i < count; i++) {
      const center = s.a.map((v, k) => v + (s.b[k] - v) * i / count), corners = [];
      for (const [u, v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) corners.push(offsetMetres(center,
        dx * u * seed.grateBarWidth / 2 + s.normal[0] * v * seed.drainWidth / 2,
        dy * u * seed.grateBarWidth / 2 + s.normal[1] * v * seed.drainWidth / 2));
      const ring = [...corners, corners[0]];
      // Trim end bars at native/previous-surface exclusions; never bridge a held gap.
      for (const rings of pc.intersection([ring], covers).filter(r => area(r) >= .0001)) {
        const sx=111320*Math.cos(center[1]*Math.PI/180);
        const shape=new T.Shape(rings[0].slice(0,-1).map(p=>new T.Vector2((p[0]-center[0])*sx,(p[1]-center[1])*111320)));
        for(const hole of rings.slice(1))shape.holes.push(new T.Path(hole.slice(0,-1).map(p=>new T.Vector2((p[0]-center[0])*sx,(p[1]-center[1])*111320))));
        const g=new T.ShapeGeometry(shape),start=geometry.positions.length/3;
        for(let j=0;j<g.attributes.position.count;j++){
          geometry.positions.push(center[0]+g.attributes.position.getX(j)/sx,seed.grateTop,center[1]+g.attributes.position.getY(j)/111320);
          geometry.colors.push(.22,.25,.23);geometry.uv.push(...style.solid);
        }
        geometry.indices.push(...Array.from(g.index.array,i=>i+start));g.dispose();grateBars++;
      }
    }
  }
  return {...seed, centerline, segments, surfaceIds: surfaces.map(s => s.id), surfaces, walks,
    pavingAreaM2: paving.reduce((n,r) => n + area(r), 0), coverAreaM2: covers.reduce((n,r) => n + area(r), 0),
    grateBars, geometry, mediumGeometry:{positions:[],indices:[],colors:[],uv:[]}};
}
