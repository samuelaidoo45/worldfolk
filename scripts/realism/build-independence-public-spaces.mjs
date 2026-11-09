// Bake parcel detail once; runtime never performs this nested geometry survey.
import fs from 'node:fs/promises';import {createHash} from 'node:crypto';
import polygonClipping from 'polygon-clipping';
import {CIVIC_ROADS} from '../../public/game/independence-neighbourhood-map.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {PARK_RING,STADIUM_RING,SPACE_GATES,SPACE_PATHS,spaceRoadClear,spaceBuildingClear,spaceObstacle,MAY_NINE_MEMORIAL,STADIUM_TREE_ISLAND,STADIUM_PORTAL,spacePoint,spaceRect} from '../../public/game/independence-public-space-data.js';
import {distanceMetres,projectOnSegment,bearingTo} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';
const midpoint=(a,b)=>a.map((n,k)=>(n+b[k])/2);
function inset(p,center,metres){const d=distanceMetres(p,center);return p.map((n,k)=>n+(center[k]-n)*Math.min(.2,metres/(d||1)));}
function perimeter(ring,zone){
 const ps=ring.slice(0,-1),center=[0,1].map(k=>ps.reduce((n,p)=>n+p[k],0)/ps.length),lines=[];
 for(let i=1;i<ring.length;i++){
  const a=inset(ring[i-1],center,1.4),b=inset(ring[i],center,1.4),n=Math.ceil(distanceMetres(a,b)/3.5);
  for(let j=0;j<n;j++){
   const A=a.map((p,k)=>p+(b[k]-p)*j/n),B=a.map((p,k)=>p+(b[k]-p)*(j+1)/n),m=midpoint(A,B);
   if(![A,m,B].every(p=>areaInside(p,[ring])&&spaceRoadClear(p,.4)&&spaceBuildingClear(p,.45)))continue;
   // Leave actual openings, including every native footpath crossing the fence.
   if(SPACE_GATES[zone].some(g=>projectOnSegment(g,A,B).distance<(zone==='park'?4.5:7)))continue;
   if(CIVIC_ROADS.filter(r=>['path','pedestrian'].includes(r.class)).some(r=>r.coordinates.slice(1).some((p,k)=>[A,m,B].some(q=>projectOnSegment(q,r.coordinates[k],p).distance<2))))continue;
   lines.push({a:A,b:B,zone,height:zone==='park'?1.85:2.8,solid:zone==='stadium'&&i>=10});
  }
 }
 return lines;
}
const root=new URL('../../',import.meta.url);
const wingSourceFile='docs/realism/stadium-gate-wings-source.json';
const wingSource=JSON.parse(await fs.readFile(new URL(wingSourceFile,root),'utf8'));
for(const frame of wingSource.frames){
 const bytes=await fs.readFile(new URL(frame.file,root));
 if(createHash('sha256').update(bytes).digest('hex')!==frame.sha256)throw Error('Stadium wing reference frame changed');
}
const portalPoint=(x,z)=>spacePoint(STADIUM_PORTAL,x,z);
const wingRing=(x0,x1,z0,z1)=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1],[x0,z0]].map(([x,z])=>portalPoint(x,z));
const localWingPoint=position=>{
 const [lng,lat]=STADIUM_PORTAL.position,angle=STADIUM_PORTAL.rotation*Math.PI/180;
 const e=(position[0]-lng)*111320*Math.cos(lat*Math.PI/180),n=(position[1]-lat)*111320;
 return [e*Math.cos(angle)+n*Math.sin(angle),e*Math.sin(angle)-n*Math.cos(angle)];
};
// Clip centre lines at the replacement wall. Keep original fence slots so
// the unaffected pieces retain their geometry and collision identifiers.
function trimWingFence(fence){
 if(fence.zone!=='stadium'||!fence.solid)return fence;
 const a=localWingPoint(fence.a),b=localWingPoint(fence.b);
 for(const wing of wingSource.wings){
  const {body:[left,right,back,front]}=wing;
  let lo=0,hi=1;
  for(const [i,min,max] of [[0,left,right],[1,back,front]]){
   const delta=b[i]-a[i];
   if(Math.abs(delta)<1e-9){if(a[i]<min||a[i]>max)hi=-1;continue;}
   const t0=(min-a[i])/delta,t1=(max-a[i])/delta;
   lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
  }
  if(hi<=lo)continue;
  const lerp=t=>fence.a.map((v,i)=>v+(fence.b[i]-v)*t);
  const parts=[];
  if(lo>.001)parts.push({a:fence.a,b:lerp(lo)});
  if(hi<.999)parts.push({a:lerp(hi),b:fence.b});
  return {...fence,parts};
 }
 return fence;
}
const SPACE_FENCES=[...perimeter(PARK_RING,'park'),...perimeter(STADIUM_RING,'stadium')].map(trimWingFence);
const SPACE_VERGES=[];
for(const f of SPACE_FENCES.filter(f=>f.zone==='stadium'&&f.solid)){
 const c=[-.1923,5.5515],m=midpoint(f.a,f.b),distance=distanceMetres(m,c),p=m.map((n,k)=>n+(n-c[k])*3/(distance||1));
 const a=f.a.map((n,k)=>n+p[k]-m[k]),b=f.b.map((n,k)=>n+p[k]-m[k]);
 if([a,midpoint(a,b),b].every(p=>spaceRoadClear(p,1.5)&&spaceBuildingClear(p,1.5)))SPACE_VERGES.push({a,b,width:2.8});
}
const SPACE_PATH_PIECES=[];
for(const path of SPACE_PATHS)for(let i=1;i<path.length;i++){
 const a=path[i-1],b=path[i],n=Math.ceil(distanceMetres(a,b)/2);
 for(let j=0;j<n;j++){const A=a.map((p,k)=>p+(b[k]-p)*j/n),B=a.map((p,k)=>p+(b[k]-p)*(j+1)/n);
  if([A,midpoint(A,B),B].every(p=>areaInside(p,[PARK_RING])&&spaceRoadClear(p,1.2)&&spaceBuildingClear(p,1.2)&&!spaceObstacle(p,1.2)))SPACE_PATH_PIECES.push({a:A,b:B,width:2});
 }
}
const SPACE_CROSSINGS=[];
for(const path of CIVIC_ROADS.filter(r=>[498865981,570170633,607890897].includes(r.id)))for(let i=1;i<path.coordinates.length;i++){
 const a=path.coordinates[i-1],b=path.coordinates[i],v=b.map((n,k)=>n-a[k]);
 for(const road of CIVIC_ROADS.filter(r=>!['path','pedestrian','steps','cycleway'].includes(r.class)))for(let j=1;j<road.coordinates.length;j++){
  const c=road.coordinates[j-1],d=road.coordinates[j],w=d.map((n,k)=>n-c[k]),cross=(u,v)=>u[0]*v[1]-u[1]*v[0],den=cross(v,w);if(Math.abs(den)<1e-15)continue;
  const delta=c.map((n,k)=>n-a[k]),t=cross(delta,w)/den,u=cross(delta,v)/den;if(t<0||t>1||u<0||u>1)continue;
  const position=a.map((n,k)=>n+v[k]*t);if(distanceMetres(position,[-.1919,5.5498])>180||!spaceBuildingClear(position,2)||SPACE_CROSSINGS.some(p=>distanceMetres(p.position,position)<12))continue;
  // Restrict paint to the two connecting 28 February Road approaches; do not
  // turn every noded service-road/path junction into another zebra crossing.
  if([169135204,447597823].includes(road.id))SPACE_CROSSINGS.push({position,width:roadWidth(road.class),heading:bearingTo(c,d),pathId:path.id,roadId:road.id,paintEstimated:true});
 }
}

const seedFile='docs/realism/stadium-lower-walk-source.json';
const seed=JSON.parse(await fs.readFile(new URL(seedFile,root),'utf8'));
for(const frame of [...seed.frames,seed.aerial]){
 const bytes=await fs.readFile(new URL(frame.file,root));
 if(createHash('sha256').update(bytes).digest('hex')!==frame.sha256)throw Error('Stadium reference frame changed');
}
const apron=MAY_NINE_MEMORIAL.viewingApron;
const lower=seed.lower;
const parts=polygonClipping.difference([lower.outline],STADIUM_TREE_ISLAND.rings,[spaceRect(apron.position,apron.width,apron.depth,apron.rotation)]);
if(parts.length!==1||parts[0].length>3)throw Error('Unexpected number of stadium pavement parts');
const rings=parts[0];
for(const ring of rings)for(let i=1;i<ring.length;i++){
 const a=ring[i-1],b=ring[i],count=Math.max(1,Math.ceil(distanceMetres(a,b)/.1));
 for(let j=0;j<=count;j++){
  const p=a.map((v,k)=>v+(b[k]-v)*j/count);
  if(!spaceRoadClear(p,1.5)||!spaceBuildingClear(p,.4))throw Error('Stadium pavement conflicts with a road or building');
 }
}
const {position,height,radius,armEast,armNorth}=seed.lamp;
const lampRing=spaceRect(position,radius*2,radius*2);
if(!lampRing.every(p=>areaInside(p,rings)))throw Error('Lamp must be supported by the new pavement');
const curb=lower.outline.slice(lower.curbStart,lower.curbEnd+1);
const STADIUM_LOWER_WALK={id:'stadium-lower-paved-walk',position:apron.position,rings,elevation:lower.elevation,curb,
 lamp:{position,height,radius,armEast,armNorth,rings:[lampRing]}};
const STADIUM_GATE_WINGS=wingSource.wings.map(wing=>{
 const {id,body:[x0,x1,z0,z1],roof,roofDepth,thickness}=wing;
 const bodyRings=[wingRing(x0,x1,z0,z1)];
 const roofRings=[wingRing(roof[0][0],roof.at(-1)[0],...roofDepth)];
 for(const footprint of [bodyRings,roofRings]){
  for(const obstacle of [STADIUM_TREE_ISLAND.rings,STADIUM_LOWER_WALK.rings]){
   if(polygonClipping.intersection(footprint,obstacle).length)throw Error(id+' conflicts with an island walking surface');
  }
  for(const ring of footprint)for(let i=1;i<ring.length;i++){
   const a=ring[i-1],b=ring[i],n=Math.ceil(distanceMetres(a,b)/.1);
   for(let j=0;j<=n;j++){
    const p=a.map((v,k)=>v+(b[k]-v)*j/n);
    if(!spaceRoadClear(p,1.5)||!spaceBuildingClear(p,.45))throw Error(id+' conflicts with a road or native plate');
   }
  }
 }
 return {...wing,bodyRings,roofRings};
});
const sources=['public/game/independence-public-space-data.js','public/game/independence-neighbourhood-map.js','scripts/realism/build-independence-public-spaces.mjs',seedFile,wingSourceFile],hashes={};
for(const path of sources)hashes[path]=createHash('sha256').update(await fs.readFile(new URL(path,root))).digest('hex');
let out='// Generated by scripts/realism/build-independence-public-spaces.mjs. Layout/paint estimated; native parcels retained.\n';
for(const [name,data] of Object.entries({SPACE_FENCES,SPACE_VERGES,SPACE_PATH_PIECES,SPACE_CROSSINGS,STADIUM_LOWER_WALK,STADIUM_GATE_WINGS,SPACE_LAYOUT_SOURCES:hashes}))out+='export const '+name+'='+JSON.stringify(data)+';\n';
await fs.writeFile(new URL('public/game/independence-public-space-map.js',root),out);
console.log('Baked',SPACE_FENCES.length,'fence sections,',SPACE_PATH_PIECES.length,'path sections,',SPACE_CROSSINGS.length,'crossings');
