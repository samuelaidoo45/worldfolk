import {assertPartialAuthoredAccounting} from './helpers/civic-frontage-accounting.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {LIBERIA_COVER as site} from '../public/game/liberia-kerb-cover-data.js';
import {createLiberiaCover} from '../public/game/liberia-kerb-cover.js';
import {CITY_LANDMARKS,createCityLandmark,landmarkColliders} from '../public/game/city-landmarks.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {offsetMetres} from '../public/game/motion.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {packStaticModel,unpackStaticModel} from '../public/game/static-model-transfer.js';
const source=JSON.parse(fs.readFileSync('docs/realism/liberia-kerb-cover-perimeter-source.json')),report=JSON.parse(fs.readFileSync('docs/realism/liberia-kerb-cover-perimeter-review.json')),sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('four registered cover corners retain three distinct historical camera origins and unresolved datum',()=>{
 for(const[p,h]of Object.entries(report.inputSha256))if(!p.startsWith('.cache/'))assert.equal(sha(p),h,p);
 assert.equal(new Set(source.cameras.map(c=>c.pano)).size,3);assert.equal(report.frames.length,3);assert.ok(report.frames.every(f=>f.frameMatches));assert.equal(site.reviewed,'2026-11-03');
 for(const c of source.cameras){assert.equal(c.captureMonth,'2024-09');for(const k of ['captureDate','publicationDate','uploadDate'])assert.equal(c[k],null);}
 assert.deepEqual(site.corners,source.cornerOrder.map(id=>report.controls[id].position));for(const c of Object.values(report.controls)){assert.equal(c.independentThirdRay,true);assert.ok(c.maxHorizontalResidualMetres<=.2);assert.ok(c.relativeHeightSpreadMetres<=.25);assert.equal(c.groundHeightAssigned,null);}
 assert.ok(report.rootExposureReview.maxHeightSpreadMetres>report.rootExposureReview.priorHeightSpreadGateMetres);assert.equal(report.rootExposureReview.status,'datum-review-required-not-tuned-or-loosened');
 assert.equal(site.physicalLevelMeasured,false);assert.equal(site.currentAppearanceAccepted,false);assert.equal(site.wholeCoverAccepted,false);assert.equal(site.throughOpeningInferred,false);assert.equal(site.drainNetworkConnectionKnown,false);assert.deepEqual(site.sourceIds,[]);
});
test('complete bounded cover has upward visible triangles and one shared-material draw on grade zero',()=>{
 const a=createCityLandmark(site),b=createLiberiaCover(site);try{assert.deepEqual(modelCost(a.group),{vertices:54,draws:1});assert.equal(a.update,undefined);assert.equal(CITY_LANDMARKS.filter(s=>s.id===site.id).length,1);const mesh=a.group.children[0],m=mesh.material;assert.equal(m.map,b.group.children[0].material.map);assert.equal(m.polygonOffset,true);assert.equal(m.polygonOffsetFactor,-2);assert.equal(m.vertexColors,true);assert.equal(mesh.castShadow,false);assert.ok(!a.group.children.some(c=>c.isLight));
 const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++)assert.equal(p.getY(i),0);for(let i=0;i<p.count;i+=3){const v=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,i+j));assert.ok(v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).y>0);}
 mesh.updateMatrixWorld(true);assert.ok(new T.Raycaster(new T.Vector3(0,1,0),new T.Vector3(0,-1,0),0,2).intersectObject(mesh).length);assert.equal(new T.Raycaster(new T.Vector3(1,1,1),new T.Vector3(0,-1,0),0,2).intersectObject(mesh).length,0);assert.ok(site.areaMetres2>.4&&site.areaMetres2<.5);
 }finally{disposeScene(a.group);disposeScene(b.group);}
});
test('worker transfer retains exact full contour, joint colours, PBR bindings and anti-flicker state',()=>{
 const a=createLiberiaCover(site).group,{snapshot}=packStaticModel(a),result=unpackStaticModel(snapshot),b=result.group;try{assert.equal(result.update,undefined);assert.deepEqual(modelCost(a),modelCost(b));const x=a.children[0],y=b.children[0];for(const k of Object.keys(x.geometry.attributes))assert.deepEqual(x.geometry.attributes[k].array,y.geometry.attributes[k].array);assert.equal(y.geometry.index,null);for(const k of ['polygonOffset','polygonOffsetFactor','polygonOffsetUnits','roughness','side','vertexColors'])assert.equal(y.material[k],x.material[k],k);for(const k of ['map','normalMap','roughnessMap'])assert.equal(y.material[k],x.material[k],k);assert.equal(y.material.userData.nativeContourTopology,true);
 }finally{disposeScene(a);disposeScene(b);}
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json'));assert.equal(manifest.static[site.id],undefined);
});
test('walking and vehicle datum stay unchanged with no invisible obstacle or invented raised floor',()=>{
 assert.equal(landmarkColliders(site.position).filter(c=>c.id?.includes(site.id)).length,0);const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});physics.refresh(site.position,true);assert.equal(physics.collision(site.position,.28,0),null);const from=offsetMetres(site.position,0,-.8),to=offsetMetres(site.position,0,.8);assert.equal(physics.move(from,to,.28,0).blocked,false);assert.deepEqual(precinctFloors(site.position),[0]);assert.equal(validatedElevation(from,to,0,0),0);assert.equal(validatedElevation(from,to,0,1),null);assert.equal(validatedElevation(from,to,0,-1),null);assert.equal(site.groundHeight,0);assert.ok(site.safety.minNominalRoadClearanceMetres>.25);assert.equal(site.safety.roadGeometryChanged,false);assert.equal(site.safety.demActivated,false);
 assert.equal(sha('docs/realism/areas/osu-existing-ownership.json'),'74e42e5376a51374e42fc7f7d58e187732dd66c5c12557ee28efabe6c4963602');
});
test('the ledger keeps the tiny authored component separate from native properties and supersedes only the centre study',()=>{
 const survey=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json')),row=survey.nonNativeAuthoredComponents.find(c=>c.id===site.id);assert.ok(row);assert.equal(row.countsAsNativeProperty,false);assert.equal(row.currentAppearanceAccepted,false);assertPartialAuthoredAccounting(survey);assert.equal(survey.counts.separateAuthoredEstimateRoads,2);assert.equal(survey.nonNativePreparedComponents.find(c=>c.id==='osu-liberia-tree-kerb-cover-study')?.status,'historical-centre-study-superseded-by-three-view-perimeter');
});

test('the complete adjoining construction retains the unchanged vertex and packed-resource gates',async()=>{
 const modules=await Promise.all(['liberia-verge-tree-data','liberia-wave-data','trade-west-north-data','starlets-l-annex-data','independence-neighbourhood-data','castle-asomdwe-data','lands-frontage-data','ministries-courtyard-data','starlets-south-data','trade-drive-small-annex-data','trade-drive-rows-data','trade-west-carport-data','trade-west-properties-data','trade-red-gate-data'].map(p=>import('../public/game/'+p+'.js')));
 const [tree,wave,north,annex,civic,coast,lands,ministries,south,small,rows,carport,west,gate]=modules,sites=[site,tree.LIBERIA_TREE,wave.LIBERIA_WAVE,...north.WEST_NORTH_SITES,annex.STARLETS_L_ANNEX,...civic.CIVIC_SITES,...coast.CASTLE_SITES,lands.LANDS_FRONTAGE,ministries.MINISTRIES_COURTYARD,south.STARLETS_SOUTH,small.TRADE_ANNEX,...rows.TRADE_ROW_SITES,carport.TRADE_CARPORT,...west.TRADE_WEST_SITES,gate.TRADE_RED_GATE];let vertices=0;for(const s of sites){const m=createCityLandmark(s);try{vertices+=modelCost(m.group).vertices;}finally{disposeScene(m.group);}}assert.ok(vertices<500000,'cover must fit with all adjoining authored construction');const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json'));assert.ok([...Object.values(manifest.static),...Object.values(manifest.humans)].reduce((n,e)=>n+e.compressedBytes,0)<6500000);
});
