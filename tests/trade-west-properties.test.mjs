import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {TRADE_WEST_SITES as sites,TRADE_WEST_FACADE as facade,TRADE_WEST_SOURCE_HASHES as hashes,tradeWestColliders} from '../public/game/trade-west-properties-data.js';
import {createTradeWestProperty} from '../public/game/trade-west-properties.js';
import {CITY_LANDMARKS,createCityLandmark,isCityLandmark,landmarkColliders} from '../public/game/city-landmarks.js';
import {CIVIC_SITES} from '../public/game/independence-neighbourhood-data.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {auditImageryCitation,projectCachedTilePoint} from '../scripts/city/imagery-citation.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');

test('four western ordinary properties keep exact native contours, IDs, legacy attributes and single ownership',()=>{
  const source=JSON.parse(gunzipSync(fs.readFileSync('public/maps/accra-v1/source-building-1.geojson.gz'))).features;
  assert.deepEqual(sites.map(s=>s.sourceId),[1275502146,1275502148,1275502150,1275502152]);
  for(const [p,h]of Object.entries(hashes))assert.equal(sha(fs.readFileSync(p)),h,p);
  for(const s of sites){const f=source.find(f=>f.id===s.sourceId);assert.deepEqual(s.rings,f.geometry.coordinates);assert.equal(s.osmId*2,s.sourceId);assert.equal(s.sourceHeight,f.properties.height);assert.equal(isCityLandmark(s.sourceId),true);assert.equal(CITY_LANDMARKS.filter(v=>v.sourceIds?.includes(s.sourceId)).length,1);assert.equal(s.currentAppearanceAccepted,false);assert.equal(s.publicAdmissionGranted,false);assert.equal(s.wholePropertyAccepted,false);assert.equal(s.heightEstimated,true);}
});

test('independent imagery dates and source precision remain historical research rather than surveyed/current proof',()=>{
  const source=JSON.parse(fs.readFileSync('docs/realism/trade-west-properties-source.json'));
  assert.equal(source.overhead.captureDate,'2025-03-06');assert.equal(source.street.captureMonth,'2024-09');
  for(const c of source.overhead.citations){const audit=auditImageryCitation(c.attributes[0],source.reviewed);assert.equal(audit.capturedOn,'2025-03-06');assert.equal(audit.sourceResolutionMetres,.46);assert.equal(audit.sourceAccuracyMetres,8.47);assert.equal(audit.recentConfirmedCapture,false);assert.equal(audit.currentConditionAccepted,false);}
  for(const s of sites)for(const p of s.rings[0]){const pixel=projectCachedTilePoint(p,source.overhead.frame);assert.ok(pixel[0]>=0&&pixel[0]<=256&&pixel[1]>=0&&pixel[1]<=512);}
  for(const key of['publicationDate','uploadDate'])for(const record of[source.overhead,source.street])assert.equal(record[key],null);
});

test('native flat roofs retain separate plates and inward parapets with finite disposable bounded geometry',()=>{
  for(const s of sites){assert.deepEqual(pc.difference([s.innerRoof],s.rings),[]);const{group}=createTradeWestProperty(s);try{
    assert.deepEqual(modelCost(group),{vertices:s.sourceId===facade.sourceId?96:20,draws:1});group.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(group);assert.equal(box.min.y,0);assert.ok(Math.abs(box.max.y-s.height)<1e-5);assert.equal(group.children[0].material.flatShading,true);assert.equal(group.children[0].material.map,null);assert.equal(group.children[0].castShadow,false);
    for(const a of Object.values(group.children[0].geometry.attributes))assert.ok(a.array.every(Number.isFinite));
    const hits=new T.Raycaster(new T.Vector3(0,s.height+3,0),new T.Vector3(0,-1,0),0,20).intersectObject(group,true);assert.ok(Math.abs(hits[0].point.y-s.eaves)<1e-5,'inset flat deck, not filled pitched roof');
  }finally{disposeScene(group);}}
});

test('selected upper openings/red end strip stay on the southern frontage, leaving the other properties neutral',()=>{
  assert.equal(facade.sourceId,1275502152);assert.deepEqual(facade.floors,[1,2]);assert.equal(facade.groundFloorObscured,true);
  const colour=new T.Color('#434e4a').toArray();for(const s of sites){const{group}=createTradeWestProperty(s);try{const c=group.children[0].geometry.attributes.color.array;let matches=0;for(let i=0;i<c.length;i+=3)if(colour.every((v,k)=>Math.abs(v-c[i+k])<1e-6))matches++;assert.equal(matches,s.sourceId===facade.sourceId?32:0);assert.equal(group.userData.selectedFacadeSourceId,s.sourceId===facade.sourceId?s.sourceId:null);}finally{disposeScene(group);}}
});

test('shared solid native-body collision adds no doorway, roof floor, private admission or public activity',()=>{
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});
  for(const s of sites){const own=tradeWestColliders(s);assert.deepEqual(own,[{id:s.id,rings:s.rings,minHeight:0,height:s.height,noDoor:true}]);assert.deepEqual(landmarkColliders(s.position).filter(c=>c.id===s.id),own);physics.refresh(s.position,true);assert.ok(physics.collision(s.position,.1,0));assert.deepEqual(precinctFloors(s.position),[0]);assert.equal(validatedElevation(s.position,s.position,0,s.eaves),null);}
});

// Snapshot reviewed after the earth-strip move and bounded arched-rail and selected canopy construction; see starlets-public-ground.md and starlets-arched-fence.md.
test('west-south exact indexing retains the reviewed expanded triangle snapshot and resource count',()=>{
  const{group}=createCityLandmark(CIVIC_SITES.find(s=>s.zone==='west-south')),hash=createHash('sha256');try{assert.deepEqual(modelCost(group),{vertices:34456,draws:18});group.traverse(o=>{if(!o.isMesh)return;for(const[name,a]of Object.entries(o.geometry.attributes)){hash.update(name);hash.update(String(a.itemSize));const array=new a.array.constructor((o.geometry.index?.count||a.count)*a.itemSize);let k=0;for(const i of o.geometry.index?.array||Array.from({length:a.count},(_,i)=>i))for(let n=0;n<a.itemSize;n++)array[k++]=a.array[i*a.itemSize+n];hash.update(Buffer.from(array.buffer));}});assert.equal(hash.digest('hex'),'5a672696a16e25e8040dcb003d8fb2e038a3772737af9c8821e95cf725c29ab0');}finally{disposeScene(group);}
});

test('all shipped western models preserve exact selected positions, colours and native flat-roof silhouette',()=>{
  const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json'));
  for(const s of sites){const entry=manifest.static[s.id];assert.ok(entry);assert.equal(entry.draws,1);assert.equal(entry.vertices,s.sourceId===facade.sourceId?96:20);assert.ok(entry.compressedBytes<2500);const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)),bin=fs.readFileSync('public/game/assets/lods/'+entry.binary),buffer=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),near=createTradeWestProperty(s).group;
    try{assert.deepEqual(header.sourceIds,[s.sourceId]);assert.equal(header.meshes.length,1);const geometry=decodeLodGeometry(header.meshes[0].geometry,buffer);try{for(const[k,a]of Object.entries(near.children[0].geometry.attributes)){if(k==='normal')assert.ok(a.array.every((v,i)=>Math.abs(v-geometry.attributes[k].array[i])<1e-6));else assert.deepEqual(geometry.attributes[k].array,a.array,k);}assert.deepEqual(Array.from(geometry.index.array),Array.from(near.children[0].geometry.index.array));}finally{geometry.dispose();}}finally{disposeScene(near);}
  }
});
