import * as T from '../../public/game/three.module.js';
import {prepareRoofEnvelope} from './roof-envelope.mjs';
// Research/preparation only. No runtime import or source-contour mutation.
export function triangulateRoofPatch(patch) {
 const rings=patch.rings.map(r=>r.slice(0,-1));
 if(!rings.length||rings.some(r=>r.length<3||r.length>256||r.some(v=>v.length!==3||!v.every(Number.isFinite)))) throw Error('Invalid roof patch');
 const origin=rings[0][0],sx=111320*Math.cos(origin[2]*Math.PI/180);
 const projected=rings.map(r=>r.map(v=>new T.Vector2((v[0]-origin[0])*sx,(v[2]-origin[2])*111320))),vertices=rings.flat();
 return T.ShapeUtils.triangulateShape(projected[0],projected.slice(1)).map(indices=>indices.map(i=>vertices[i]));
}
// Difference against a convex cut in projected ground coordinates, interpolating
// the full3D edge. Unlike a projected polygon operation, this retains vertical
// roof-level caps whose ground projection has zero area.
export function subtractVerticalCut(triangles, cut) {
 if(!Array.isArray(triangles)||triangles.length>256||cut?.length!==1||cut[0].length!==1) throw Error('Bounded cap subtraction required');
 const r=cut[0][0],origin=r[0],sx=111320*Math.cos(origin[1]*Math.PI/180),local=p=>[(p[0]-origin[0])*sx,p[1],(p[2]-origin[1])*111320];
 if(r.length<4||r.length>16||r[0].some((v,k)=>v!==r.at(-1)[k])||r.some(p=>p.length!==2||!p.every(Number.isFinite))) throw Error('Closed cut required');
 const polygon=r.slice(0,-1).map(v=>[(v[0]-origin[0])*sx,(v[1]-origin[1])*111320]);
 const signed=polygon.reduce((n,A,i)=>{const B=polygon[(i+1)%polygon.length];return n+A[0]*B[1]-B[0]*A[1];},0),sign=Math.sign(signed);
 if(!sign) throw Error('Degenerate cut');
 for(let i=0;i<polygon.length;i++){const A=polygon[i],B=polygon[(i+1)%polygon.length],C=polygon[(i+2)%polygon.length];if(sign*((B[0]-A[0])*(C[1]-B[1])-(B[1]-A[1])*(C[0]-B[0])) < -1e-7) throw Error('Convex cut required');}
 const output=[];
 const clip=(points,dist,inside)=>{
  const out=[];for(let i=0;i<points.length;i++) {const A=points[i],B=points[(i+1)%points.length],a=dist(A),b=dist(B),keepA=inside?a>=-1e-8:a<=1e-8,keepB=inside?b>=-1e-8:b<=1e-8;if(keepA)out.push(A);if(keepA!==keepB){const t=a/(a-b);out.push(A.map((v,k)=>v+(B[k]-v)*t));}}
  return out;
 };
 for(const tri of triangles) {
  if(tri.length!==3||tri.some(v=>v.length!==3||!v.every(Number.isFinite))) throw Error('Invalid3D cap');
  let pending=tri.map(local);
  for(let i=0;i<polygon.length&&pending.length>=3;i++) {
   const A=polygon[i],B=polygon[(i+1)%polygon.length],len=Math.hypot(B[0]-A[0],B[1]-A[1]);
   const dist=p=>sign*((B[0]-A[0])*(p[2]-A[1])-(B[1]-A[1])*(p[0]-A[0]))/len;
   const exterior=clip(pending,dist,false);
   for(let j=1;j+1<exterior.length;j++) {
    const face=[exterior[0],exterior[j],exterior[j+1]],A=face[0],u=face[1].map((v,k)=>v-A[k]),v=face[2].map((x,k)=>x-A[k]);
    if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])<1e-8) continue;
    output.push(face.map(p=>[origin[0]+p[0]/sx,p[1],origin[1]+p[2]/111320]));
   }
   pending=clip(pending,dist,true);
  }
 }
 return output;
}
export function closePorchRoof(candidate, originalRoof, wallHeight) {
 if(!Number.isFinite(wallHeight)||wallHeight<=0||wallHeight>20||candidate.roomBodiesEstimated.length>8) throw Error('Bounded roof closure required');
 const source=candidate.upperRoofCandidate.patches.flatMap(triangulateRoofPatch),capTriangles=[],surfaceTriangles=[];
 for(const rings of candidate.roomBodiesEstimated) {
  const part=prepareRoofEnvelope([{surfaceTriangles:source}],rings,wallHeight);
  // The roof is already an exposed upper envelope. Keep its exact clipped
  // planes once, rather than duplicating surfaces per room polygon.
  if(!surfaceTriangles.length) surfaceTriangles.push(...part.surfaceTriangles);
  capTriangles.push(...part.capTriangles);
 }
 const internalSteps=subtractVerticalCut(originalRoof.stepTriangles??[],candidate.candidateCut);
 capTriangles.push(...internalSteps);
 return {surfaceTriangles,capTriangles,stepTriangles:internalSteps,wallHeight,sourceSurfaceTriangles:source.length,cutEdgeCapsPrepared:true,runtimeActivated:false,absoluteAccuracyMetres:null};
}

// Share coincident corners only within a single flat face direction. Preserve
// roof/cap creases; this is bounded preparation for this construction package.
export function indexPorchRoof(roof) {
 const triangles=[...roof.surfaceTriangles,...roof.capTriangles];
 if(!triangles.length||triangles.length>768||triangles.some(t=>t.length!==3||t.some(v=>v.length!==3||!v.every(Number.isFinite)||Math.abs(v[0])>180||Math.abs(v[2])>=85||v[1]<0||v[1]>100))) throw Error('Bounded roof mesh required');
 const origin=triangles[0][0],sx=111320*Math.cos(origin[2]*Math.PI/180),world=v=>[(v[0]-origin[0])*sx,v[1],-(v[2]-origin[2])*111320],positions=[],indices=[],normals=[],buckets=new Map();
 for(const tri of triangles) {
  const [A,B,C]=tri.map(world),u=B.map((v,k)=>v-A[k]),v=C.map((x,k)=>x-A[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n);
  if(length<1e-8) throw Error('Degenerate indexed roof face');
  const normal=n.map(v=>v/length);
  for(let k=0;k<3;k++) {
   const local=world(tri[k]),key=local.map(v=>Math.round(v*1e8)).join(',')+':'+normal.map(v=>Math.round(v*1e5)).join(',');
   let index=buckets.get(key);
   if(index===undefined){index=positions.length;buckets.set(key,index);positions.push(tri[k]);const canonical=normal.map(v=>Math.round(v*1e5)/1e5),scale=Math.hypot(...canonical);normals.push(canonical.map(v=>v/scale));}
   indices.push(index);
  }
 }
 return {positions,indices,normals,vertices:positions.length,triangles:triangles.length,unindexedVertices:triangles.length*3,coordinateMergeToleranceMetres:.00000002,flatNormalGroupingPrecision:.00001,runtimeActivated:false};
}
