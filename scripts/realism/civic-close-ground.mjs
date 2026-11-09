import pc from 'polygon-clipping';
import {prepareCivicPavement} from './civic-frontage-geometry.mjs';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

const ROLES = new Set(['bare-apron', 'channel-floor', 'drain-lip', 'loose-cover']);
const clone = value => JSON.parse(JSON.stringify(value));
const emptyGeometry = () => ({positions: [], indices: [], colors: [], uv: []});
const fail = message => {throw Error('Finance Close ground: ' + message);};
function label(value, name) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9-]{0,100}$/.test(value)) fail(name + ' must be a stable lowercase ID');
  return value;
}
function validateRings(rings) {
  if (!Array.isArray(rings) || !rings.length || rings.length > 16) fail('piece needs bounded polygon rings');
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length < 4 || ring.length > 1000) fail('invalid polygon ring');
    for (const p of ring) if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)
      || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90) fail('invalid WGS84 coordinate');
    if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) fail('polygon ring is not closed');
  }
}
function bounds(rings) {
  const ps = rings.flat();
  return [Math.min(...ps.map(p=>p[0])), Math.min(...ps.map(p=>p[1])), Math.max(...ps.map(p=>p[0])), Math.max(...ps.map(p=>p[1]))];
}
const overlaps = (a,b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
function areaM2(rings) {
  const longitudeScale = 111320 * Math.cos(rings[0][0][1] * Math.PI / 180);
  return rings.reduce((sum,ring,index) => {
    const origin = ring[0];
    const twiceArea = ring.slice(1).reduce((n,p,i) => n
      + (ring[i][0]-origin[0])*(p[1]-origin[1]) - (p[0]-origin[0])*(ring[i][1]-origin[1]),0);
    return sum + (index ? -1 : 1) * Math.abs(twiceArea) / 2;
  },0) * longitudeScale * 111320;
}
const polygonsArea = polygons => polygons.reduce((sum,rings)=>sum+areaM2(rings),0);

// Explicit historical cover/lip/ground pieces only. This creates no excavated
// negative invert, continuous pavement/drain network, parking or private access.
// Every retained raised polygon shares one exact mesh, floor and source record.
export function prepareFinanceCloseGround(seed, shelter, obstacles, earlierSurfaces, retainedSolids = []) {
  label(seed.id,'id'); label(seed.zone,'zone'); label(seed.referenceId,'referenceId');
  if (!Array.isArray(seed.pieces) || !seed.pieces.length || seed.pieces.length > 32) fail('pieces must be a bounded nonempty list');
  if (!Number.isInteger(seed.maxVertices) || seed.maxVertices < 1 || seed.maxVertices > 700) fail('maxVertices must be within the existing700-vertex allowance');
  if (!shelter?.roofCollider?.rings || !Array.isArray(shelter.colliders) || !Array.isArray(shelter.frontEdge)
    || shelter.frontEdge.length !== 2) fail('source-bound shelter roof, solids and frame are required');
  const axis = {a: shelter.frontEdge[0], b: shelter.frontEdge[1]};
  const exclusions = [], seenExclusions = new Set();
  function exclusion(value, kind, fallbackId) {
    const rings = value.rings || value;
    validateRings(rings);
    const key = JSON.stringify(rings);
    if (seenExclusions.has(key)) return;
    seenExclusions.add(key); exclusions.push({rings, bounds: bounds(rings), kind, id: value.id || fallbackId});
  }
  // Ground excludes the whole native shelter, unlike its inset support builder.
  // The roof witness retains the original native outline/holes independently of
  // whether the caller accidentally omitted that building from its obstacle list.
  exclusion(shelter.roofCollider, 'native-shelter', shelter.roofCollider.id);
  obstacles.forEach((p,i)=>exclusion(p,'native-building-or-road','native-'+i));
  earlierSurfaces.forEach((s,i)=>exclusion(s,'earlier-surface','surface-'+i));
  shelter.colliders.forEach((c,i)=>exclusion(c,'shelter-solid','shelter-solid-'+i));
  retainedSolids.forEach((c,i)=>exclusion(c,'retained-solid','retained-solid-'+i));
  const surfaces = [], walks = [], heldParts = [], componentAreas = [], ids = new Set();
  let actualGeometryVertices = 0;
  for (const piece of seed.pieces) {
    label(piece.id,'piece id');
    if (ids.has(piece.id)) fail('duplicate piece ID ' + piece.id); ids.add(piece.id);
    if (!['earth','paving'].includes(piece.kind) || !ROLES.has(piece.role)) fail('unsupported piece kind or role');
    if (!Number.isFinite(piece.height) || piece.height <= 0 || piece.height > .245) fail('piece top must be a positive reachable platform height no greater than0.245m');
    if (typeof piece.colour !== 'string' || !/^#[0-9a-f]{6}$/i.test(piece.colour)) fail('piece needs an explicit RGB colour estimate');
    if (piece.whole !== undefined && typeof piece.whole !== 'boolean') fail('whole must be boolean when supplied');
    validateRings(piece.rings);
    const selectedAreaM2 = areaM2(piece.rings);
    if (!Number.isFinite(selectedAreaM2) || selectedAreaM2 <= 0) fail('piece has no positive polygon area');
    const pieceBounds = bounds(piece.rings), whole = piece.whole === true || piece.role === 'loose-cover';
    let remaining = [clone(piece.rings)], clippingIndex = 0;
    for (const cut of exclusions) {
      if (!overlaps(pieceBounds,cut.bounds)) continue;
      // One exclusion at a time avoids degeneracies from duplicated/shared
      // native boundaries. Record the actual removed polygons before cutting.
      const intersection = remaining.flatMap(rings=>pc.intersection(rings,cut.rings));
      const removedAreaM2 = polygonsArea(intersection);
      if (removedAreaM2 <= 0) continue;
      if (whole) {
        heldParts.push({id: seed.id+'-'+piece.id, role: piece.role, rings: clone(piece.rings), areaM2: selectedAreaM2,
          referenceId: seed.referenceId, reason: 'whole-piece-conflicts-with-'+cut.kind, exclusionId: cut.id});
        remaining = []; break;
      }
      for (const [i,rings] of intersection.entries()) heldParts.push({id: seed.id+'-'+piece.id+'-excluded-'+clippingIndex+'-'+i,
        role: piece.role, rings, areaM2: areaM2(rings), referenceId: seed.referenceId,
        reason: 'piece-clipped-against-'+cut.kind, exclusionId: cut.id});
      remaining = remaining.flatMap(rings=>pc.difference(rings,cut.rings)); clippingIndex++;
      if (!remaining.length) break;
    }
    const retained = [];
    for (const [i,rings] of remaining.entries()) {
      const area = areaM2(rings), id = seed.id+'-'+piece.id+'-'+i;
      if (area < .01) {
        heldParts.push({id, role: piece.role, rings, areaM2: area, referenceId: seed.referenceId, reason: 'tiny-clipping-remnant-below0.01m2'});
        continue;
      }
      const surface = {id, zone: seed.zone, kind: piece.kind, role: piece.role, rings, floorHeight: piece.height,
        color: piece.colour, referenceId: seed.referenceId, dimensionsEstimated: true};
      const walk = prepareCivicPavement(surface,{...axis,pavingPattern:'plain',colour:piece.colour,
        name:'Finance Close historical '+piece.role.replaceAll('-',' ')},piece.height,seed.referenceId);
      if (seed.weathering === true) {
        // Original muted grain on existing top vertices only. Do not change
        // physical polygons, side faces or source any research image pixels.
        const [u,v,U,V] = style.closeGround, box = bounds(rings);
        for (let j=0;j<walk.geometry.topVertexCount;j++) {
          const x=walk.geometry.positions[j*3],y=walk.geometry.positions[j*3+2];
          // ShapeGeometry uses local Float32 coordinates. Clamp its tiny
          // boundary roundoff so a top never samples a neighbouring atlas cell.
          const fraction = (value,min,max) => Math.max(0,Math.min(1,(value-min)/(max-min)));
          walk.geometry.uv[j*2]=u+fraction(x,box[0],box[2])*(U-u);
          walk.geometry.uv[j*2+1]=v+fraction(y,box[1],box[3])*(V-v);
        }
        walk.weatheringEstimated = true;
        walk.mediumGeometry = {...walk.geometry, uv:Array(walk.geometry.positions.length/3).fill(style.solid).flat()};
      }
      const vertices = walk.geometry.positions.length / 3;
      if (!Number.isInteger(vertices) || actualGeometryVertices + vertices > seed.maxVertices) fail('actual prepared walk geometry exceeds the declared vertex allowance');
      actualGeometryVertices += vertices; surfaces.push(surface); walks.push(walk); retained.push(surface);
    }
    const retainedAreaM2 = retained.reduce((sum,s)=>sum+areaM2(s.rings),0);
    componentAreas.push({id: piece.id, role: piece.role, selectedAreaM2, retainedAreaM2,
      heldAreaM2: Math.max(0,selectedAreaM2-retainedAreaM2), retainedSurfaceIds: retained.map(s=>s.id), whole});
    // New pieces cannot hide an earlier cover/floor, even when their top heights
    // differ. Seed order is explicit construction priority, not a unioned apron.
    retained.forEach(s=>exclusion(s,'earlier-new-piece',s.id));
  }
  const channelHeights = seed.pieces.filter(p=>p.role==='channel-floor').map(p=>p.height);
  const lipHeights = seed.pieces.filter(p=>['drain-lip','loose-cover'].includes(p.role)).map(p=>p.height);
  return {...seed, surfaces, walks, surfaceIds: surfaces.map(s=>s.id), heldParts, componentAreas,
    retainedAreaM2: surfaces.reduce((sum,s)=>sum+areaM2(s.rings),0), actualGeometryVertices,
    geometry: emptyGeometry(), mediumGeometry: emptyGeometry(),
    estimatedVisibleReliefM: channelHeights.length && lipHeights.length ? Math.max(0,Math.max(...lipHeights)-Math.min(...channelHeights)) : 0,
    dimensionsEstimated: true, actualInvertBelowRoadVerified: false, drainNetworkVerified: false,
    currentAppearanceVerified: false, publicAdmissionVerified: false};
}
