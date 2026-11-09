import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/game/three.module.js';
import {fitPanoramaControl} from '../scripts/city/panorama-sightlines.mjs';
import {TRADE_RED_GATE as site,tradeRedGateColliders} from '../public/game/trade-red-gate-data.js';
import {createTradeRedGate} from '../public/game/trade-red-gate.js';
import {CITY_LANDMARKS,landmarkColliders,createCityLandmark} from '../public/game/city-landmarks.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {distanceMetres} from '../public/game/motion.js';
import {roadStrip} from '../public/game/road-geometry.js';
const source=JSON.parse(fs.readFileSync('docs/realism/trade-red-gate-source.json'));

test('upright panorama hypotheses recover an independent target while rejecting parallel, behind-camera and inconsistent rays',()=>{
 const target=[-.19842,5.55022],cameras=source.cameras.map(c=>({...c,headingDegrees:Math.atan2((target[0]-c.position[0])*Math.cos(source.cameras[0].position[1]*Math.PI/180),target[1]-c.position[1])*180/Math.PI}));
 assert.ok(distanceMetres(fitPanoramaControl(cameras,[864,864,864]).position,target)<1e-7);
 assert.throws(()=>fitPanoramaControl([cameras[0],cameras[0]],[864,864]),/conditioned/);
 assert.throws(()=>fitPanoramaControl(cameras.map(c=>({...c,headingDegrees:c.headingDegrees+180})),[864,864,864]),/behind/);
 assert.throws(()=>fitPanoramaControl(cameras.map(c=>({...c,pitchDegrees:5})),[864,864,864]),/upright/);
 assert.throws(()=>fitPanoramaControl(cameras,[864,1100,864]),/Inconsistent/);
 assert.throws(()=>fitPanoramaControl(source.cameras,source.rejectedControl.pixelsX),/conditioned|Inconsistent/);
 assert.throws(()=>fitPanoramaControl(source.cameras,source.rejectedControl.alternativeUncertainPixelsX),/conditioned|Inconsistent/);
});

test('repeated exposures cannot count as a third independent camera',()=>{
 const cameras=source.cameras.map(c=>({...c}));
 cameras[2]={...cameras[0],id:'same-origin-other-exposure',verticalFovDegreesEstimated:75};
 assert.throws(()=>fitPanoramaControl(cameras,[864,864,864]),/duplicate camera/);
 const samePano=source.cameras.map(c=>({...c}));samePano[2].pano=samePano[0].pano;
 assert.throws(()=>fitPanoramaControl(samePano,[864,864,864]),/duplicate camera/);
});

test('historical gate registration retains all observed controls, independent residuals and unknown absolute accuracy',()=>{
 for(const[p,h]of Object.entries(site.inputSha256))assert.equal(createHash('sha256').update(fs.readFileSync(p)).digest('hex'),h,p);
 for(const control of source.controls)assert.deepEqual(fitPanoramaControl(source.cameras,control.pixelsX,{maximumResidualMetres:source.maximumResidualMetres}),site.controls[control.id]);
 assert.ok(site.controls['gate-south'].maxResidualMetres<.14);assert.ok(site.controls['gate-north'].maxResidualMetres<.07);
 assert.equal(site.controls['wall-south'].independentThirdRay,false);
 for(const control of Object.values(site.controls)){assert.equal(control.absoluteAccuracyMetres,null);assert.equal(control.currentAppearanceAccepted,false);}
 for(const c of source.cameras){assert.equal(c.captureMonth,'2024-09');for(const k of['captureDate','publicationDate','uploadDate'])assert.equal(c[k],null);}
 assert.ok(distanceMetres(site.position,source.knownDistinctNativeGate.position)>8);assert.deepEqual(site.sourceIds,[]);assert.equal(site.nativeBoundaryId,null);
});

test('the full conflicting southern wall stays held without clipping, translation, road narrowing or a runtime collider',()=>{
 const road=JSON.parse(gunzipSync(fs.readFileSync('public/maps/accra-v1/source-road-1.geojson.gz'))).features.find(f=>f.id===1080265814),lines=road.geometry.coordinates;
 assert.deepEqual(site.heldWall.conflicts,[['road',1080265814]]);assert.equal(site.heldWall.translatedOrClipped,false);assert.equal(site.wallConstructed,false);assert.equal(site.heldWall.constructed,false);
 assert.ok(lines.slice(1).some((b,i)=>pc.intersection(site.heldWall.rings,[roadStrip(lines[i],b,5.6)]).length));
 for(const c of site.colliders)for(let i=1;i<lines.length;i++)assert.deepEqual(pc.intersection(c.rings,[roadStrip(lines[i-1],lines[i],5.6)]),[]);
 assert.ok(!site.colliders.some(c=>c.id.includes('held-wall')));assert.equal(site.northWallConstructed,false);assert.equal(site.hiddenCompoundConstructed,false);
 const oldOwners=JSON.parse(fs.readFileSync('docs/realism/areas/osu-existing-ownership.json'));delete oldOwners['1202583874'];delete oldOwners['1275502116'];delete oldOwners['1275502132'];assert.equal(createHash('sha256').update(JSON.stringify(oldOwners,null,2)+'\n').digest('hex'),'07668d92df6fcf36c3ce94a5c35cdeec4f00c6ec7a0998765a5326f54d2ddca8');
});

test('one disposable indexed gate mesh retains the arched silhouette and pillars without lights, textures or held-wall fill',()=>{
 const{group}=createTradeRedGate(site);try{
  assert.deepEqual(modelCost(group),{vertices:204,draws:1});assert.equal(group.children.length,1);assert.equal(group.children[0].geometry.index.count/3,201);
  const box=new T.Box3().setFromObject(group);assert.equal(box.min.y,0);assert.ok(Math.abs(box.max.y-2.56)<1e-6);assert.ok(box.max.z-box.min.z<6);assert.ok(box.max.x-box.min.x<3.3);
  for(const a of Object.values(group.children[0].geometry.attributes))assert.ok(a.array.every(Number.isFinite));
  assert.equal(group.children[0].castShadow,false);assert.equal(group.children[0].material.map,null);assert.equal(group.userData.wallConstructed,false);
 }finally{disposeScene(group);}
});

test('the city uses the same cached gate obstacles and does not turn this historical object into native ownership or admission',()=>{
 assert.equal(CITY_LANDMARKS.filter(s=>s.id===site.id).length,1);
 assert.equal(tradeRedGateColliders(),site.colliders);assert.equal(site.colliders.length,10);
 assert.deepEqual(landmarkColliders(site.position).filter(c=>c.id.startsWith(site.id+':')),site.colliders);
 assert.ok(site.colliders.every(c=>c.noDoor&&c.height>c.minHeight));assert.equal(site.publicAdmissionGranted,false);assert.equal(site.wholePropertyAccepted,false);
 const{group}=createCityLandmark(site);try{assert.deepEqual(modelCost(group),{vertices:204,draws:1});}finally{disposeScene(group);}
});

test('packed gate preserves every selected position, colour and triangle rather than simplifying away its arch or pillars',()=>{
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json')),entry=manifest.static[site.id];assert.ok(entry);assert.equal(entry.vertices,204);assert.equal(entry.draws,1);assert.ok(entry.compressedBytes<4000);
 const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)),bin=fs.readFileSync('public/game/assets/lods/'+entry.binary),buffer=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),geometry=decodeLodGeometry(header.meshes[0].geometry,buffer),near=createTradeRedGate(site).group;
 try{assert.deepEqual(header.sourceIds,[]);assert.equal(header.meshes.length,1);for(const[k,a]of Object.entries(near.children[0].geometry.attributes)){if(k==='normal')assert.ok(a.array.every((v,i)=>Math.abs(v-geometry.attributes[k].array[i])<1e-6));else assert.deepEqual(geometry.attributes[k].array,a.array,k);}assert.deepEqual(Array.from(geometry.index.array),Array.from(near.children[0].geometry.index.array));}finally{geometry.dispose();disposeScene(near);}
});
