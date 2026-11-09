import {assertPartialAuthoredAccounting} from './helpers/civic-frontage-accounting.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {LIBERIA_TREE as site,liberiaTreeColliders} from '../public/game/liberia-verge-tree-data.js';
import {createLiberiaTree} from '../public/game/liberia-verge-tree.js';
import {CITY_LANDMARKS,createCityLandmark,landmarkColliders} from '../public/game/city-landmarks.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {offsetMetres} from '../public/game/motion.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {packStaticModel,unpackStaticModel} from '../public/game/static-model-transfer.js';
const source=JSON.parse(fs.readFileSync('docs/realism/liberia-verge-tree-source.json')),sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('the single tree keeps the four separate historical viewpoints and conditional native-free identity',()=>{
 for(const[p,h]of Object.entries(site.inputSha256))assert.equal(sha(p),h,p);
 assert.equal(new Set(source.cameras.map(c=>c.pano)).size,4);assert.deepEqual(site.position,source.control.position);for(const c of source.cameras){assert.equal(c.captureMonth,'2024-09');for(const key of['captureDate','publicationDate','uploadDate'])assert.equal(c[key],null);}
 assert.equal(site.groundHeight,0);assert.equal(site.groundDatumMeasured,false);assert.deepEqual(site.sourceIds,[]);assert.equal(site.nativeTreeId,null);assert.equal(site.speciesIdentified,false);assert.equal(site.currentAppearanceAccepted,false);assert.equal(site.wholeVergeAccepted,false);
 assert.equal(CITY_LANDMARKS.filter(s=>s.id===site.id).length,1);assert.equal(sha('docs/realism/areas/osu-existing-ownership.json'),'74e42e5376a51374e42fc7f7d58e187732dd66c5c12557ee28efabe6c4963602');
});
test('layered compact crown, narrow pale stem and root flare use two bounded meshes and the existing shared atlas',()=>{
 const a=createCityLandmark(site),b=createLiberiaTree(site);try{
 assert.equal(a.update,undefined);assert.deepEqual(modelCost(a.group),{vertices:1648,draws:2});assert.equal(site.crowns.length,7);assert.ok(site.crowns.every((c,i)=>!i||c.center[1]>site.crowns[i-1].center[1]));
 const[wood,crown]=a.group.children;assert.ok(wood.material.color.equals(new T.Color(site.woodColour)));assert.equal(wood.material.map,null);assert.equal(crown.material.map,b.group.children[1].material.map);assert.equal(crown.material.map.userData.shared,true);assert.equal(crown.material.alphaTest,.45);assert.equal(crown.material.transparent,false);assert.equal(crown.material.side,T.DoubleSide);
 for(const mesh of a.group.children){assert.equal(mesh.castShadow,false);for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));mesh.geometry.computeBoundingBox();assert.ok(mesh.geometry.boundingBox.min.y>=-site.rootEmbedAllowanceMetres);assert.ok(mesh.geometry.boundingBox.max.y<=7.6);assert.ok(mesh.geometry.boundingBox.min.x>=-site.width/2&&mesh.geometry.boundingBox.max.x<=site.width/2);assert.ok(mesh.geometry.boundingBox.min.z>=-site.depth/2&&mesh.geometry.boundingBox.max.z<=site.depth/2);}
 wood.updateMatrixWorld(true);assert.ok(new T.Raycaster(new T.Vector3(1,.5,0),new T.Vector3(-1,0,0),0,2).intersectObject(wood).length,'visible shaft is solid geometry');
 const image=crown.material.map.image,[u,v,U,V]=[384/1024,64/128,448/1024,1],alphas=[];for(let y=Math.ceil(v*image.height);y<Math.floor(V*image.height);y++)for(let x=Math.ceil(u*image.width);x<Math.floor(U*image.width);x++)alphas.push(image.data[(y*image.width+x)*4+3]);assert.ok(alphas.includes(0)&&alphas.includes(255),'leaf silhouettes retain real transparent gaps');
 }finally{disposeScene(a.group);disposeScene(b.group);}
});
test('only height-banded visible wood collides; the public route and space beneath the crown remain walkable on shared ground',()=>{
 const colliders=liberiaTreeColliders();assert.equal(colliders,liberiaTreeColliders());assert.equal(colliders.length,23);assert.ok(colliders.every(c=>c.noDoor&&c.height>c.minHeight&&c.height-c.minHeight<=.751));assert.deepEqual(landmarkColliders(site.position).filter(c=>c.id.startsWith('civic-plant:'+site.id+':')),colliders);
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});physics.refresh(site.position,true);assert.ok(physics.collision(site.position,.28,0));const from=offsetMetres(site.position,-1,0),to=offsetMetres(site.position,1,0);assert.equal(physics.move(from,to,.28,0).blocked,true);
 const clearA=offsetMetres(site.position,1.5,-1),clearB=offsetMetres(site.position,1.5,1);assert.equal(physics.collision(clearA,.28,0),null);assert.equal(physics.collision(clearB,.28,0),null);assert.equal(physics.move(clearA,clearB,.28,0).blocked,false);assert.equal(validatedElevation(clearA,clearB,0,0),0);assert.deepEqual(precinctFloors(site.position),[0]);assert.equal(validatedElevation(site.position,site.position,0,7.5),null);
 assert.ok(site.safety.stemClearanceMetres>3);assert.equal(site.safety.sourceRoadGeometryChanged,false);assert.equal(site.safety.demActivated,false);
});
test('static preparation preserves all branches, crown alpha and exact triangles without another packed model or callback',()=>{
 const original=createLiberiaTree(site).group,{snapshot}=packStaticModel(original),copy=unpackStaticModel(snapshot).group;try{
 assert.deepEqual(modelCost(copy),modelCost(original));for(let i=0;i<2;i++){const a=original.children[i],b=copy.children[i];for(const key of Object.keys(a.geometry.attributes))assert.deepEqual(b.geometry.attributes[key].array,a.geometry.attributes[key].array);assert.deepEqual(b.geometry.index.array,a.geometry.index.array);}assert.equal(copy.children[1].material.alphaTest,.45);assert.deepEqual(copy.children[1].material.map.image.data,original.children[1].material.map.image.data);
 }finally{disposeScene(original);disposeScene(copy);}
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json'));assert.equal(manifest.static[site.id],undefined);assert.ok(Object.values(manifest.static).concat(Object.values(manifest.humans)).reduce((n,e)=>n+e.compressedBytes,0)<6500000);
});
test('the construction ledger counts one non-native tree, keeping native property, road and full-verge acceptance separate',()=>{
 const survey=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json')),row=survey.nonNativeAuthoredComponents.find(c=>c.id===site.id);assert.ok(row);assert.equal(row.kind,'single-pruned-verge-tree');assert.equal(row.countsAsNativeProperty,false);assert.equal(row.wholeVergeAccepted,false);assertPartialAuthoredAccounting(survey);assert.equal(survey.counts.separateAuthoredEstimateRoads,2);for(const id of[1202583866,1275502118])assert.ok(survey.candidateSourceReviewHolds.some(h=>h.sourceId===id));
});
