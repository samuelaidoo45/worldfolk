import * as T from '../../public/game/three.module.js';
import pc from 'polygon-clipping';
import {createHash} from 'node:crypto';

// Offline only. Four hip planes or two gable planes follow the native long edge,
// including holes/notches; no polygon clipping/tessellation runs in gameplay.
export function prepareNativeHipRoof(building){return prepareNativeRoof(building,'hip');}
export function prepareNativeGableRoof(building){return prepareNativeRoof(building,'gable');}
export function prepareNativeMonoRoof(building){return prepareNativeRoof(building,'mono');}
export function prepareNativeFlatRoof(building){return prepareNativeRoof(building,'flat');}
// Surveyed native ownership is unchanged by an estimated change of roof level.
// Split once offline, including holes; renderer and collision consume the same
// sections rather than a high invisible box over the lower half of the wing.
export function prepareNativeSectionedRoof(building){
 const seed=building.roofSections,r=building.rings[0],a=r[seed.faceIndex],b=r[seed.faceIndex+1];
 const sx=111320*Math.cos(a[1]*Math.PI/180),sy=111320,dx=(b[0]-a[0])*sx,dy=(b[1]-a[1])*sy,len=Math.hypot(dx,dy),u=[dx/len,dy/len],v=[-u[1],u[0]];
 const project=p=>{const x=(p[0]-a[0])*sx,y=(p[1]-a[1])*sy;return[x*u[0]+y*u[1],x*v[0]+y*v[1]];};
 const geo=p=>[a[0]+(p[0]*u[0]+p[1]*v[0])/sx,a[1]+(p[0]*u[1]+p[1]*v[1])/sy];
 const native=building.rings.map(r=>r.map(project)),ps=native.flat(),lo=Math.min(...ps.map(p=>p[0])),hi=Math.max(...ps.map(p=>p[0])),bottom=Math.min(...ps.map(p=>p[1]))-1,top=Math.max(...ps.map(p=>p[1]))+1;
 const bodySections=[],wallSpans=[],surfaceTriangles=[],capTriangles=[];let start=0,planes=0;
 for(const [sectionIndex,s]of seed.sections.entries()){
  if(!(s.endFraction>start&&s.endFraction<=1&&s.wallHeight>0&&s.roofRise>0))throw Error('Invalid native roof section: '+building.id);
  const L=lo+(hi-lo)*start,R=lo+(hi-lo)*s.endFraction,clip=[[[L,bottom],[R,bottom],[R,top],[L,top],[L,bottom]]];
  const polygons=pc.intersection(native,clip);
  for(const polygon of polygons){
   const rings=polygon.map(r=>r.map(geo)),section={sectionIndex,rings,wallHeight:s.wallHeight,roofRise:s.roofRise,topHeight:s.wallHeight+s.roofRise+.1};bodySections.push(section);
   const roof=prepareNativeHipRoof({...building,...section});surfaceTriangles.push(...roof.surfaceTriangles);capTriangles.push(...roof.capTriangles);planes+=roof.planes;
  }
  building.rings.forEach((ring,ringIndex)=>ring.slice(1).forEach((B,faceIndex)=>{
   const A=ring[faceIndex],x=project(A)[0],delta=project(B)[0]-x;
   let low=0,high=1;
   if(Math.abs(delta)<1e-8){if(x<L-1e-7||x>R+1e-7)return;}
   else {const t0=(L-x)/delta,t1=(R-x)/delta;low=Math.max(0,Math.min(t0,t1));high=Math.min(1,Math.max(t0,t1));}
   if(high-low>1e-7)wallSpans.push({ringIndex,faceIndex,minFraction:low,maxFraction:high,wallHeight:s.wallHeight});
  }));start=s.endFraction;
 }
 if(start!==1||!bodySections.length)throw Error('Incomplete native roof sections: '+building.id);
 return {sourceId:building.id,kind:'sectioned-hip',nativeRings:building.rings,sourceGeometrySha256:createHash('sha256').update(JSON.stringify(building.rings)).digest('hex'),wallHeight:building.wallHeight,roofRise:building.roofRise,roofColor:building.roofColor,bodySections,wallSpans,planes,surfaceTriangles,capTriangles,dimensionsEstimated:true,currentAppearanceVerified:false};
}
function prepareNativeRoof(building,kind){
 const origin=building.rings[0][0],sx=111320*Math.cos(origin[1]*Math.PI/180),sy=111320;
 const metre=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*sy];
 const ring=building.rings[0].map(metre),edges=ring.slice(1).map((p,i)=>[ring[i],p]);
 const [a,b]=edges.sort((p,q)=>Math.hypot(...q[1].map((v,k)=>v-q[0][k]))-Math.hypot(...p[1].map((v,k)=>v-p[0][k])))[0];
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/length,(b[1]-a[1])/length],v=[-u[1],u[0]];
 const project=p=>{const q=metre(p);return[q[0]*u[0]+q[1]*u[1],q[0]*v[0]+q[1]*v[1]];};
 const native=building.rings.map(r=>r.map(project)),points=native.flat(),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const U=Math.min(...xs),X=Math.max(...xs),V=Math.min(...ys),Y=Math.max(...ys),half=Math.min(X-U,Y-V)/2,mid=(V+Y)/2;
 if(!Number.isFinite(half)||half<.1||X-U<Y-V)throw Error('Invalid native roof frame: '+building.id);
 const closed=ps=>[...ps,ps[0]];
 const cells=kind==='mono'||kind==='flat'?[closed([[U,V],[X,V],[X,Y],[U,Y]])]:kind==='gable'?[
  closed([[U,V],[X,V],[X,mid],[U,mid]]),
  closed([[U,mid],[X,mid],[X,Y],[U,Y]])
 ]:[
  closed([[U,V],[X,V],[X-half,mid],[U+half,mid]]),
  closed([[U,Y],[U+half,mid],[X-half,mid],[X,Y]]),
  closed([[U,V],[U+half,mid],[U,Y]]),
  closed([[X,V],[X,Y],[X-half,mid]]),
 ];
 const height=p=>{
  if(kind==='flat')return building.wallHeight+.1;
  if(kind==='mono')return building.wallHeight+building.roofRise*Math.max(0,Math.min(1,building.roofSlopeSign===-1?(Y-p[1])/(Y-V):(p[1]-V)/(Y-V)));
  return building.wallHeight+(kind==='gable'?0:.1)+building.roofRise*Math.max(0,Math.min(1,(kind==='gable'?Math.min(p[1]-V,Y-p[1]):Math.min(p[0]-U,X-p[0],p[1]-V,Y-p[1]))/half));
 };
 const geo=(p,y=height(p))=>[origin[0]+(p[0]*u[0]+p[1]*v[0])/sx,y,origin[1]+(p[0]*u[1]+p[1]*v[1])/sy];
 const surfaceTriangles=[],capTriangles=[],planes=[];
 const boundary=native.flatMap(r=>r.slice(1).map((p,i)=>[r[i],p]));
 const distance=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};
 for(const cell of cells){
  const polygons=pc.intersection(native,[cell]);planes.push(polygons);
  for(const rings of polygons){
   const shape=new T.Shape(rings[0].slice(0,-1).map(p=>new T.Vector2(...p)));
   for(const hole of rings.slice(1))shape.holes.push(new T.Path(hole.slice(0,-1).map(p=>new T.Vector2(...p))));
   const g=new T.ShapeGeometry(shape),p=g.attributes.position,index=g.index.array;
   for(let i=0;i<index.length;i+=3)surfaceTriangles.push(Array.from(index.slice(i,i+3),j=>geo([p.getX(j),p.getY(j)])));
   g.dispose();
   // A clipped notch can cut across a raised hip face. Close that edge down
   // to the native wall top rather than leaving a floating roof/skirt gap.
   for(const r of rings)for(let i=1;i<r.length;i++){
    const A=r[i-1],B=r[i];if(Math.hypot(B[0]-A[0],B[1]-A[1])<1e-5)continue;
    if(!boundary.some(([a,b])=>distance(A,a,b)<1e-5&&distance(B,a,b)<1e-5))continue;
    if(height(A)>building.wallHeight+1e-6)capTriangles.push([geo(A,building.wallHeight),geo(B,building.wallHeight),geo(A)]);
    if(height(B)>building.wallHeight+1e-6)capTriangles.push([geo(B,building.wallHeight),geo(B),geo(A)]);
   }
  }
 }
 return {sourceId:building.id,kind,nativeRings:building.rings,sourceGeometrySha256:createHash('sha256').update(JSON.stringify(building.rings)).digest('hex'),wallHeight:building.wallHeight,roofRise:building.roofRise,roofColor:building.roofColor,planes:planes.length,surfaceTriangles,capTriangles,dimensionsEstimated:true,currentAppearanceVerified:false};
}
