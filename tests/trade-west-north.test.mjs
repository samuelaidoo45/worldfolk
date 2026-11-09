import {assertPartialAuthoredAccounting} from './helpers/civic-frontage-accounting.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/game/three.module.js';
import {WEST_NORTH_SITES as sites,WEST_NORTH_SOURCE_HASHES,westNorthColliders} from '../public/game/trade-west-north-data.js';
import {createWestNorthExterior} from '../public/game/trade-west-north.js';
import {CITY_LANDMARKS,isCityLandmark,landmarkColliders,createCityLandmark} from '../public/game/city-landmarks.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {auditImageryCitation} from '../scripts/city/imagery-citation.mjs';
const source=JSON.parse(fs.readFileSync('docs/realism/trade-west-north-source.json'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const ray=(group,site,p)=>{const[x,z]=areaLocal(site,p);group.updateMatrixWorld(true);return new T.Raycaster(new T.Vector3(x,10,z),new T.Vector3(0,-1,0),0,15).intersectObject(group,true);};

test('two separate complete native plates retain all irregular corners and source dates are not transferred between image providers',()=>{
  for(const[p,h]of Object.entries(WEST_NORTH_SOURCE_HASHES))assert.equal(sha(fs.readFileSync(p)),h,p);
  assert.deepEqual(sites.map(s=>s.sourceId),[1275502116,1275502132]);
  const native=JSON.parse(gunzipSync(fs.readFileSync(source.nativeFile))).features;
  for(const site of sites){const f=native.find(f=>f.id===site.sourceId);assert.deepEqual(site.rings,f.geometry.coordinates);assert.equal(site.osmId*2,site.sourceId);assert.equal(site.sourceHeight,f.properties.height);assert.equal(site.selectedRoofCaptureDate,null);assert.equal(site.datedCanopyContextCaptureDate,'2025-03-06');assert.equal(site.currentAppearanceAccepted,false);assert.equal(site.wholePropertyAccepted,false);assert.equal(site.sourceRoadsChanged,false);}
  assert.equal(sites[0].rings[0].length,17);assert.equal(sites[1].rings[0].length,5);
  assert.equal(source.roofObservation.captureDate,null);assert.equal(source.roofObservation.independentAcquisitionVerified,false);
  for(const c of source.citations){assert.ok(c.attributes.length);for(const a of c.attributes){const audit=auditImageryCitation(a,'2026-11-03');assert.equal(audit.capturedOn,'2025-03-06');assert.equal(audit.recentConfirmedCapture,false);assert.equal(audit.publishedOn,null);assert.equal(audit.uploadedOn,null);}}
  assert.equal(source.streetContext.captureMonth,'2024-09');assert.equal(source.streetContext.facadeBindingAccepted,false);
});
test('accepted visible roof points stay inside their own native plate while the northern ambiguous point remains unbound',()=>{
  for(const c of source.roofObservation.acceptedInteriorControls){const site=sites.find(s=>s.sourceId===c.sourceId);assert.ok(site);assert.equal(areaInside(c.position,site.rings),true);}
  const northern=source.features.find(f=>f.id===1275502118);
  for(const c of source.roofObservation.rejectedControls)assert.equal(areaInside(c.position,northern.geometry.coordinates),false);
  assert.equal(isCityLandmark(1275502118),false);assert.equal(source.northernReview.constructed,false);
  for(const site of sites)assert.deepEqual(CITY_LANDMARKS.filter(s=>s.sourceIds?.includes(site.sourceId)).map(s=>s.id),[site.id]);
  const owners=JSON.parse(fs.readFileSync('docs/realism/areas/osu-existing-ownership.json'));assert.equal(owners[1275502118],undefined);
  for(const site of sites){assert.deepEqual(owners[site.sourceId],[site.id]);delete owners[site.sourceId];}
  assert.equal(sha(Buffer.from(JSON.stringify(owners,null,2)+'\n')),'196797e64d4fd8d379e2fcffb058adb9ead649eb35d2d110cc9f3a08cd7e9865');
});
test('bounded near geometry retains the source-native hip setbacks and low pale annex without invented openings, lighting or frame callbacks',()=>{
  const costs=[{vertices:125,draws:1},{vertices:19,draws:1}],triangles=[140,20];
  for(const[i,site]of sites.entries()){const result=createCityLandmark(site),{group}=result;try{
    assert.deepEqual(modelCost(group),costs[i]);assert.equal(group.children[0].geometry.index.count/3,triangles[i]);assert.equal(result.update,undefined);
    const mesh=group.children[0],geometry=mesh.geometry;assert.equal(mesh.material.map,null);assert.equal(mesh.material.flatShading,true);assert.equal(mesh.castShadow,false);
    for(const a of Object.values(geometry.attributes))assert.ok(a.array.every(Number.isFinite));
    for(const p of site.rings[0]){const[x,z]=areaLocal(site,p),a=geometry.attributes.position;assert.ok(Array.from({length:a.count},(_,j)=>j).some(j=>Math.hypot(a.getX(j)-x,a.getZ(j)-z)<1e-5));}
    for(const c of source.roofObservation.acceptedInteriorControls.filter(c=>c.sourceId===site.sourceId))assert.ok(ray(group,site,c.position)[0].point.y>site.wallHeight);
    if(i===0){const r=site.rings[0].slice(0,-1),outside=r.map((p,j)=>[0,1].map(k=>(p[k]+r[(j+r.length-1)%r.length][k]+r[(j+1)%r.length][k])/3)).filter(p=>!areaInside(p,site.rings));assert.ok(outside.length>=3);for(const p of outside)assert.equal(ray(group,site,p).length,0,'native setbacks cannot become a bounding box/roof fill');}
  }finally{disposeScene(group);}}
});
test('cached whole native obstacles preserve solid private access and introduce no rooftop floor or northern collider',()=>{
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});
  for(const site of sites){const own=westNorthColliders(site);assert.equal(westNorthColliders(site),own);assert.deepEqual(own,[{id:site.id,rings:site.rings,minHeight:0,height:site.height,noDoor:true}]);assert.deepEqual(landmarkColliders(site.position).filter(c=>c.id===site.id),own);const c=source.roofObservation.acceptedInteriorControls.find(c=>c.sourceId===site.sourceId);physics.refresh(c.position,true);assert.ok(physics.collision(c.position,.05,0));assert.deepEqual(precinctFloors(c.position),[0]);assert.equal(validatedElevation(c.position,c.position,0,site.height),null);assert.equal(site.publicAdmissionGranted,false);}
});
test('packed distant exteriors preserve every selected position, colour and triangle within the unchanged catalog budget',()=>{
  const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json'));let added=0;
  for(const site of sites){const entry=manifest.static[site.id];assert.ok(entry);assert.equal(entry.draws,1);added+=entry.compressedBytes;
    const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)),bytes=fs.readFileSync('public/game/assets/lods/'+entry.binary),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),geometry=decodeLodGeometry(header.meshes[0].geometry,buffer),near=createWestNorthExterior(site).group;
    try{assert.deepEqual(header.sourceIds,site.sourceIds);assert.equal(header.meshes.length,1);for(const key of['position','color'])assert.deepEqual(geometry.attributes[key].array,near.children[0].geometry.attributes[key].array);assert.deepEqual(Array.from(geometry.index.array),Array.from(near.children[0].geometry.index.array));assert.equal(header.meshes[0].material.flatShading,true);}finally{geometry.dispose();disposeScene(near);}
  }
  assert.ok(added<5087);assert.ok(Object.values(manifest.static).concat(Object.values(manifest.humans)).reduce((n,e)=>n+e.compressedBytes,0)<6500000);
});
test('the frontage ledger adds only two partial exteriors and retains the northern and prior source holds without declaring a property complete',()=>{
  const ledger=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json'));
  assertPartialAuthoredAccounting(ledger);assert.equal(ledger.counts.existingPilotLinks,31);
  for(const site of sites){const row=ledger.records.find(r=>r.sourceId===site.sourceId);assert.equal(row.separateAuthoredWork.ownerId,site.id);assert.equal(row.currentAppearanceAccepted,false);assert.equal(row.wholePropertyAccepted,false);assert.equal(row.components.find(c=>c.kind==='facade').status,'review-open');}
  assert.ok(ledger.candidateSourceReviewHolds.some(r=>r.sourceId===1202583866));
  const northern=ledger.candidateSourceReviewHolds.find(r=>r.sourceId===1275502118);assert.equal(northern.nativeOwnershipAdded,false);assert.equal(northern.countsAsCompletedProperty,false);
  const ref=JSON.parse(fs.readFileSync('docs/realism/reference-images.json')).references.find(r=>r.id==='trade-west-north-roofs-overhead-unknown');assert.deepEqual(ref.native_binding.records.map(r=>r.sourceId),[1275502116,1275502132]);assert.equal(ref.captured_on,null);
});
