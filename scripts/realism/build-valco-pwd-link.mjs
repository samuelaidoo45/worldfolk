import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {auditGroundControl,captureDimensions} from '../city/panorama-ground.mjs';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {distanceMetres,offsetMetres,projectOnSegment} from '../../public/game/motion.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {CIVIC_ROADSIDE_SURFACES,CIVIC_VALCO_COMPOUND} from '../../public/game/civic-roadside-map.js';
import {VALCO_CLOGSAG} from '../../public/game/valco-clogsag-data.js';
import {VALCO_MAIN_FORECOURT} from '../../public/game/valco-main-forecourt-data.js';

const root=new URL('../../',import.meta.url),sourceFile='docs/realism/valco-pwd-link-source.json',inputs={};
async function pinned(file,expected){
 const bytes=await readFile(new URL(file,root)),hash=createHash('sha256').update(bytes).digest('hex');
 if(expected)assert.equal(hash,expected,file);
 inputs[file]=hash;
 return bytes;
}
const source=JSON.parse(await pinned(sourceFile)),{origin,trace,cameraHeightEstimate}=source;
const apronFile='docs/realism/valco-west-apron-source.json';
const apron=JSON.parse(await pinned(apronFile));
const booth=JSON.parse(await pinned('docs/realism/valco-pwd-booth-source.json'));
const apronFrames=[...apron.captures,...booth.captures.filter(f=>apron.borrowedCaptures.includes(f.id))];
const sectionFile='docs/realism/valco-north-section-source.json';
const section=JSON.parse(await pinned(sectionFile));
const frames=[...source.captures,...apronFrames,...section.captures];
const bounds=[source.bounds[0],source.bounds[1],source.bounds[2],Math.max(source.bounds[3],5.55110)];
for(const frame of frames){
 const {width,height}=captureDimensions(await pinned(frame.file,frame.sha256));
 assert.deepEqual(frame.viewport,[width,height],frame.id);
}
for(const f of ['public/game/valco-main-forecourt-data.js','docs/realism/valco-main-forecourt-review.json','docs/realism/map-source-candidate.json','public/game/civic-roadside-map.js','public/game/valco-clogsag-data.js'])await pinned(f);
const sx=111320*Math.cos(origin[1]*Math.PI/180);
const local=([lng,lat])=>[(lng-origin[0])*sx,(lat-origin[1])*111320];
const geo=([x,y])=>offsetMetres(origin,x,y);
const close=points=>[...points,points[0]];
const outline=points=>[close(points.map(geo))];
const interpolate=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const inBounds=points=>[0,1].every(i=>Math.max(...points.map(p=>p[i]))>=bounds[i]&&Math.min(...points.map(p=>p[i]))<=bounds[i+2]);
const captures=new Map(frames.map(c=>[c.id,c]));
function ground(frameId,[x,y],cameraHeight=cameraHeightEstimate){
 const c=captures.get(frameId),a=c.headingDegrees*Math.PI/180;
 const f=c.viewport[1]/2/Math.tan(c.verticalFovDegreesEstimated*Math.PI/360);
 assert.ok(x>=0&&x<c.viewport[0]&&y>c.viewport[1]/2&&y<c.viewport[1],frameId);
 const forward=cameraHeight*f/(y-c.viewport[1]/2),right=(x-c.viewport[0]/2)*forward/f;
 const [ex,ey]=local(c.position);
 return geo([ex+forward*Math.sin(a)+right*Math.cos(a),ey+forward*Math.cos(a)-right*Math.sin(a)]);
}
function area(rings){
 return Math.abs(rings.reduce((total,ring)=>total+ring.slice(1).reduce((sum,p,i)=>{
  const [x,y]=local(p),[a,b]=local(ring[i]);
  return sum+(a*y-x*b)/2;
 },0),0));
}
const mapDir='public/maps/accra-v1/',roadPolygons=[],buildings=[],ids=new Set(),segments=[];
for(const file of (await readdir(new URL(mapDir,root))).filter(f=>/^source-(road|building)-\d+\.geojson\.gz$/.test(f)).sort()){
 const {features}=JSON.parse(gunzipSync(await pinned(mapDir+file)));
 for(const {id,geometry:{type,coordinates},properties} of features){
  if(file.startsWith('source-building')){
   for(const rings of type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[])if(inBounds(rings[0]))buildings.push({id,rings});
   continue;
  }
  if(['path','pedestrian','steps','cycleway'].includes(properties.class)||['bridge','tunnel'].includes(properties.structure))continue;
  for(const line of type==='LineString'?[coordinates]:type==='MultiLineString'?coordinates:[]){
   for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i];
    if(!inBounds([a,b]))continue;
    const width=profiledRoadWidth(id,roadWidth(properties.class));
    roadPolygons.push([roadStrip(a,b,width+.64)]);
    ids.add(id);
    if(id===123266665)segments.push({a,b,width});
   }
  }
 }
}
assert.ok([123266665,630245165].every(id=>ids.has(id)));
const road=pc.union(...roadPolygons),walls=CIVIC_VALCO_COMPOUND.colliders.filter(s=>s.minHeight===undefined||s.minHeight<.3).map(s=>s.rings);
const exclusions=[road,...buildings.map(b=>b.rings),...walls,
 ...CIVIC_ROADSIDE_SURFACES.filter(s=>inBounds(s.rings[0])).map(s=>s.rings),...VALCO_CLOGSAG.walks.map(s=>s.rings)];
const surfaces=[];
for(const [kind,points,colour] of [
 ['interlocking-paving',trace.paving,'#aca497'],['east-worn-earth',trace.eastEarth,'#a0957f'],['west-bare-verge',trace.westEarth,'#98866e']
]){
 for(const rings of pc.difference(outline(points),...exclusions,...surfaces.map(s=>s.rings))){
  if(area(rings)<1)continue;
  surfaces.push({kind,rings,colour});
 }
}
assert.ok(new Set(surfaces.map(s=>s.kind)).size===3);
const [wallA,wallB]=source.wallPixels.map(pixel=>ground('mid-west',pixel));
const boundary={id:'valco-pwd-link-west-screen',a:wallA,b:wallB,height:1.16,rings:[roadStrip(wallA,wallB,.23)]};
const trees=source.treePixels.map((pixel,i)=>{
 const position=ground('mid-west',pixel),radius=i===0?.43:.32;
 return {id:'valco-pwd-link-tree-'+i,position,radius,height:i===0?8.8:7.3,crownRadius:i===0?3.85:3.15,
  rings:[Array.from({length:7},(_,j)=>{const angle=j*Math.PI/3;return offsetMetres(position,Math.cos(angle)*radius,Math.sin(angle)*radius);})]};
});
for(const solid of [boundary,...trees]){
 for(const excluded of [road,...buildings.map(b=>b.rings),...walls])assert.deepEqual(pc.intersection(solid.rings,excluded),[],solid.id);
}
const [westStart,westEnd]=source.drainPixels.map(pixel=>ground('mid-west',pixel));
const roadSection=segments.find(s=>projectOnSegment(westStart,s.a,s.b).distance<7&&projectOnSegment(westEnd,s.a,s.b).distance<7);
assert.ok(roadSection);
const [x0,y0]=local(roadSection.a),[x1,y1]=local(roadSection.b),len=Math.hypot(x1-x0,y1-y0);
const west=[-(y1-y0)/len,(x1-x0)/len];
const registerCover=p=>{
 const [x,y]=local(p),[a,b]=local(roadSection.a),distance=(x-a)*west[0]+(y-b)*west[1];
 const shift=roadSection.width/2+.32+.42-distance;
 assert.ok(shift>=0&&shift<1.5,'Keep curbside projection shift within estimate');
 return {position:offsetMetres(p,west[0]*shift,west[1]*shift),shift};
};
const [start,end]=[westStart,westEnd].map(registerCover),covers=[];
const length=distanceMetres(start.position,end.position),count=Math.round(length/.76);
const bed=[roadStrip(start.position,end.position,.67)];
assert.deepEqual(pc.intersection(bed,road),[]);
for(let i=0;i<count;i++){
 const a=interpolate(start.position,end.position,(i+.04)/count),b=interpolate(start.position,end.position,(i+.94)/count);
 covers.push([roadStrip(a,b,.61)]);
}
// Keep the camera observations in their measured positions. The game road's
// fallback width still conflicts with the rail and open-channel edge estimates.
const retainedRoads=[];
for(const file of [apron.activeRoadFile,apron.candidateRoadFile]){
 const map=JSON.parse(gunzipSync(await pinned(file)));
 const roads=map.features.filter(f=>f.id===apron.roadId);
 assert.equal(roads.length,1,file);
 retainedRoads.push(roads[0]);
}
const [activeRoad,candidateRoad]=retainedRoads;
assert.equal(activeRoad.geometry.type,'LineString');
assert.deepEqual(activeRoad.geometry,candidateRoad.geometry);
assert.equal(candidateRoad.properties.osm_id,apron.roadId);
assert.equal(candidateRoad.properties.osm_type,'way');
assert.equal(candidateRoad.properties.width,0);
const [segmentStart,segmentEnd]=activeRoad.geometry.coordinates.slice(apron.segmentIndex,apron.segmentIndex+2);
assert.deepEqual([segmentStart,segmentEnd],[roadSection.a,roadSection.b]);
const width=roadSection.width;
const roadStation=position=>{
 const q=projectOnSegment(position,segmentStart,segmentEnd),[x,y]=local(position),[ax,ay]=local(q.position);
 return {fraction:q.t,offsetMetres:(x-ax)*west[0]+(y-ay)*west[1]};
};
const drainControls=Object.fromEntries(Object.entries(apron.drainControls).map(([id,picks])=>{
 const fit=auditGroundControl(picks.map(([frame])=>captures.get(frame)),picks.map(([,x,y])=>[x,y]));
 return [id,{...fit,...roadStation(fit.position)}];
}));
const controls=Object.values(drainControls);
assert.ok(controls.every((c,i)=>c.fraction>0&&c.fraction<1&&c.offsetMetres>0&&(!i||c.fraction>controls[i-1].fraction)));
const steelLength=distanceMetres(drainControls.southSteelRail.position,drainControls.northSteelRail.position);
assert.ok(steelLength>3&&steelLength<5);
const conflicting=Object.entries(drainControls).filter(([,p])=>p.offsetMetres<width/2).map(([id])=>id);
const eastSeams=Object.fromEntries(Object.entries(apron.eastSeamPicks).map(([camera,pixels])=>[camera,pixels.map(pixel=>{
 const position=ground(camera,pixel,apron.cameraHeightEstimate);
 return {position,...roadStation(position)};
})]));
const apronRing=close(apron.apronTrace.pixels.map(pixel=>ground(apron.apronTrace.camera,pixel,apron.cameraHeightEstimate)));
const blockedGround=[...exclusions,...surfaces.map(s=>s.rings),boundary.rings,...trees.map(t=>t.rings),bed];
const northApron=pc.difference([apronRing],...blockedGround).filter(rings=>area(rings)>=1);
assert.ok(northApron.length&&northApron.length<=3);
for(const rings of northApron){
 for(const blocked of blockedGround)assert.ok(pc.intersection(rings,blocked).every(r=>area(r)<.001));
 surfaces.push({kind:'west-north-bare-apron',rings,colour:'#a69781'});
}
// Independent third-origin controls refine horizontal binding without assigning
// a vertical road datum. Multiple headings at the mouth remain one origin.
const thirdOriginControls=Object.fromEntries(Object.entries(section.thirdOriginControls).map(([id,pick])=>{
 const picks=[...apron.drainControls[id],pick];
 const fit=auditGroundControl(picks.map(([camera])=>captures.get(camera)),picks.map(([,x,y])=>[x,y]));
 assert.ok(fit.independentThirdRay);
 return [id,{...fit,...roadStation(fit.position)}];
}));
const mouthControl=thirdOriginControls.farOpenEnd.perCamera.find(c=>c.cameraId==='mouth-road');
const mouthHeightEstimate=-mouthControl.relativeHeightMetres;
assert.ok(mouthHeightEstimate>2&&mouthHeightEstimate<3.5);
const northStation=(metres,offset)=>geo([x0+metres*(x1-x0)/len+west[0]*offset,y0+metres*(y1-y0)/len+west[1]*offset]);
const t=section.apronTrace;
const envelope=outline([
 local(northStation(t.minimumStationMetres,t.minimumWestOffsetMetres)),
 local(northStation(t.maximumStationMetres,t.minimumWestOffsetMetres)),
 local(northStation(t.maximumStationMetres,t.maximumWestOffsetMetres)),
 local(northStation(t.minimumStationMetres,t.maximumWestOffsetMetres))
]);
const rawApron=[close(t.pixels.map(pixel=>ground(t.camera,pixel,mouthHeightEstimate)))];
const mouthApron=pc.difference(pc.intersection(rawApron,envelope),...blockedGround,...northApron).filter(rings=>area(rings)>=1);
assert.ok(mouthApron.length>0&&mouthApron.length<=2);
for(const rings of mouthApron){
 for(const blocked of blockedGround)assert.ok(pc.intersection(rings,blocked).every(r=>area(r)<.001));
 surfaces.push({kind:'west-mouth-bare-apron',rings,colour:'#a69781'});
}
const sourceSeams=Object.fromEntries(Object.entries(section.eastSeamPixels).map(([id,pixels])=>[id,pixels.map(pixel=>{
 const position=ground(id,pixel,mouthHeightEstimate);
 return {position,...roadStation(position)};
})]));
const sectionReview={sourceFile:sectionFile,reviewed:'2026-11-07',roadId:apron.roadId,nativeSegmentIndex:apron.segmentIndex,
 thirdOriginControls,mouthHeightEstimateMetres:mouthHeightEstimate,sourceSeams,
 newBareApronAreaMetres2:mouthApron.reduce((total,rings)=>total+area(rings),0),
 cameraMountHeightSurveyed:false,sharedVerticalDatumVerified:false,
 newerJunctionCaptureMonth:'2024-08',currentConditionAccepted:false,roadSectionActivated:false,drainPlaced:false,
 notes:'Horizontal triangulation is a historical correspondence estimate. Relative heights disagree across camera origins. The prepared seams cannot change rendering, road safety, routing or collision independently. Only a clipped ground-level bare apron is rendered.',
 inputs};
const apronReview={sourceFile:apronFile,reviewed:'2026-11-06',roadId:apron.roadId,nativeSegmentIndex:apron.segmentIndex,
 nativeGeometryIdentical:true,nativeWidthTagged:false,retainedRoadWidthMetres:width,drainControls,steelLengthMetres:steelLength,
 controlsInsideRetainedCarriageway:conflicting,eastSeams,northApronAreaMetres2:northApron.reduce((n,r)=>n+area(r),0),
 roadShiftApplied:false,drainPlaced:false,hydraulicDepthVerified:false,currentAppearanceAccepted:false,privateAccessAdded:false,
 notes:'Positive offsets are west of the native centreline. Only the estimated exterior apron is rendered. Two-ray drain controls and the opposite seam samples have no surveyed vertical datum.',
 inputs};
const route=[VALCO_CLOGSAG.route.at(-1),...trace.route.map(geo),CIVIC_VALCO_COMPOUND.photo.position];
for(const position of route)assert.ok(segments.every(s=>projectOnSegment(position,s.a,s.b).distance>s.width/2+.25));
const picks=source.unresolved.gateSouthPixels;
const possiblePier=fitPanoramaControl(picks.map(([id])=>captures.get(id)),picks.map(([,x])=>x));
const registeredPiers=[...CIVIC_VALCO_COMPOUND.boundary.gatePosts,...CIVIC_VALCO_COMPOUND.exitBoundary.gatePosts];
const pierMismatchMetres=Math.min(...registeredPiers.map(p=>distanceMetres(p.position,possiblePier.position)));
const audit={sourceFile,inputs,mapWayIds:[...ids].sort((a,b)=>a-b),nativeFootprints:buildings.length,
 routeMetres:route.slice(1).reduce((n,p,i)=>n+distanceMetres(p,route[i]),0),
 surfaceAreas:surfaces.map(s=>({kind:s.kind,areaMetres2:area(s.rings)})),
 covers:{count,length,maximumProjectionShiftMetres:Math.max(start.shift,end.shift),hydraulicDepthVerified:false},
 possiblePier:{...possiblePier,pierMismatchMetres,held:true,supersededBySeparateGateReview:true},
 yellowBuilding:{sourceId:source.unresolved.yellowFace,held:true},
 currentAppearanceAccepted:false,privateAccessAdded:false};
const retainedSurfaces=surfaces.flatMap(s=>pc.difference(s.rings,VALCO_MAIN_FORECOURT.rings).map(rings=>({...s,rings})));
const replacedAreaMetres2=surfaces.reduce((n,s)=>n+pc.intersection(s.rings,VALCO_MAIN_FORECOURT.rings).reduce((m,r)=>m+area(r),0),0);
audit.mainShopForecourt={source:'docs/realism/valco-main-forecourt-source.json',replacedHistoricalGroundAreaMetres2:replacedAreaMetres2,physicalOuterBoundaryVerified:false};
const data={surfaces:retainedSurfaces,boundary,trees,bed,covers,route};
await writeFile(new URL('docs/realism/valco-north-section-review.json',root),JSON.stringify(sectionReview,null,2)+'\n');
await writeFile(new URL('docs/realism/valco-west-apron-review.json',root),JSON.stringify(apronReview,null,2)+'\n');
await writeFile(new URL('public/game/valco-pwd-link-data.js',root),'// Historical Valco roadside estimates on the released road network.\nexport const VALCO_PWD_LINK='+JSON.stringify(data)+';\n');
await writeFile(new URL('docs/realism/valco-pwd-link-review.json',root),JSON.stringify(audit,null,2)+'\n');
console.log(JSON.stringify({routeMetres:audit.routeMetres,surfaceAreas:audit.surfaceAreas,covers:audit.covers,pierMismatchMetres}));
