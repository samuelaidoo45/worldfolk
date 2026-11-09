import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {TRADE_CARPORT as site} from '../public/game/trade-west-carport-data.js';
import {CARPORT_SUPPORTS,CARPORT_COLLIDERS,carportPoint,carportRoofHeight,tradeCarportColliders} from '../public/game/trade-west-carport-layout.js';
import {createTradeCarport} from '../public/game/trade-west-carport.js';
import {CITY_LANDMARKS,landmarkColliders} from '../public/game/city-landmarks.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
const physics=()=>{const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});p.refresh(site.position,true);return p;};

test('adjacent carport pins the complete selected controls and native clearance sources without inventing native ownership',()=>{
  for(const [p,h]of Object.entries(site.inputSha256))assert.equal(sha(fs.readFileSync(p)),h,p);
  assert.deepEqual(site.sourceIds,[]);assert.equal(site.sourceId,undefined);assert.equal(site.nativeCanopyId,null);
  assert.equal(CITY_LANDMARKS.filter(s=>s.sourceIds?.includes(site.parentSourceId)).length,1);
  const review=JSON.parse(fs.readFileSync('docs/realism/trade-west-carport-source.json'));
  assert.deepEqual(site.rings[0].slice(0,4),review.overhead.controls.map(c=>c.position));
  assert.deepEqual(site.safety.conflicts,[]);assert.equal(site.safety.footprintTranslatedOrClipped,false);assert.equal(site.safety.roadMarginMetres,.6);assert.ok(site.safety.buildingsChecked>30);assert.ok(site.safety.roadSegmentsChecked>100);
  assert.equal(review.streetView.captureMonth,'2024-09');for(const k of['captureDate','publicationDate','uploadDate'])for(const source of[review.streetView,review.overhead])assert.equal(source[k],null);
  for(const k of['currentAppearanceAccepted','publicAdmissionGranted','wholeCarportAccepted'])assert.equal(site[k],false);
});

test('selected original lean-to silhouette and angled members use one disposable bounded mesh',()=>{
  const {group}=createTradeCarport();try{
    assert.deepEqual(modelCost(group),{vertices:56,draws:1});const mesh=group.children[0];assert.equal(mesh.geometry.index.count/3,76);assert.equal(mesh.material.map,null);assert.equal(mesh.material.flatShading,true);assert.equal(mesh.castShadow,false);
    for(const a of Object.values(mesh.geometry.attributes))assert.ok(a.array.every(Number.isFinite));group.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(group);assert.equal(box.min.y,0);assert.ok(Math.abs(box.max.y-site.height)<1e-6);
    for(const u of[.1,.5,.9]){const p=carportPoint(u,.5,0),[x,z]=areaLocal(site,p),hits=new T.Raycaster(new T.Vector3(x,6,z),new T.Vector3(0,-1,0),0,8).intersectObject(group,true);assert.ok(Math.abs(hits[0].point.y-carportRoofHeight(u))<.01);}
  }finally{disposeScene(group);}
});

test('shared cached collision leaves open ground bays and blocks the selected roof and angled support members',()=>{
  assert.equal(tradeCarportColliders(),CARPORT_COLLIDERS);assert.equal(CARPORT_COLLIDERS.length,72);assert.ok(CARPORT_COLLIDERS.every(c=>c.noDoor&&c.minHeight>=0&&!c.precinctWalkable));
  assert.deepEqual(landmarkColliders(site.position).filter(c=>c.id.startsWith(site.id+':')),CARPORT_COLLIDERS);
  const p=physics(),bay=carportPoint(.5,.5,0).slice(0,2);assert.equal(p.collision(bay,.55,0),null);
  const start=carportPoint(0,.5,0).slice(0,2),end=carportPoint(1,.5,0).slice(0,2);assert.equal(p.collision(start,.35,0),null);assert.equal(p.collision(end,.35,0),null);
  for(const s of CARPORT_SUPPORTS){const midpoint=s.from.map((v,k)=>(v+s.to[k])/2);assert.ok(p.collision(midpoint.slice(0,2),.02,0)?.id.startsWith(site.id+':support:'));}
  assert.ok(p.collision(bay,.01,2.1)?.id.startsWith(site.id+':roof:'));assert.equal(p.collision(bay,.01,3.1),null);
  assert.deepEqual(precinctFloors(bay),[0]);assert.equal(validatedElevation(bay,bay,0,site.height),null);
});

test('packed carport retains exact selected positions, colours and normals with no full bay wall',()=>{
  const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json')),entry=manifest.static[site.id];assert.ok(entry);assert.equal(entry.vertices,56);assert.equal(entry.draws,1);assert.ok(entry.compressedBytes<2500);
  const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)),bin=fs.readFileSync('public/game/assets/lods/'+entry.binary),buffer=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),near=createTradeCarport().group;
  try{assert.equal(header.meshes.length,1);const geometry=decodeLodGeometry(header.meshes[0].geometry,buffer);try{for(const[k,a]of Object.entries(near.children[0].geometry.attributes)){if(k==='normal')assert.ok(a.array.every((v,i)=>Math.abs(v-geometry.attributes[k].array[i])<1e-6),'only packing normal renormalization tolerance');else assert.deepEqual(geometry.attributes[k].array,a.array,k);}assert.deepEqual(geometry.index.array,near.children[0].geometry.index.array);assert.equal(header.meshes[0].material.flatShading,true);}finally{geometry.dispose();}}finally{disposeScene(near);}
});

test('parent reference binding remains partial and historical instead of creating another accepted property',()=>{
  const refs=JSON.parse(fs.readFileSync('docs/realism/reference-images.json')).references;
  for(const id of site.referenceIds){const r=refs.find(r=>r.id===id);assert.deepEqual(r.native_binding.records,[{type:'building',sourceId:1202583894,components:['structure','roof']}]);assert.equal(r.captured_on,null);assert.ok(r.native_binding.note.includes('not a new native'));}
});
