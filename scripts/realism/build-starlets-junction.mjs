import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
import {CIVIC_ROADSIDE_SURFACES,CIVIC_SOUTH_FRONTAGE} from '../../public/game/civic-roadside-map.js';
import {STARLETS_WEST_PASSAGE} from '../../public/game/starlets-west-passage-data.js';
import {distanceMetres,offsetMetres,projectOnSegment} from '../../public/game/motion.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';

const root=new URL('../../',import.meta.url),sourceFile='docs/realism/starlets-junction-source.json',inputs={};
async function pin(file,expected){
 const bytes=await readFile(new URL(file,root)),sha=createHash('sha256').update(bytes).digest('hex');
 if(expected)assert.equal(sha,expected,file);
 inputs[file]=sha;
 return bytes;
}
const source=JSON.parse(await pin(sourceFile));
const {origin,plan,roadIds,auditBounds}=source;
for(const capture of source.captures)await pin(capture.file,capture.sha256);
for(const file of ['docs/realism/map-source-candidate.json','docs/realism/starlets-junction-native-review.json','public/game/civic-roadside-map.js','public/game/starlets-west-passage-data.js'])await pin(file);
const toGeo=([x,y])=>offsetMetres(origin,x,y);
const toLocal=([x,y])=>[(x-origin[0])*111320*Math.cos(origin[1]*Math.PI/180),(y-origin[1])*111320];
function fit(axis){
 const rows=plan.anchors.map(({pixel,position})=>[pixel[axis],toLocal(position)[axis]]);
 const means=rows.reduce(([a,b],[x,y])=>[a+x/rows.length,b+y/rows.length],[0,0]);
 const slope=rows.reduce((sum,[x,y])=>sum+(x-means[0])*(y-means[1]),0)/
  rows.reduce((sum,[x])=>sum+(x-means[0])**2,0);
 const intercept=means[1]-slope*means[0];
 return {metresPerPixel:slope,intercept,maxError:Math.max(...rows.map(([x,y])=>Math.abs(y-intercept-slope*x)))};
}
const alignment=[fit(0),fit(1)];
assert.ok(alignment[0].metresPerPixel>.1&&alignment[1].metresPerPixel<-.1);
assert.ok(Math.abs(alignment[0].metresPerPixel+alignment[1].metresPerPixel)<.002);
assert.ok(alignment.every(a=>a.maxError<.12));
const at=([x,y])=>[x+plan.crop.x,y+plan.crop.y].map((v,i)=>alignment[i].intercept+alignment[i].metresPerPixel*v);
const closed=points=>[...points,points[0]];
const planPolygon=p=>[closed(p.map(x=>toGeo(at(x))))];
const inBounds=points=>[0,1].every(i=>Math.max(...points.map(p=>p[i]))>=auditBounds[i]&&Math.min(...points.map(p=>p[i]))<=auditBounds[i+2]);
const roadBuffer=[],roads=new Map(),buildings=[],mapDir='public/maps/accra-v1/';
for(const file of (await readdir(new URL(mapDir,root))).filter(f=>/^source-(road|building)-\d+\.geojson\.gz$/.test(f)).sort()){
 for(const {id,geometry:{type,coordinates},properties} of JSON.parse(gunzipSync(await pin(mapDir+file))).features){
  if(file.startsWith('source-building')){
   for(const rings of type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[])if(inBounds(rings[0]))buildings.push(rings);
   continue;
  }
  if(['path','pedestrian','steps','cycleway'].includes(properties.class)||['bridge','tunnel'].includes(properties.structure))continue;
  const width=profiledRoadWidth(id,roadWidth(properties.class));
  for(const line of type==='LineString'?[coordinates]:type==='MultiLineString'?coordinates:[]){
   for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i];
    if(!inBounds([a,b]))continue;
    roadBuffer.push([roadStrip(a,b,width+.56)]);
    if(!roads.has(id))roads.set(id,[]);
    roads.get(id).push([roadStrip(a,b,width)]);
   }
  }
 }
}
for(const id of roadIds)assert.ok(roads.has(id),`Native road missing ${id}`);
const roadClear=pc.union(...roadBuffer),existingPaving=CIVIC_ROADSIDE_SURFACES.filter(s=>inBounds(s.rings[0])).map(s=>s.rings);
const area=rings=>rings.reduce((sum,r,i)=>sum+(i?-1:1)*Math.abs(r.slice(1).reduce((a,p,j)=>{
 const [x,y]=toLocal(p),[u,v]=toLocal(r[j]);return a+(u*y-x*v)/2;
},0)),0);
function floors(id,trace,elevation,material,expected=1){
 const clipped=pc.difference(planPolygon(trace),roadClear,...buildings,...existingPaving,STARLETS_WEST_PASSAGE.walk.rings);
 const pieces=clipped.filter(r=>area(r)>2).sort((a,b)=>area(b)-area(a));
 assert.equal(pieces.length,expected,'Unexpected retained surfaces for '+id);
 return pieces.map((rings,i)=>{
  assert.deepEqual(pc.intersection(rings,roadClear),[]);
  return {id:'starlets-junction-'+id+(i?'-return':''),rings,elevation,material,position:rings[0][0]};
 });
}
const walks=[
 ...floors('south-apron',plan.southApron,.095,'paving',2),
 ...floors('refuge',plan.refuge,.095,'paving'),
 ...floors('east-bed',plan.eastMedian,.14,'soil'),
 ...floors('west-bed',plan.westMedian,.14,'soil'),
];
for(const [i,w] of walks.entries())for(const q of walks.slice(i+1))
 assert.deepEqual(pc.intersection(w.rings,q.rings),[],`${w.id} and ${q.id} must be distinct surfaces`);
const crossArms=plan.stripes.map(({id,way,ends,length,count})=>{
 const [a,b]=ends.map(at),delta=b.map((v,i)=>v-a[i]),span=Math.hypot(...delta);
 const across=delta.map(v=>v/span),along=[across[1],-across[0]],pitch=span/count;
 const rings=[],road=pc.union(...roads.get(way));
 let stripeCount=0;
 for(let i=0;i<count;i++){
  const d=(i+.5)*pitch;
  const p=(acrossDelta,alongDelta)=>toGeo(a.map((v,j)=>v+across[j]*(d+acrossDelta)+along[j]*alongDelta));
  const stripe=[closed([p(-pitch*.30,-length/2),p(pitch*.30,-length/2),p(pitch*.30,length/2),p(-pitch*.30,length/2)])];
  const pieces=pc.intersection(stripe,road).filter(r=>area(r)>.18);
  if(pieces.length)stripeCount++;
  rings.push(...pieces);
 }
 assert.ok(stripeCount>=6,`${id} has ${rings.length} clipped stripes`);
 return {id,way,stripeCount,rings};
});
const beds=walks.filter(s=>s.material==='soil');
const inside=(point,rings)=>{
 const [x,y]=toLocal(point),e=.035;
 const square=[closed([[x-e,y-e],[x+e,y-e],[x+e,y+e],[x-e,y+e]].map(toGeo))];
 return pc.difference(square,rings).length===0;
};
const plants=[];
for(const [i,p] of plan.plants.entries()){
 const pos=toGeo(at(p)),bed=beds.find(b=>inside(pos,b.rings));
 if(!bed)continue;
 const large=i===3;
 const margin=Math.min(...bed.rings.flatMap(r=>r.slice(1).map((b,j)=>projectOnSegment(pos,r[j],b).distance)));
 const radius=Math.min(large?.44:.23,margin-.04);
 if(radius<.13)continue;
 plants.push({position:pos,height:large?.43:.23,radius,elevation:bed.elevation});
}
assert.ok(plants.length>=6,'A substantial part of the observed planting must fit the released geometry');
const {frameIds,westBuildingCorner,westFencePost}=source.southOfficeControls;
const cameras=frameIds.map((id,i)=>{
 const frame=source.captures.find(c=>c.id===id),[,lat,lng,fov,heading]=frame.url.match(/@([\d.]+),(-[\d.]+),\d+a,(\d+)y,(\d+)h/);
 return {id,position:[Number(lng),Number(lat)],headingDegrees:Number(heading),verticalFovDegreesEstimated:Number(fov),
  viewport:i===1?[1712,813]:[1728,958],pitchDegrees:0};
});
const cornerFit=fitPanoramaControl(cameras,westBuildingCorner);
const front=CIVIC_SOUTH_FRONTAGE,plate=CIVIC_BUILDINGS.find(b=>b.id===front.sourceId);
const cornerOffset=distanceMetres(plate.rings[0][0],cornerFit.position);
assert.ok(cornerOffset<2.3);
const westPostFit=fitPanoramaControl(cameras,westFencePost,{maximumResidualMetres:.25});
const southFence={a:westPostFit.position,b:front.b};
southFence.posts=front.postFractions.map(t=>southFence.a.map((n,i)=>n+(southFence.b[i]-n)*t));
const fence=[roadStrip(southFence.a,southFence.b,front.postWidth)];
assert.deepEqual(pc.intersection(fence,roadClear),[]);
assert.deepEqual(pc.intersection(fence,plate.rings),[]);
const route=[CIVIC_SOUTH_FRONTAGE.photo,...[[17,-3.65],[11,-3.82],[7,-4.35],[2.2,-4.85],[-.65,-5.19],[-.65,-.5],[.12,5.73],[.58,6.61],[1.35,11.6],[1.66,17.8],[1.8,19.5],[-.43,20.65]].map(toGeo)];
const runtime={walks,crossArms,plants,route,southFence};
const report={sourceFile,inputs,alignment,roadIds,activeNativeBuildingPolygons:buildings.length,
  areasMetres2:Object.fromEntries(walks.map(w=>[w.id,area(w.rings)])),
  roadShoulderBufferMetres:.28,markingCounts:crossArms.map(a=>a.stripeCount),paintPieces:crossArms.map(a=>a.rings.length),plantedGroups:plants.length,
  southOffice:{nativePlate:front.sourceId,cornerFit,cornerOffset,westPostFit,eastEndpointReused:true},
  northLandingHeldMetres2:area(planPolygon(plan.northLanding)),
  currentAppearanceAccepted:false,nativeWaysModified:0,accessAdded:false};
const save=(f,v)=>writeFile(new URL(f,root),v);
await save('public/game/starlets-junction-data.js','// Prepared road markings and shared ground, traced from dated views and clipped offline.\nexport const STARLETS_JUNCTION='+JSON.stringify(runtime)+';\n');
await save('docs/realism/starlets-junction-review.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({areas:report.areasMetres2,markings:report.markingCounts,plants:plants.length,route:route.slice(1).reduce((s,p,i)=>s+distanceMetres(p,route[i]),0)}));
