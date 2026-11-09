import pc from 'polygon-clipping';
// Offline estimated alternative, deliberately separate from released native data.
export function preparePorchCandidate(edge, bodyRings, dimensions, {edgeIsEave=false}={}) {
 if (!Array.isArray(edge) || edge.length!==2 || edge.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)) || !Array.isArray(bodyRings) || !bodyRings.length || bodyRings.length>32 || bodyRings.some(r=>r.length<4||r.length>256||r.some(p=>p.length!==2||!p.every(Number.isFinite)) || r[0].some((v,k)=>v!==r.at(-1)[k]))) throw Error('Bounded closed porch geometry required');
 const d=dimensions;
 if(!d || d.rises!==6 || !['landingDepth','stairRun','rise','flare','canopyProjection','canopyBackHeight','canopyFrontHeight'].every(k=>Number.isFinite(d[k])&&d[k]>0&&d[k]<=5) || d.rise>.2 || d.canopyFrontHeight<=d.rise*d.rises+1.8 || d.canopyBackHeight<d.canopyFrontHeight) throw Error('Bounded estimated porch dimensions required');
 const origin=edge[0],sx=111320*Math.cos(origin[1]*Math.PI/180),sy=111320;
 if(Math.abs(origin[1])>=85 || Math.abs(origin[0])>180) throw Error('Invalid porch projection');
 const local=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*sy],geo=p=>[origin[0]+p[0]/sx,origin[1]+p[1]/sy];
 const B=local(edge[1]),length=Math.hypot(...B);
 if(length<2||length>30||bodyRings.flat().some(p=>Math.hypot(...local(p))>200)) throw Error('Porch extent outside bounds');
 const along=B.map(v=>v/length),normal=[along[1],-along[0]];
 // This property faces northeast. A reversed selection must be resolved at source.
 if(normal[0]<=0 || normal[1]<=0) throw Error('Expected southeast-to-northwest edge facing northeast');
 const shift=edgeIsEave?-d.canopyProjection:0;
 const point=(u,v)=>[along[0]*u+normal[0]*(v+shift),along[1]*u+normal[1]*(v+shift)];
 const ring=(u0,v0,u1,v1)=>[point(u0,v0),point(u1,v0),point(u1,v1),point(u0,v1),point(u0,v0)];
 const signed=r=>r.slice(1).reduce((n,p,i)=>n+r[i][0]*p[1]-p[0]*r[i][1],0)/2;
 const area=polys=>polys.reduce((n,p)=>n+Math.abs(signed(p[0]))-p.slice(1).reduce((m,r)=>m+Math.abs(signed(r)),0),0);
 const body=[bodyRings.map(r=>r.map(local))], height=d.rises*d.rise;
 const terraces=[{id:'landing',height,ring:ring(0,0,length,d.landingDepth)}];
 const treadDepth=d.stairRun/(d.rises-1);
 for(let i=0;i<d.rises-1;i++) {
  const v0=d.landingDepth+i*treadDepth,v1=d.landingDepth+(i+1)*treadDepth,f0=d.flare*i/(d.rises-1),f1=d.flare*(i+1)/(d.rises-1);
  terraces.push({id:'tread-'+(i+1),height:height-(i+1)*d.rise,ring:[point(-f0,v0),point(length+f0,v0),point(length+f1,v1),point(-f1,v1),point(-f0,v0)]});
 }
 const footprint=[[[point(0,0),point(length,0),point(length,d.landingDepth),point(length+d.flare,d.landingDepth+d.stairRun),point(-d.flare,d.landingDepth+d.stairRun),point(0,d.landingDepth),point(0,0)]]];
 // Open the estimated covered wedge to the exterior; do not leave an opaque
 // orphan wall in front of the stairs. This cut is a REVIEW candidate only.
 const mask=[ring(-d.flare,0,length+d.flare,12)],removed=pc.intersection(body,mask),rooms=pc.difference(body,mask);
 const roofCorners=[point(0,0),point(length,0),point(length,d.canopyProjection),point(0,d.canopyProjection)];
 const roofHeights=[d.canopyBackHeight,d.canopyBackHeight,d.canopyFrontHeight,d.canopyFrontHeight];
 const roof=roofCorners.map((p,i)=>[...geo(p).slice(0,1),roofHeights[i],geo(p)[1]]);
 const polygons=p=>p.map(poly=>poly.map(r=>r.map(geo)));
 return {id:edgeIsEave?'visible-edge-as-eave':'visible-edge-as-wall-attachment',estimated:true,runtimeActivated:false,absoluteAccuracyMetres:null,publicAdmissionGranted:false,
  widthMetresEstimated:length,edgeShiftMetresEstimated:shift,wallAttachment:[geo(point(0,0)),geo(point(length,0))],
  terraces:terraces.map(t=>({...t,ring:t.ring.map(geo),floorId:null,authoritativeFloorRegistered:false})),
  stairFootprint:polygons(footprint),canopySurfaceTriangles:[[roof[0],roof[1],roof[2]],[roof[0],roof[2],roof[3]]],
  candidateCut:polygons([mask]),roomBodiesEstimated:polygons(rooms),removedBody:polygons(removed),
  review:{originalBodyArea:area(body),roomArea:area(rooms),removedBodyArea:area(removed),terraceArea:area(footprint),existingBodyUnderTerraces:area(pc.intersection(body,footprint)),floorDatumMetres:0,estimatedLandingHeight:height,treadDepth,closedPrivateGlazingRequired:true,roofClippingRequired:true,sharedCollisionAndFloorIntegrationRequired:true}};
}

// Clip each affine roof plane offline while retaining its source index, holes
// and height equation. Cut-edge fascia/caps still require a connected review.
export function clipRoofForPorch(surfaceTriangles, candidateCut) {
 if(!Array.isArray(surfaceTriangles)||!surfaceTriangles.length||surfaceTriangles.length>256||!Array.isArray(candidateCut)||candidateCut.length!==1||candidateCut[0].length!==1) throw Error('Bounded roof and cut required');
 const ring=candidateCut[0][0];
 if(ring.length<4||ring.length>16||ring.some(p=>p.length!==2||!p.every(Number.isFinite))||ring[0].some((v,k)=>v!==ring.at(-1)[k])) throw Error('Closed cut required');
 const origin=ring[0],sx=111320*Math.cos(origin[1]*Math.PI/180),sy=111320;
 if(Math.abs(origin[0])>180||Math.abs(origin[1])>=85) throw Error('Invalid roof projection');
 const local=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*sy],mask=[ring.map(local)],patches=[];
 const signed=r=>r.slice(1).reduce((n,p,i)=>n+r[i][0]*p[1]-p[0]*r[i][1],0)/2;
 const area=poly=>Math.abs(signed(poly[0]))-poly.slice(1).reduce((n,r)=>n+Math.abs(signed(r)),0);
 let originalProjectedArea=0,remainingProjectedArea=0;
 surfaceTriangles.forEach((tri,sourceTriangle)=>{
  if(tri.length!==3||tri.some(v=>v.length!==3||!v.every(Number.isFinite)||v[1]<0||v[1]>100)) throw Error('Invalid roof triangle');
  const [A,B,C]=tri.map(v=>local([v[0],v[2]]));
  if([A,B,C].some(p=>Math.hypot(...p)>200)) throw Error('Roof beyond200m');
  const determinant=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]);
  if(Math.abs(determinant)<1e-9) throw Error('Degenerate projected roof surface');
  const a=((tri[1][1]-tri[0][1])*(C[1]-A[1])-(tri[2][1]-tri[0][1])*(B[1]-A[1]))/determinant;
  const b=((B[0]-A[0])*(tri[2][1]-tri[0][1])-(C[0]-A[0])*(tri[1][1]-tri[0][1]))/determinant;
  const height=p=>tri[0][1]+a*(p[0]-A[0])+b*(p[1]-A[1]);
  const polygon=[[A,B,C,A]];originalProjectedArea+=area(polygon);
  for(const p of pc.difference(polygon,mask)) {
   const projectedArea=area(p); if(projectedArea<1e-8) continue;
   remainingProjectedArea+=projectedArea;
   patches.push({sourceTriangle,rings:p.map(r=>r.map(v=>[origin[0]+v[0]/sx,height(v),origin[1]+v[1]/sy]))});
  }
 });
 return {patches,originalProjectedArea,remainingProjectedArea,removedProjectedArea:originalProjectedArea-remainingProjectedArea,cutEdgeCapsPrepared:false,runtimeActivated:false};
}
