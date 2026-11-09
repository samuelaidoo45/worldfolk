import {assertPartialAuthoredAccounting} from './helpers/civic-frontage-accounting.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {LIBERIA_WAVE as site,liberiaWaveColliders} from '../public/game/liberia-wave-data.js';
import {createLiberiaWave} from '../public/game/liberia-wave.js';
import {CITY_LANDMARKS,createCityLandmark,landmarkColliders} from '../public/game/city-landmarks.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres} from '../public/game/motion.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {packStaticModel,unpackStaticModel} from '../public/game/static-model-transfer.js';
import {fitPanoramaControl} from '../scripts/city/panorama-sightlines.mjs';
const source=JSON.parse(fs.readFileSync('docs/realism/liberia-wave-source.json')),sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function frame(panel){const a=areaLocal(site,panel.a),b=areaLocal(site,panel.b),dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);return{p:(u,y,out=0)=>new T.Vector3(a[0]+dx*u-dz/len*out,y,a[1]+dz*u+dx/len*out),normal:new T.Vector3(-dz/len,0,dx/len),position:(u,out)=>{const v=new T.Vector3(a[0]+dx*u-dz/len*out,0,a[1]+dz*u+dx/len*out);return offsetMetres(site.position,v.x,-v.z);}};}
function ray(group,panel,u,y){const f=frame(panel);group.updateMatrixWorld(true);return new T.Raycaster(f.p(u,y,1),f.normal.clone().negate(),0,2).intersectObject(group,true);}

test('panel source records preserve dates, distinct camera origins, unverified optics and separate native identity',()=>{
 for(const[p,h]of Object.entries(site.inputSha256))assert.equal(sha(p),h,p);
 assert.equal(source.cameras.length,3);assert.equal(new Set(source.cameras.map(c=>c.pano)).size,3);
 for(const c of source.cameras){assert.equal(c.captureMonth,'2024-09');assert.equal(c.captureDate,null);assert.equal(c.publicationDate,null);assert.equal(c.uploadDate,null);assert.equal(c.reviewDate,'2026-11-03');}
 assert.deepEqual(source.latestDateMenu,['2024-09','2016-01']);assert.equal(source.currentSourceSearch.usableCurrentSiteCaptureFound,false);assert.equal(source.lensDocumentation.desktopVerticalHypothesisVerified,false);
 assert.deepEqual(site.sourceIds,[]);assert.equal(site.nativeBoundaryId,null);assert.equal(site.wholeBoundaryConstructed,false);assert.equal(site.publicAdmissionGranted,false);
});
test('only independently observed joints produce the complete panels; wrong pole-relative and southern correspondences remain rejected',()=>{
 for(const c of source.controls){const fit=fitPanoramaControl(source.cameras,c.pixelsX,{maximumResidualMetres:.2});assert.deepEqual(fit,site.controls[c.id]);assert.equal(fit.absoluteAccuracyMetres,null);assert.equal(fit.currentAppearanceAccepted,false);}
 assert.equal(site.controls['joint-inner-south'].independentThirdRay,false);assert.equal(site.controls['opening-middle'].independentThirdRay,false);assert.equal(site.controls['joint-south'].independentThirdRay,true);assert.equal(site.controls['joint-north'].independentThirdRay,true);
 assert.throws(()=>fitPanoramaControl(source.cameras,source.rejectedCorrespondences[0].pixelsX),/Inconsistent/);
 assert.equal(site.panels.length,3);for(const p of site.panels){assert.ok(p.length>3&&p.length<3.5);assert.ok(p.openingU>.4&&p.openingU<.6);assert.ok(p.openingCentreOffPlaneMetres<.15);}
 for(let i=1;i<3;i++)assert.deepEqual(site.panels[i-1].b,site.panels[i].a);
});
test('single bounded mesh has genuine through-openings, recessed bars, wave tops and full solid masonry below each opening',()=>{
 const result=createCityLandmark(site),{group}=result;
 try{assert.deepEqual(modelCost(group),{vertices:186,draws:1});assert.equal(result.update,undefined);assert.equal(group.children[0].geometry.index.count/3,348);assert.equal(group.children[0].material.map,null);assert.equal(group.children[0].castShadow,false);
 for(const p of site.panels){assert.equal(ray(group,p,p.openingU,site.openingCentreHeight).length,0,'aperture is a real hole, not a painted black disc');assert.ok(ray(group,p,p.openingU,.3).length);assert.ok(ray(group,p,p.openingU+site.barOffset/p.length,site.openingCentreHeight).length,'visible bars are retained');assert.equal(ray(group,p,.02,site.peakHeight-.05).length,0,'wave end stays below centre peak');assert.ok(ray(group,p,.5,1.9).length);}
 for(const a of Object.values(group.children[0].geometry.attributes))assert.ok(a.array.every(Number.isFinite));
 }finally{disposeScene(group);}
});
test('private small apertures are not avatar doors, while the public approach remains traversable on existing shared ground',()=>{
 assert.ok(site.openingRadius*2<.6);const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});
 assert.equal(liberiaWaveColliders(),liberiaWaveColliders());assert.equal(liberiaWaveColliders().length,3);
 for(const p of site.panels){const f=frame(p),mid=f.position(.5,0);physics.refresh(mid,true);assert.ok(physics.collision(mid,.28,0));assert.ok(physics.collision(mid,.35,0));for(const out of[.8,1.2]){const start=f.position(.05,out),end=f.position(.95,out);assert.equal(physics.collision(start,.35,0),null);assert.equal(physics.collision(end,.35,0),null);assert.equal(physics.move(start,end,.35,0).blocked,false);assert.equal(validatedElevation(start,end,0,0),0);}assert.deepEqual(precinctFloors(mid),[0]);assert.equal(validatedElevation(mid,mid,0,2),null);}
 assert.deepEqual(landmarkColliders(site.position).filter(c=>c.id.startsWith(site.id+':')),site.colliders);
});
test('full native roads and legacy owners remain unchanged; no new boundary, northern building or hidden property is silently owned',()=>{
 const native=JSON.parse(fs.readFileSync(source.nativeSnapshot)),owners=JSON.parse(fs.readFileSync('docs/realism/areas/osu-existing-ownership.json'));
 assert.equal(sha('docs/realism/areas/osu-existing-ownership.json'),'74e42e5376a51374e42fc7f7d58e187732dd66c5c12557ee28efabe6c4963602');assert.equal(owners[1275502118],undefined);assert.equal(owners[1202583866],undefined);
 assert.equal(native.ways.filter(w=>w.tags.barrier).length,0);assert.equal(native.barrierNodes.length,0);assert.equal(native.activated,false);assert.ok(native.ways.filter(w=>w.tags.highway).length>=11);
 for(const w of native.ways.filter(w=>w.tags.highway)){assert.equal(w.tags.width,undefined);assert.ok(w.coordinates.length>=2);}
 assert.deepEqual(site.safety.conflicts,[]);assert.equal(site.safety.sourceRoadsTranslatedClippedOrNarrowed,false);assert.equal(CITY_LANDMARKS.filter(s=>s.id===site.id).length,1);
});
test('cheap authored wall retains exact geometry through existing preparation transfer, with no duplicate distant payload or detail loss',()=>{
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json'));assert.equal(manifest.static[site.id],undefined);const original=createLiberiaWave(site).group,{snapshot}=packStaticModel(original),copy=unpackStaticModel(snapshot).group;
 try{assert.deepEqual(modelCost(copy),{vertices:186,draws:1});for(const key of['position','color','normal'])assert.deepEqual(copy.children[0].geometry.attributes[key].array,original.children[0].geometry.attributes[key].array);assert.deepEqual(copy.children[0].geometry.index.array,original.children[0].geometry.index.array);for(const p of site.panels){assert.equal(ray(copy,p,p.openingU,site.openingCentreHeight).length,0);assert.ok(ray(copy,p,p.openingU+site.barOffset/p.length,site.openingCentreHeight).length);}}finally{disposeScene(original);disposeScene(copy);}
 assert.ok(Object.values(manifest.static).concat(Object.values(manifest.humans)).reduce((n,e)=>n+e.compressedBytes,0)<6500000);
});
test('frontage ledger records a partial non-native wall component without raising completed building, road or property counts',()=>{
 const s=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json')),row=s.nonNativeAuthoredComponents.find(c=>c.id===site.id);
 assert.ok(row);assert.equal(row.countsAsNativeProperty,false);assert.equal(row.wholeBoundaryConstructed,false);assert.equal(row.currentAppearanceAccepted,false);assertPartialAuthoredAccounting(s);assert.equal(s.counts.separateAuthoredEstimateRoads,2);
 for(const id of[1202583866,1275502118])assert.ok(s.candidateSourceReviewHolds.some(h=>h.sourceId===id));
});
