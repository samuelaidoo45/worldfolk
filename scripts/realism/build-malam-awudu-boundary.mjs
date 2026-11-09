import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import polygonClipping from 'polygon-clipping';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {distanceMetres,offsetMetres,projectOnSegment} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {MALAM_AWUDU_SURFACES} from '../../public/game/malam-awudu-data.js';

const root=new URL('../../',import.meta.url);
const read=file=>readFile(new URL(file,root));
const save=(file,value)=>writeFile(new URL(file,root),value);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sourcePath='docs/realism/malam-awudu-boundary-source.json',sourceBytes=await read(sourcePath);
const source=JSON.parse(sourceBytes);
const inputs={[sourcePath]:hash(sourceBytes)};
for(const frame of source.captures){
  const digest=hash(await read(frame.file));
  assert.equal(digest,frame.sha256,frame.id);
  inputs[frame.file]=digest;
}
const aerialBytes=await read(source.aerialContext),aerial=JSON.parse(aerialBytes);
inputs[source.aerialContext]=hash(aerialBytes);
const plan=aerial.frames.find(f=>f.id==='malam-awudu-plan-undated');
assert.equal(hash(await read(plan.file)),plan.sha256);
inputs[plan.file]=plan.sha256;

const cameras=source.captures.filter(frame=>frame.position);
const controls=Object.fromEntries(Object.entries(source.sightlines).map(([id,pixels])=>[id,fitPanoramaControl(cameras,pixels,{maximumResidualMetres:1.25})]));
const origin=controls.southHinge.position,longitudeScale=111320*Math.cos(origin[1]*Math.PI/180);
const local=([lng,lat])=>[(lng-origin[0])*longitudeScale,(lat-origin[1])*111320];
const width=distanceMetres(origin,controls.northHinge.position),axis=local(controls.northHinge.position).map(v=>v/width);
const normal=[axis[1],-axis[0]]; // Road is on the east side of the wall.
const point=(along,out=0)=>offsetMetres(origin,axis[0]*along+normal[0]*out,axis[1]*along+normal[1]*out);
const corner=local(controls.corner.position),start=corner[0]*axis[0]+corner[1]*axis[1];
assert.ok(Math.abs(corner[0]*normal[0]+corner[1]*normal[1])<.2,'Corner off the hinge baseline');
assert.ok(width>5&&width<7&&start>-3&&start<-2);
const camera=cameras[0],cameraOrigin=local(camera.position),focal=camera.viewport[1]/2/Math.tan(camera.verticalFovDegreesEstimated*Math.PI/360);
const cross=([x,y],[u,v])=>x*v-y*u;
const projection=pixel=>{
 const angle=camera.headingDegrees*Math.PI/180+Math.atan((pixel-camera.viewport[0]/2)/focal),direction=[Math.sin(angle),Math.cos(angle)];
 assert.ok(Math.abs(cross(axis,direction))>.07,'Far control too close to the vanishing point');
 return cross(cameraOrigin,direction)/cross(axis,direction);
};
const {pedestrianSlotSouth,pedestrianSlotNorth,visibleEnd}=source.singleViewContinuation;
const walkStart=projection(pedestrianSlotSouth),walkEnd=projection(pedestrianSlotNorth),end=projection(visibleEnd);
assert.ok(walkStart>width+3&&walkEnd-walkStart>1&&walkEnd-walkStart<2.5&&end-walkEnd>2&&end<20);

const rect=(a,b,r)=>[point(a,-r),point(b,-r),point(b,r),point(a,r),point(a,-r)];
const segments=[];
const add=(part,kind,a,b,thickness,height)=>{
  assert.ok(b>a&&height>0,part);
  const id='malam-awudu-boundary-'+part;
  segments.push({id,kind,a:point(a),b:point(b),rings:[rect(a,b,thickness/2)],thickness,height});
};
const postWidth=.36;
add('south-end','post',start,start+postWidth,.36,1.94);
add('south-rail','rail',start+postWidth,-postWidth,.22,1.62);
add('south-hinge','post',-postWidth,0,.36,2.02);
add('double-gate','double',0,width,.10,1.82);
add('north-hinge','post',width,width+postWidth,.36,2.02);
add('middle-rail','rail',width+postWidth,walkStart-postWidth,.22,1.62);
add('narrow-south','post',walkStart-postWidth,walkStart,.36,1.92);
add('narrow-gate','single',walkStart,walkEnd,.10,1.77);
add('narrow-north','post',walkEnd,walkEnd+postWidth,.36,1.92);
add('north-rail','rail',walkEnd+postWidth,end-postWidth,.22,1.62);
add('north-end','post',end-postWidth,end,.36,1.89);
const returnEnd=-1.08,half=.11;
segments.push({id:'malam-awudu-boundary-return',kind:'rail',a:point(start+postWidth/2,-postWidth/2),b:point(start+postWidth/2,returnEnd),
  rings:[[point(start+postWidth/2-half,-postWidth/2),point(start+postWidth/2+half,-postWidth/2),point(start+postWidth/2+half,returnEnd),point(start+postWidth/2-half,returnEnd),point(start+postWidth/2-half,-postWidth/2)]],
  thickness:half*2,height:1.62});
const foot={id:'malam-awudu-boundary-footing',position:point(width/2,.66),elevation:.05,
 rings:[[point(start,.18),point(end,.18),point(end,1.14),point(start,1.14),point(start,.18)]]};
const colliders=segments.map(({id,rings,height})=>({id,rings,height,minHeight:0,noDoor:true}));
colliders.push({id:foot.id,rings:foot.rings,height:foot.elevation,minHeight:0,noDoor:true,pedestrianSurface:true});
for(const existing of MALAM_AWUDU_SURFACES)for(const added of colliders)assert.deepEqual(polygonClipping.intersection(existing.rings,added.rings),[],added.id);

const bounds=[-.19439,5.55106,-.19388,5.55151];
const within=points=>[0,1].every(k=>Math.max(...points.map(p=>p[k]))>=bounds[k]&&Math.min(...points.map(p=>p[k]))<=bounds[k+2]);
const dir='public/maps/accra-v1/';
const shards=(await readdir(new URL(dir,root))).filter(f=>/^source-(road|building)-\d+\.geojson\.gz$/.test(f)).sort();
assert.equal(shards.length,16);
const clearance=new Map();
let buildingCandidates=0;
for(const name of shards){
 const file=dir+name,bytes=await read(file);
 inputs[file]=hash(bytes);
 for(const {id,geometry,properties} of JSON.parse(gunzipSync(bytes)).features){
  const {type,coordinates}=geometry;
  if(name.startsWith('source-building')){
   for(const rings of type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[]){
    if(!within(rings[0]))continue;
    buildingCandidates++;
    for(const c of colliders)assert.deepEqual(polygonClipping.intersection(c.rings,rings),[],c.id+' overlaps '+id);
   }
  }else if(!['path','pedestrian','steps','cycleway'].includes(properties.class)){
   for(const line of type==='LineString'?[coordinates]:type==='MultiLineString'?coordinates:[]){
    for(let i=1;i<line.length;i++){
     const a=line[i-1],b=line[i];
     if(!within([a,b]))continue;
     for(const {rings} of colliders)for(const ring of rings)for(let j=1;j<ring.length;j++){
      const p=ring[j-1],q=ring[j],steps=Math.max(1,Math.ceil(distanceMetres(p,q)/.08));
      for(let k=0;k<=steps;k++){
       const sample=p.map((v,n)=>v+(q[n]-v)*k/steps),d=projectOnSegment(sample,a,b).distance-roadWidth(properties.class)/2;
       clearance.set(id,Math.min(clearance.get(id)??Infinity,d));
      }
     }
    }
   }
  }
 }
}
assert.ok(buildingCandidates>0&&clearance.has(source.roadNativeId));
assert.ok([...clearance.values()].every(d=>d>1.5),'Boundary or footing overlaps nominal road envelope');
const proof={sourcePath,inputs,controls,selectedExtentMetres:end-start,doubleGateMetres:width,selectedFootingMetres:.96,colliderCount:colliders.length,
  buildingCandidates,clearanceMetres:Object.fromEntries([...clearance].map(([id,d])=>[id,+d.toFixed(3)])),
  currentAppearanceAccepted:false,privateAccess:false,acceptedBuildingCount:0};
await save('public/game/malam-awudu-boundary-data.js','// Built from the scoped source and clearance review.\nexport const MALAM_AWUDU_BOUNDARY='+JSON.stringify({segments,foot,colliders})+';\n');
await save('docs/realism/malam-awudu-boundary-review.json',JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify({segments:segments.length,width,extent:end-start,clearance:proof.clearanceMetres}));
