import assert from 'node:assert/strict';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {withProductionLease} from '../city/block-runner.mjs';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
import {CIVIC_ROADSIDE_SURFACES} from '../../public/game/civic-roadside-map.js';
import {VALCO_SUPERMARKET_MAIN as main} from '../../public/game/valco-supermarket-main-data.js';
import {VALCO_MAIN_FORECOURT} from '../../public/game/valco-main-forecourt-data.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
const root = new URL('../../', import.meta.url), sourceFile = 'docs/realism/valco-roadside-paving-source.json';
const output = 'public/game/valco-roadside-paving-data.js', reviewFile = 'docs/realism/valco-roadside-paving-review.json';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function prepare() {
  const inputs = {};
  const pin = async file => {const bytes = await readFile(new URL(file,root)); inputs[file] = sha(bytes); return bytes;};
  const source = JSON.parse(await pin(sourceFile));
  const review = JSON.parse(await pin(source.referenceReview));
  const references = JSON.parse(await pin(source.referenceSource));
  assert.equal(source.connection.enabled,true);
  const innerImageSource=JSON.parse(await pin(source.connection.innerImageSource));
  for (const camera of [...references.captures,...innerImageSource.captures]) {const bytes=await pin(camera.file);assert.equal(sha(bytes),camera.sha256);const size=captureDimensions(bytes);assert.deepEqual([size.width,size.height],camera.viewport);}
  for (const file of ['scripts/realism/build-valco-roadside-paving.mjs','scripts/city/panorama-ground.mjs','public/game/independence-neighbourhood-map.js','public/game/civic-roadside-map.js','public/game/valco-main-forecourt-data.js','public/game/road-geometry.js','public/game/street-safety.js','public/game/road-elevation.js','public/game/local-road-section.js','public/game/liberia-road-section-data.js','package-lock.json']) await pin(file);
  assert.equal(review.finite.status,'relative-consistency-only');
  assert.equal(review.finite.extrapolated,false);
  assert.equal(source.gameplayFloorMetres,0);
  assert.equal(source.raisedKerbBuilt,false);
  assert.ok(source.endInsetMetres >= .35 && source.selectedDepthMetres > 0 && source.selectedDepthMetres <= 5);
  const origin = review.finite.span[0], sx = 111320 * Math.cos(origin[1]*Math.PI/180), sy = 111320;
  const metric = p => [(p[0]-origin[0])*sx,(p[1]-origin[1])*sy];
  const global = p => [origin[0]+p[0]/sx,origin[1]+p[1]/sy];
  const end = metric(review.finite.span[1]), length = Math.hypot(...end), tangent = end.map(v=>v/length);
  const inward = [-tangent[1],tangent[0]];
  assert.ok(inward[1]<0,'Forecourt must be south of the observed road-facing edge');
  const point = (u,v) => global(tangent.map((x,k)=>x*u+inward[k]*v));
  const lo=source.endInsetMetres,hi=length-lo,near=source.roadsideInsetMetres,far=near+source.selectedDepthMetres;
  const frame=[point(lo,near),point(hi,near),point(hi,far),point(lo,far),point(lo,near)];
  const area = rings => Math.abs(rings.reduce((sum,ring,index)=>sum+(index?-1:1)*Math.abs(ring.slice(1).reduce((n,p,i)=>{const a=metric(ring[i]),b=metric(p);return n+a[0]*b[1]-b[0]*a[1];},0)),0)/2);
  const treeReview = JSON.parse(await pin(source.connection.treeHoldSource));
  await pin(source.connection.bodySource);
  assert.equal(treeReview.independentThirdOrigin.accepted,false);
  const treeCentre = treeReview.twoRayHypothesis.position, holdSize = source.connection.treeWorkHoldHalfSizeMetres;
  assert.ok(holdSize >= 3 && holdSize <= 5);
  const treeHold = [[-holdSize,-holdSize],[holdSize,-holdSize],[holdSize,holdSize],[-holdSize,holdSize],[-holdSize,-holdSize]].map(([e,n])=>[treeCentre[0]+e/sx,treeCentre[1]+n/sy]);
  const points = [...frame.slice(0,-1),...VALCO_MAIN_FORECOURT.rings[0].slice(0,-1)].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross = (a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const chain = points => {const result=[];for(const p of points){while(result.length>=2 && cross(result.at(-2),result.at(-1),p)<=0)result.pop();result.push(p);}return result;};
  const envelope = [...chain(points).slice(0,-1),...chain([...points].reverse()).slice(0,-1)];envelope.push(envelope[0]);
  let pieces=pc.difference([envelope],main.bodyRings,...main.porch.steps.map(step=>step.rings),[treeHold]);
  for (const b of CIVIC_BUILDINGS) pieces=pc.difference(pieces,b.rings);
  pieces=pc.difference(pieces,VALCO_MAIN_FORECOURT.rings);
  for (const surface of CIVIC_ROADSIDE_SURFACES) if(surface.zone==='west-south') pieces=pc.difference(pieces,surface.rings);
  const roadCuts=[],roadNodeCuts=[];
  const capSides=source.connection.roadNodeExclusion.sides;
  assert.equal(capSides,32);
  for (const file of (await readdir(new URL('public/maps/accra-v1/',root))).filter(f=>/^source-road-\d+\.geojson\.gz$/.test(f)).sort()) {
    const features=JSON.parse(gunzipSync(await pin('public/maps/accra-v1/'+file))).features;
    for(const road of features){
      if(['path','pedestrian','steps','cycleway'].includes(road.properties.class)||['bridge','tunnel'].includes(road.properties.structure))continue;
      const width=profiledRoadWidth(road.id,roadWidth(road.properties.class));
      for(const line of road.geometry.type==='LineString'?[road.geometry.coordinates]:road.geometry.type==='MultiLineString'?road.geometry.coordinates:[]) for(let i=1;i<line.length;i++){
        const a=metric(line[i-1]),b=metric(line[i]);
        if(Math.max(a[0],b[0]) < -50 || Math.min(a[0],b[0]) > 50 || Math.max(a[1],b[1]) < -50 || Math.min(a[1],b[1]) > 50)continue;
        const mask=[roadStrip(line[i-1],line[i],width+source.roadMarginMetres*2)];
        const overlap=pieces.reduce((n,p)=>n+pc.intersection(p,mask).reduce((m,q)=>m+area(q),0),0);
        if(overlap>1e-6)roadCuts.push({id:road.id,width,removedAreaMetres2:overlap});
        pieces=pc.difference(pieces,mask);
      }
    }
  }
  // Straight strip rectangles leave gaps at bends/end nodes. Keep paving
  // outside the Euclidean road clearance there as well, without moving roads.
  for (const file of (await readdir(new URL('public/maps/accra-v1/',root))).filter(f=>/^source-road-\d+\.geojson\.gz$/.test(f)).sort()) {
    const roads=JSON.parse(gunzipSync(await pin('public/maps/accra-v1/'+file))).features;
    for(const road of roads){
      if(['path','pedestrian','steps','cycleway'].includes(road.properties.class)||['bridge','tunnel'].includes(road.properties.structure))continue;
      const radius=(profiledRoadWidth(road.id,roadWidth(road.properties.class))/2+source.roadMarginMetres)/Math.cos(Math.PI/capSides);
      for(const line of road.geometry.type==='LineString'?[road.geometry.coordinates]:road.geometry.type==='MultiLineString'?road.geometry.coordinates:[])for(const node of line){
        const centre=metric(node);if(Math.abs(centre[0])>50+radius||Math.abs(centre[1])>50+radius)continue;
        const ring=Array.from({length:capSides+1},(_,i)=>global([centre[0]+Math.cos(i%capSides*Math.PI*2/capSides)*radius,centre[1]+Math.sin(i%capSides*Math.PI*2/capSides)*radius]));
        const removed=pieces.reduce((n,p)=>n+pc.intersection(p,[ring]).reduce((m,q)=>m+area(q),0),0);
        if(removed>1e-6)roadNodeCuts.push({id:road.id,node,radiusMetres:radius,removedAreaMetres2:removed});
        pieces=pc.difference(pieces,[ring]);
      }
    }
  }
  assert.ok(pieces.length>0 && pieces.length<=4,'No bounded usable paving remains');
  const A=VALCO_MAIN_FORECOURT.rings[0][0],old=VALCO_MAIN_FORECOURT.rings[0].map(metric);
  const U=old[1].map((v,k)=>v-old[0][k]),V=old[3].map((v,k)=>v-old[0][k]),det=U[0]*V[1]-U[1]*V[0];
  const uv=p=>{const d=metric(p).map((v,k)=>v-old[0][k]);return[(d[0]*V[1]-d[1]*V[0])/det,(U[0]*d[1]-U[1]*d[0])/det];};
  const world=(u,v)=>A.map((a,k)=>a+(U[k]*u+V[k]*v)/[sx,sy][k]);
  const coords=pieces.flat(2).map(uv),min=[0,1].map(k=>Math.floor(Math.min(...coords.map(p=>p[k])))),max=[0,1].map(k=>Math.ceil(Math.max(...coords.map(p=>p[k]))));
  assert.ok((max[0]-min[0])*(max[1]-min[1]) <= 32,'Bounded offline texture tiling required');
  const surfaces=[];
  for(let i=min[0];i<max[0];i++)for(let j=min[1];j<max[1];j++){
    const uvFrame=[world(i,j),world(i+1,j),world(i+1,j+1),world(i,j+1),world(i,j)];
    for(const rings of pc.intersection(pieces,[uvFrame]))if(area(rings)>1e-5)surfaces.push({id:source.id+':'+surfaces.length,rings,uvFrame,textureScale:[1,1],colour:source.colour,visualOffsetMetres:source.visualOffsetMetres,gameplayFloorMetres:0});
  }
  assert.ok(surfaces.length<=16,'Bounded connected paving cells required');
  const connectionRoute=[...source.connection.route,VALCO_MAIN_FORECOURT.activity.position];
  const data={id:source.id,surfaces,connectionRoute,unbuiltTreeWorkHold:[treeHold],estimated:true,constructionScopeBoundary:true,physicalOuterBoundaryVerified:false,currentConditionAccepted:false,raisedKerbBuilt:false,drainBuilt:false,privateAccessAdded:false};
  const bytes=Buffer.from('// Historical selected road-facing paving coverage; not a surveyed kerb or grade.\nexport const VALCO_ROADSIDE_PAVING='+JSON.stringify(data)+';\n');
  const report={sourceFile,inputs,output,outputSha256:sha(bytes),reviewed:source.reviewed,selectedFrame:frame,rawAreaMetres2:area([envelope]),originalRoadsideFrameAreaMetres2:area([frame]),unbuiltTreeWorkHold:[treeHold],retainedAreaMetres2:pieces.reduce((n,p)=>n+area(p),0),roadCuts,roadNodeCuts,surfaceCount:surfaces.length,groundFloorUnchanged:true,textureReused:true,physicalOuterBoundaryVerified:false,currentConditionAccepted:false,sourcePixelsShipped:false};
  assert.ok(report.retainedAreaMetres2>1 && report.retainedAreaMetres2<=report.rawAreaMetres2);
  return {bytes,report};
}
if(process.argv.includes('--verify')){const {bytes,report}=await prepare();assert.equal(sha(await readFile(new URL(output,root))),sha(bytes));assert.deepEqual(JSON.parse(await readFile(new URL(reviewFile,root))),report);console.log('Roadside paving data reproduced');}
else {
  const write=async()=>{const {bytes,report}=await prepare();await writeFile(new URL(output,root),bytes);await writeFile(new URL(reviewFile,root),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({area:report.retainedAreaMetres2,roadCuts:report.roadCuts}));};
  if(process.argv.includes('--production-stage')){const lease=JSON.parse(await readFile(new URL('.cache/city-production/run.lock',root)));assert.equal(lease.pid,process.ppid);assert.match(lease.command,/^city:block build /);await write();}
  else await withProductionLease(root.pathname,'build-valco-roadside-paving',write);
}
