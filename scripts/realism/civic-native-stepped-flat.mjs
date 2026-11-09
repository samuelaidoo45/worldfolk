import pc from 'polygon-clipping';
import {createHash} from 'node:crypto';
import {prepareNativeFlatRoof} from './native-hip-roof.mjs';

export const CIVIC_STEPPED_FLAT_LIMITS = Object.freeze({sections:32,rawTriangleVertices:768});
const FIELDS = new Set(['id','sourceId','referenceId','highRings','highWallHeight','lowWallHeight','roofColour']);
const fail = message => {throw Error('Civic stepped flat roof: '+message);};
const clone = rings => rings.map(r=>r.map(p=>[...p]));
const slug = value => typeof value==='string'&&/^[a-z0-9][a-z0-9-]{0,100}$/.test(value);
function validateRings(rings,name) {
  if(!Array.isArray(rings)||!rings.length||rings.length>16)fail(name+' rings missing or unbounded');
  for(const ring of rings) {
    if(!Array.isArray(ring)||ring.length<4||ring.length>1000)fail(name+' ring invalid');
    if(ring.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>=85))fail(name+' coordinate invalid');
    if(ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])fail(name+' ring not closed');
  }
}
const signedArea = ring => ring.slice(1).reduce((n,p,i)=>n+ring[i][0]*p[1]-p[0]*ring[i][1],0)/2;
const area = polygons => polygons.reduce((n,rings)=>n+rings.reduce((m,r,i)=>m+(i?-1:1)*Math.abs(signedArea(r)),0),0);

// Explicit measured/estimated height regions, not an inferred roof algorithm.
// The full native record remains the single owner. Prepared sections feed the
// existing renderer/finite-collider contract; no second collider list is added.
export function prepareNativeSteppedFlatRoof(building,seed) {
  if(!seed||typeof seed!=='object'||!building||typeof building!=='object')fail('building and seed required');
  for(const key of Object.keys(seed))if(!FIELDS.has(key))fail('unsupported seed override '+key);
  if(!slug(seed.id)||!slug(seed.referenceId))fail('stable context/reference IDs required');
  if(!Number.isSafeInteger(seed.sourceId)||seed.sourceId<=0||seed.sourceId!==building.id)fail('unknown or mismatched native source ID');
  validateRings(building.rings,'native');validateRings(seed.highRings,'high');
  for(const key of ['highWallHeight','lowWallHeight'])if(!Number.isFinite(seed[key])||seed[key]<=0||seed[key]>100)fail('invalid '+key);
  if(seed.highWallHeight<seed.lowWallHeight)fail('high height below low height');
  if(typeof seed.roofColour!=='string'||!/^#[0-9a-f]{6}$/i.test(seed.roofColour))fail('explicit RGB roof colour required');
  const sourceHeight=building.sourceWallHeight??building.wallHeight;
  if(!Number.isFinite(sourceHeight)||sourceHeight<=0)fail('invalid retained source height');
  const origin=building.rings[0][0],sx=111320*Math.cos(origin[1]*Math.PI/180),sy=111320;
  const local=rings=>rings.map(r=>r.map(p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*sy]));
  const geo=rings=>rings.map(r=>r.map(p=>[origin[0]+p[0]/sx,origin[1]+p[1]/sy]));
  const native=local(building.rings),requested=local(seed.highRings),tolerance=1e-6;
  if(area([native])<=tolerance||area([requested])<=tolerance)fail('empty native/high polygon');
  if(area(pc.difference(requested,native))>tolerance)fail('high region extends outside native plate or across a native hole');
  const high=pc.intersection(native,requested),low=pc.difference(native,...high);
  if(area(high)<=tolerance||area(low)<=tolerance)fail('both high and low native regions required');
  const union=pc.union(...high,...low);
  if(area(pc.difference(native,...union))+area(pc.difference(union,native))>tolerance
    || area(pc.intersection(high,low))>tolerance)fail('native partition lost, overlapped or filled geometry');
  const pieces=[...high.map(rings=>({rings,role:'high',wallHeight:seed.highWallHeight})),
    ...low.map(rings=>({rings,role:'low',wallHeight:seed.lowWallHeight}))];
  if(pieces.length>CIVIC_STEPPED_FLAT_LIMITS.sections)fail('32-section allowance exceeded');
  // Polygon clipping canonicalizes contours; sort disconnected regions so input
  // winding/order cannot reorder body/collision section IDs.
  const bounds=p=>[Math.min(...p.rings[0].map(q=>q[0])),Math.min(...p.rings[0].map(q=>q[1]))];
  pieces.sort((a,b)=>b.wallHeight-a.wallHeight||bounds(a)[0]-bounds(b)[0]||bounds(a)[1]-bounds(b)[1]||a.role.localeCompare(b.role));
  const bodySections=[],wallSpans=[],surfaceTriangles=[],capTriangles=[];
  for(const [sectionIndex,piece]of pieces.entries()) {
    const rings=geo(piece.rings),section={sectionIndex,role:piece.role,rings,wallHeight:piece.wallHeight,
      roofRise:0,topHeight:piece.wallHeight+.1};
    bodySections.push(section);
    const roof=prepareNativeFlatRoof({...building,rings,wallHeight:piece.wallHeight,roofRise:0,roofColor:seed.roofColour});
    surfaceTriangles.push(...roof.surfaceTriangles);capTriangles.push(...roof.capTriangles);
    // Only original external/hole boundaries receive facade spans. Artificial
    // split edges are body step closures, not extra native frontage/entrances.
    for(const [ringIndex,ring]of native.entries())for(let faceIndex=0;faceIndex<ring.length-1;faceIndex++) {
      const a=ring[faceIndex],b=ring[faceIndex+1],dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy;
      if(length2<1e-12)continue;
      const spans=[];
      for(const r of piece.rings)for(let i=0;i<r.length-1;i++) {
        const A=r[i],B=r[i+1];
        const distance=p=>Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)/Math.sqrt(length2);
        if(distance(A)>1e-6||distance(B)>1e-6)continue;
        const project=p=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length2;
        const lo=Math.max(0,Math.min(project(A),project(B))),hi=Math.min(1,Math.max(project(A),project(B)));
        if(hi-lo>1e-8)spans.push([lo,hi]);
      }
      spans.sort((a,b)=>a[0]-b[0]);const merged=[];
      for(const span of spans){const last=merged.at(-1);if(last&&span[0]<=last[1]+1e-8)last[1]=Math.max(last[1],span[1]);else merged.push([...span]);}
      for(const [minFraction,maxFraction]of merged)wallSpans.push({sectionIndex,ringIndex,faceIndex,minFraction,maxFraction,wallHeight:piece.wallHeight});
    }
  }
  const rawTriangleVertices=(surfaceTriangles.length+capTriangles.length)*3;
  if(rawTriangleVertices>CIVIC_STEPPED_FLAT_LIMITS.rawTriangleVertices)fail('768-vertex roof allowance exceeded');
  return {sourceId:building.id,kind:'sectioned-flat',contextId:seed.id,referenceId:seed.referenceId,
    referenceIds:[...new Set([...(building.referenceIds||[]),seed.referenceId])].sort(),
    nativeRings:clone(building.rings),sourceGeometrySha256:createHash('sha256').update(JSON.stringify(building.rings)).digest('hex'),
    sourceBodyHeightMetres:sourceHeight,modelBodyHeightMetres:Math.max(seed.highWallHeight,seed.lowWallHeight),
    wallHeight:Math.max(seed.highWallHeight,seed.lowWallHeight),roofRise:0,roofColor:seed.roofColour,
    bodySections,wallSpans,planes:bodySections.length,surfaceTriangles,capTriangles,
    counts:{sections:bodySections.length,rawTriangleVertices},dimensionsEstimated:true,
    currentAppearanceVerified:false,publicAdmissionVerified:false,hiddenFacadesNeutral:true};
}
