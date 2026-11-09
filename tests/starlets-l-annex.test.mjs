import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/game/three.module.js';
import {STARLETS_L_ANNEX as site,starletsLAnnexColliders} from '../public/game/starlets-l-annex-data.js';
import {createStarletsLAnnex} from '../public/game/starlets-l-annex.js';
import {CITY_LANDMARKS,isCityLandmark,landmarkColliders,createCityLandmark} from '../public/game/city-landmarks.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
const average=ids=>[0,1].map(k=>ids.reduce((n,i)=>n+site.rings[0][i][k],0)/ids.length);
const body=average([3,4,5]),recess=average([0,1,2]);
const ray=(group,point)=>{const[x,z]=areaLocal(site,point);group.updateMatrixWorld(true);return new T.Raycaster(new T.Vector3(x,10,z),new T.Vector3(0,-1,0),0,12).intersectObject(group,true);};
test('the complete native L and stable raw/published identities are retained with historical-only imagery provenance',()=>{
 for(const[p,h]of Object.entries(site.inputSha256))assert.equal(sha(fs.readFileSync(p)),h,p);
 const f=JSON.parse(gunzipSync(fs.readFileSync(site.sourceFile))).features.find(f=>f.id===site.sourceId);assert.deepEqual(site.rings,f.geometry.coordinates);assert.equal(site.osmId*2,site.sourceId);assert.equal(site.sourceHeight,f.properties.height);assert.equal(site.rings[0].length,7);
 assert.equal(CITY_LANDMARKS.filter(s=>s.sourceIds?.includes(site.sourceId)).length,1);assert.equal(isCityLandmark(site.sourceId),true);assert.equal(isCityLandmark(site.osmId),false);
 const source=JSON.parse(fs.readFileSync('docs/realism/starlets-l-annex-source.json'));assert.equal(source.aerial.captureDate,'2025-04-11');assert.equal(source.aerial.reviewDate,'2026-11-03');assert.equal(source.aerial.publicationDate,null);assert.equal(source.aerial.uploadDate,null);assert.equal(source.aerial.accuracyMetres,8.47);assert.equal(site.currentAppearanceAccepted,false);assert.equal(site.wholePropertyAccepted,false);
});
test('near geometry and whole native collision leave the concave recess open and retain a pitched roof without invented private access',()=>{
 assert.equal(areaInside(body,site.rings),true);assert.equal(areaInside(recess,site.rings),false);
 const{group}=createCityLandmark(site);try{assert.deepEqual(modelCost(group),{vertices:43,draws:1});assert.ok(ray(group,body)[0].point.y>site.wallHeight);assert.equal(ray(group,recess).length,0);for(const a of Object.values(group.children[0].geometry.attributes))assert.ok(a.array.every(Number.isFinite));assert.equal(group.children[0].material.map,null);assert.equal(group.children[0].castShadow,false);}finally{disposeScene(group);}
 const colliders=starletsLAnnexColliders();assert.deepEqual(colliders,[{id:site.id,rings:site.rings,minHeight:0,height:site.height,noDoor:true}]);assert.deepEqual(landmarkColliders(site.position).filter(c=>c.id===site.id),colliders);
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});physics.refresh(body,true);assert.ok(physics.collision(body,.05,0));assert.equal(physics.collision(recess,.05,0),null);assert.deepEqual(precinctFloors(body),[0]);assert.equal(validatedElevation(body,body,0,site.height),null);assert.equal(site.publicAdmissionGranted,false);assert.deepEqual(site.safety.roadConflicts,[]);assert.equal(site.safety.sourceRoadsChanged,false);
});
test('packed distant annex retains the same complete positions, colours, triangles and open recess within the existing catalog gates',()=>{
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json')),entry=manifest.static[site.id];assert.equal(entry.vertices,43);assert.equal(entry.draws,1);assert.ok(entry.compressedBytes<2000);
 const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)),bytes=fs.readFileSync('public/game/assets/lods/'+entry.binary),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),group=new T.Group(),near=createStarletsLAnnex(site).group;
 for(const m of header.meshes)group.add(new T.Mesh(decodeLodGeometry(m.geometry,buffer),new T.MeshStandardMaterial({...m.material,side:T.DoubleSide})));
 try{assert.equal(ray(group,recess).length,0);assert.ok(ray(group,body)[0].point.y>site.wallHeight);const a=near.children[0].geometry,b=group.children[0].geometry;for(const key of['position','color'])assert.deepEqual(a.attributes[key].array,b.attributes[key].array);assert.deepEqual(Array.from(a.index.array),Array.from(b.index.array));}finally{disposeScene(group);disposeScene(near);}
 assert.ok(Object.values(manifest.static).concat(Object.values(manifest.humans)).reduce((n,e)=>n+e.compressedBytes,0)<6500000);
});
test('only the new ordinary native owner is added; the held booth is not ownership or accepted construction',()=>{
 const owners=JSON.parse(fs.readFileSync('docs/realism/areas/osu-existing-ownership.json'));assert.deepEqual(owners[site.sourceId],[site.id]);delete owners[site.sourceId];delete owners['1275502116'];delete owners['1275502132'];assert.equal(sha(Buffer.from(JSON.stringify(owners,null,2)+'\n')),'07668d92df6fcf36c3ce94a5c35cdeec4f00c6ec7a0998765a5326f54d2ddca8');assert.ok(!Object.values(owners).flat().includes('osu-trade-grey-guardhouse'));
 const ref=JSON.parse(fs.readFileSync('docs/realism/reference-images.json')).references.find(r=>r.id===site.referenceIds[0]);assert.deepEqual(ref.native_binding.records,[{type:'building',sourceId:site.sourceId,components:['structure','roof']}]);assert.equal(ref.kind,'historical_context');
});
