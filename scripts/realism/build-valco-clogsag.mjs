import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {prepareNativeGableRoof,prepareNativeMonoRoof} from './native-hip-roof.mjs';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
import {CIVIC_ROADSIDE_SURFACES} from '../../public/game/civic-roadside-map.js';
import {STARLETS_JUNCTION} from '../../public/game/starlets-junction-data.js';
import {distanceMetres,offsetMetres,projectOnSegment} from '../../public/game/motion.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';

const root=new URL('../../',import.meta.url),sourceFile='docs/realism/valco-clogsag-source.json',inputs={};
async function pinned(file,expected){
 const bytes=await readFile(new URL(file,root)),hash=createHash('sha256').update(bytes).digest('hex');
 if(expected)assert.equal(hash,expected,file);
 inputs[file]=hash;
 return bytes;
}
const source=JSON.parse(await pinned(sourceFile));
const {origin,plan,bounds,forecourt}=source;
for(const c of [...source.captures,forecourt.counterpart])await pinned(c.file,c.sha256);
for(const f of ['docs/realism/map-source-candidate.json','public/game/independence-neighbourhood-map.js','public/game/civic-roadside-map.js','public/game/starlets-junction-data.js'])await pinned(f);
const toGeo=([x,y])=>offsetMetres(origin,x,y),scale=111320*Math.cos(origin[1]*Math.PI/180);
const toLocal=([x,y])=>[(x-origin[0])*scale,(y-origin[1])*111320];
const close=points=>[...points,points[0]];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const axisFit=axis=>{
 const rows=plan.anchors.map(({pixel,position})=>[pixel[axis],toLocal(position)[axis]]);
 const [x,y]=rows.reduce(([a,b],[u,v])=>[a+u/rows.length,b+v/rows.length],[0,0]);
 const step=rows.reduce((n,[u,v])=>n+(u-x)*(v-y),0)/rows.reduce((n,[u])=>n+(u-x)**2,0);
 const origin=y-step*x;
 return {origin,step,maxResidualMetres:Math.max(...rows.map(([u,v])=>Math.abs(origin+step*u-v)))};
};
const alignment=[axisFit(0),axisFit(1)];
assert.ok(alignment[0].step>.1&&alignment[1].step<-.1&&Math.abs(alignment[0].step+alignment[1].step)<.002);
assert.ok(alignment.every(a=>a.maxResidualMetres<.12));
const pointFromPlan=([x,y])=>toGeo([x+plan.crop.x,y+plan.crop.y].map((v,i)=>alignment[i].origin+v*alignment[i].step));
function inside(p,rings,r=.05){
 const [x,y]=toLocal(p),small=[close([[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]].map(toGeo))];
 return pc.difference(small,rings).length===0;
}
const native=source.plates.map(s=>{
 assert.equal(s.osmWay*2,s.id);
 const b=CIVIC_BUILDINGS.find(x=>x.id===s.id);
 assert.ok(b&&b.heightBoundedCollision&&b.currentAppearanceVerified===false);
 return b;
});
const roofPins=plan.roofPins.map(p=>{
 const position=pointFromPlan(p.pixel),b=native.find(b=>b.id===p.sourceId);
 assert.ok(inside(position,b.rings),`Plan pin for ${p.sourceId} outside native plate: ${JSON.stringify(toLocal(position))}`);
 return {...p,position};
});
const captures=new Map(source.captures.map(c=>[c.id,c]));
const picks=source.controls.headquartersWest;
const corner=fitPanoramaControl(picks.map(([id])=>captures.get(id)),picks.map(([,x])=>x));
const [hq,wing,rear]=native,cornerOffset=distanceMetres(hq.rings[0][0],corner.position);
assert.ok(cornerOffset<1.65,'The observed northwest corner must bind to the headquarters plate');
const roofHeightSamples=source.controls.headquartersRoofY.map(([id,y])=>{
 const c=captures.get(id),angle=c.headingDegrees*Math.PI/180,depth=toLocal(corner.position).reduce((sum,v,i)=>sum+(v-toLocal(c.position)[i])*[Math.sin(angle),Math.cos(angle)][i],0);
 const center=c.viewport[1]/2,focal=center/Math.tan(c.verticalFovDegreesEstimated*Math.PI/360);
 return {id,eavesAboveEstimatedGround:2.55+(center-y)/focal*depth};
});
assert.ok(roofHeightSamples.every(h=>Math.abs(h.eavesAboveEstimatedGround-hq.wallHeight)<1.5));
const [a,b,c,d]=hq.rings[0];
const uv=(u,v)=>mix(mix(a,b,u),mix(d,c,u),v);
const band=(from,to,minDepth=0,maxDepth=1)=>[close([uv(from,minDepth),uv(to,minDepth),uv(to,maxDepth),uv(from,maxDepth)])];
const head={id:hq.id,face:source.plates[0].face,side:3,roof:[
 {rings:band(0,.23),colour:'#9a9990'},
 {rings:band(.23,.53),colour:'#875c58'},
 {rings:band(.53,1),colour:'#b2a893'},
],cover:{rings:band(.035,.39,.13,.79),base:14.9,height:.13},sign:'CLOGSAG NATIONAL HEADQUARTERS'};
assert.deepEqual(pc.difference(head.cover.rings,hq.rings),[]);
const gable=prepareNativeGableRoof(wing),mono=prepareNativeMonoRoof(rear);
const asRoof=(b,spec,face)=>({id:b.id,face,triangles:spec.surfaceTriangles,caps:spec.capTriangles});

const inBounds=points=>[0,1].every(i=>Math.max(...points.map(p=>p[i]))>=bounds[i]&&Math.min(...points.map(p=>p[i]))<=bounds[i+2]);
const mapDir='public/maps/accra-v1/',roadParts=[],roadSegments=[],buildings=[],roads=new Set(),found=new Set();
for(const file of (await readdir(new URL(mapDir,root))).filter(f=>/^source-(road|building)-\d+\.geojson\.gz$/.test(f)).sort()){
 for(const {id,geometry:{type,coordinates},properties} of JSON.parse(gunzipSync(await pinned(mapDir+file))).features){
  if(file.startsWith('source-building')){
   if(native.some(b=>b.id===id)){assert.deepEqual(native.find(b=>b.id===id).rings,coordinates);found.add(id);}
   for(const rings of type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[])if(inBounds(rings[0]))buildings.push(rings);
   continue;
  }
  if(['path','pedestrian','steps','cycleway'].includes(properties.class)||['bridge','tunnel'].includes(properties.structure))continue;
  for(const line of type==='LineString'?[coordinates]:type==='MultiLineString'?coordinates:[]){
   for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i];
    if(!inBounds([a,b]))continue;
    const width=profiledRoadWidth(id,roadWidth(properties.class));
    roadParts.push([roadStrip(a,b,width+.64)]);
    roadSegments.push({id,a,b,width});
    roads.add(id);
   }
  }
 }
}
assert.equal(found.size,3);
assert.ok([123266665,352410323,630245165].every(id=>roads.has(id)));
const roadClear=pc.union(...roadParts),existing=CIVIC_ROADSIDE_SURFACES.filter(s=>inBounds(s.rings[0])).map(s=>s.rings);
const apron=STARLETS_JUNCTION.walks.find(w=>w.id==='starlets-junction-south-apron');
const clip=pc.difference([close(source.walkTrace.map(toGeo))],roadClear,...buildings,...existing,...STARLETS_JUNCTION.walks.map(w=>w.rings));
assert.equal(clip.length,2,'Keep the mapped service road clear between the two sidewalk sections');
const walks=clip.map((rings,i)=>{
 assert.deepEqual(pc.intersection(rings,roadClear),[]);
 assert.deepEqual(pc.intersection(rings,apron.rings),[]);
 return {id:'valco-clogsag-roadside-'+(i?'junction':'south'),rings,position:rings[0][0],elevation:.095};
});
const route=[STARLETS_JUNCTION.route[5],...source.route.map(toGeo)];
const watch={id:'valco-clogsag-public-view',kind:'watch',label:'View the CLOGSAG headquarters frontage',
 position:route[5],elevation:walks[0].elevation,target:uv(.26,0),
 text:'View the pale office bays and rooftop canopy from the Valco Drive roadside. The frontage follows the August 2024 view. Stop watching whenever you choose.'};
assert.ok(inside(watch.position,walks[1].rings,.20));
assert.ok(inside(route.at(-1),walks[0].rings,.20));
const walkArea=walks.reduce((total,{rings})=>total+Math.abs(rings[0].slice(1).reduce((sum,p,i)=>{
 const [x,y]=toLocal(p),[a,b]=toLocal(rings[0][i]);return sum+(a*y-x*b)/2;
},0)),0);
const outline=trace=>[close(trace.map(toGeo))];
const polygonArea=rings=>rings.reduce((area,ring)=>area+ring.slice(1).reduce((sum,p,i)=>{
 const [x,y]=toLocal(p),[a,b]=toLocal(ring[i]);
 return sum+(a*y-x*b)/2;
},0),0);
const surfaceExclusions=[roadClear,...buildings,...existing,...STARLETS_JUNCTION.walks.map(w=>w.rings),...walks.map(w=>w.rings)];
const bed=pc.difference(outline(forecourt.soilTrace),...surfaceExclusions);
const paving=pc.difference(outline(forecourt.apronTrace),...surfaceExclusions,...bed);
const surfaces=[...bed.map(rings=>({rings,colour:'#948871',kind:'worn-earth'})),
 ...paving.map(rings=>({rings,colour:'#afaaa0',kind:'forecourt-paving'}))]
 .filter(s=>Math.abs(polygonArea(s.rings))>.5);
assert.ok(surfaces.some(s=>s.kind==='worn-earth')&&surfaces.some(s=>s.kind==='forecourt-paving'));
for(const s of surfaces)assert.deepEqual(pc.intersection(s.rings,roadClear),[]);

const eyes=[captures.get('head-on'),forecourt.counterpart];
const controls=Object.fromEntries(forecourt.controls.map(c=>{
 const fit=fitPanoramaControl(eyes,c.pixels.map(([x])=>x));
 const elevationEstimates=eyes.map((eye,i)=>{
  const a=eye.headingDegrees*Math.PI/180;
  const [x,y]=toLocal(fit.position),[eyeX,eyeY]=toLocal(eye.position);
  const forward=(x-eyeX)*Math.sin(a)+(y-eyeY)*Math.cos(a);
  const focal=eye.viewport[1]/2/Math.tan(eye.verticalFovDegreesEstimated*Math.PI/360);
  return 2.55-(c.pixels[i][1]-eye.viewport[1]/2)*forward/focal;
 });
 const nearest=roadSegments.map(r=>({id:r.id,margin:projectOnSegment(fit.position,r.a,r.b).distance-r.width/2}))
   .sort((a,b)=>a.margin-b.margin)[0];
 return [c.id,{...fit,elevationEstimates,nearestNominalRoad:nearest}];
}));
const {kiosk:observedKiosk,grate,pole}=controls;
assert.ok(Math.abs(observedKiosk.elevationEstimates[0]-observedKiosk.elevationEstimates[1])<.2);
assert.ok(observedKiosk.nearestNominalRoad.margin>7);
assert.ok([grate,pole].every(control=>control.nearestNominalRoad.id===352410323&&control.nearestNominalRoad.margin<-.5),
 'Review the grate and pole when the carriageway footprint changes');
const yaw=Math.atan2(b[1]-a[1],(b[0]-a[0])*Math.cos(origin[1]*Math.PI/180));
const rectangle=(position,width,depth,angle)=>{
 const [x,y]=toLocal(position),co=Math.cos(angle),si=Math.sin(angle);
 return outline([[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]]
  .map(([u,v])=>[x+u*co-v*si,y+u*si+v*co]));
};
const kiosk={id:'valco-forecourt-kiosk',position:observedKiosk.position,yaw,width:3.2,depth:2.20,height:2.76};
kiosk.rings=rectangle(kiosk.position,kiosk.width,kiosk.depth,yaw);
const [wallA,wallB]=forecourt.wallEndpoints.map(toGeo);
const wallAngle=Math.atan2((wallB[1]-wallA[1])*111320,(wallB[0]-wallA[0])*scale);
const wall={id:'valco-forecourt-screen',position:mix(wallA,wallB,.5),height:.69};
wall.rings=rectangle(wall.position,distanceMetres(wallA,wallB),.24,wallAngle);
const shrub={id:'valco-forecourt-shrub',position:toGeo(forecourt.shrub),radius:.53,height:.72};
shrub.rings=rectangle(shrub.position,.60,.60,0);
for(const solid of [kiosk,wall,shrub]){
 assert.deepEqual(pc.intersection(solid.rings,roadClear),[],solid.id+' road');
 for(const other of [...buildings,...walks.map(w=>w.rings)])assert.deepEqual(pc.intersection(solid.rings,other),[],solid.id+' overlap');
}
assert.deepEqual(pc.intersection(kiosk.rings,wall.rings),[]);
assert.deepEqual(pc.intersection(shrub.rings,wall.rings),[]);
assert.ok(bed.some(rings=>inside(shrub.position,rings,.35)));
const forecourtData={surfaces,kiosk,wall,shrub};
const forecourtAudit={controls,surfaces:surfaces.map(s=>({kind:s.kind,areaMetres2:Math.abs(polygonArea(s.rings))})),
 built:['forecourt-paving','worn-earth','valco-forecourt-kiosk','valco-forecourt-screen','valco-forecourt-shrub'],
 held:['grate and striped pole intersect nominal road','auditorium entrance and plate identity','ATM operation and compound access']};
const data={forecourt:forecourtData,head,wing:asRoof(wing,gable,source.plates[1].face),rear:asRoof(rear,mono,null),walks,route,watch};
const audit={sourceFile,inputs,forecourt:forecourtAudit,alignment,roofPins,corner,cornerOffsetMetres:cornerOffset,roofHeightSamples,walkAreaMetres2:walkArea,
 routeMetres:route.slice(1).reduce((total,p,i)=>total+distanceMetres(p,route[i]),0),releasedNativePolygonsAudited:buildings.length,
 nominalRoadBufferMetres:.32,mappedServiceMouth:630245165,currentAppearanceAccepted:false,auditoriumIdentityConfirmed:false,privateAccessAdded:false};
const save=(file,body)=>writeFile(new URL(file,root),body);
await save('public/game/valco-clogsag-data.js','// Historical Valco facade and public approach estimates on unchanged native contours.\nexport const VALCO_CLOGSAG='+JSON.stringify(data)+';\n');
await save('docs/realism/valco-clogsag-review.json',JSON.stringify(audit,null,2)+'\n');
console.log(JSON.stringify({cornerOffset,roofHeightSamples,walkArea,routeMetres:audit.routeMetres}));
