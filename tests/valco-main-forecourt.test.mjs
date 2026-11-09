import {distanceMetres} from '../public/game/motion.js';
import {persistentPrecinctActivity,restoredPrecinctActivity} from '../public/game/persistent-precinct-activity.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import{createHash}from'node:crypto';import pc from'polygon-clipping';
import * as T from '../public/game/three.module.js';
import{VALCO_MAIN_FORECOURT as f}from'../public/game/valco-main-forecourt-data.js';
import{VALCO_SUPERMARKET_MAIN as main}from'../public/game/valco-supermarket-main-data.js';
import{VALCO_PWD_LINK as link}from'../public/game/valco-pwd-link-data.js';
import{CIVIC_SITES,civicLocal}from'../public/game/independence-neighbourhood-data.js';
import{createCivicNeighbourhood}from'../public/game/independence-neighbourhood.js';
import{createCityLandmark}from'../public/game/city-landmarks.js';
import{createBuildingPhysics}from'../public/game/building-physics.js';
import{validatedElevation,floorHeight}from'../public/game/precinct-navigation.js';
import{decodeLodGeometry}from'../public/game/lod-assets.js';import{disposeScene}from'../public/game/render-utils.js';
const site=CIVIC_SITES.find(s=>s.zone==='west-south'),read=f=>JSON.parse(fs.readFileSync(f)),mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t),centre=f.rings[0].slice(0,-1).reduce((p,q)=>p.map((v,k)=>v+q[k]/4),[0,0]);
function packed(){const path='public/game/assets/lods/'+site.id,h=read(path+'.json'),b=fs.readFileSync(path+'.bin'),buffer=b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),g=new T.Group();for(const m of h.meshes)g.add(new T.Mesh(decodeLodGeometry(m.geometry,buffer),new T.MeshBasicMaterial({side:m.material.side})));return g;}
test('paving pins dated source frames and labels the selected inner scope rather than claiming a surveyed outer edge',()=>{
 const review=read('docs/realism/valco-main-forecourt-review.json'),source=read(review.sourceFile);for(const[file,sha]of Object.entries(review.inputs))assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),sha,file);
 const manifest=read('public/game/assets/lods/manifest.json');assert.equal(manifest.sourceFiles['public/game/valco-main-forecourt-data.js'],createHash('sha256').update(fs.readFileSync('public/game/valco-main-forecourt-data.js')).digest('hex'));
 assert.deepEqual(source.captures.map(c=>c.captureMonth),['2018-11','2024-08']);assert.ok(source.captures.every(c=>c.publicationDate===null&&c.uploadDate===null&&/Reference|reference|Research/.test(c.rights)));
 assert.equal(source.currentReferenceSearch.pwdArticle.imageCaptureDate,null);assert.match(source.currentReferenceSearch.pwdArticle.imageInspection,/not visually inspected/);
 assert.equal(f.physicalOuterBoundaryVerified,false);assert.equal(f.currentAppearanceAccepted,false);assert.equal(f.publicAdmissionGranted,false);assert.ok(f.areaMetres2>112&&f.areaMetres2<114);assert.equal(f.rings[0].length,5);
});
test('new paving and retained older ground never overlap and the existing stair/body boundaries stay clear',()=>{
 for(const s of link.surfaces)assert.deepEqual(pc.intersection(f.rings,s.rings),[]);
 assert.deepEqual(pc.intersection(f.rings,main.bodyRings),[]);for(const s of main.porch.steps)assert.deepEqual(pc.intersection(f.rings,s.rings),[]);
 const audit=read('docs/realism/valco-pwd-link-review.json');assert.ok(audit.mainShopForecourt.replacedHistoricalGroundAreaMetres2>2.6&&audit.mainShopForecourt.replacedHistoricalGroundAreaMetres2<2.7);
});
test('the approach remains ground level and connects to the authoritative first rise without a new collision boundary',()=>{
 const context=read('tests/fixtures/independence-neighbourhood-context.json'),p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const start=mix(f.rings[0][2],f.rings[0][3],.5),end=main.porch.steps.at(-1).position;let position=start,height=0;
 for(let i=1;i<=40;i++){const target=mix(start,end,i/40);p.refresh(position,true);const next=p.moveWalker(position,target,height);assert.equal(next.blocked,false);assert.equal(validatedElevation(position,next.position,height,next.elevation),next.elevation);position=next.position;height=next.elevation;}
 assert.equal(height,.15);assert.equal(floorHeight(centre,0),0);assert.equal(f.gameplayFloorMetres,0);
});
test('near paving preserves every prior paint texel outside the existing stair slot and far policy stays texture free',()=>{
 const near=createCityLandmark(site).group,medium=createCivicNeighbourhood(site,{detail:'medium'}).group;try{let nearMap,base;near.traverse(o=>{if(o.material?.map?.userData.civicForecourtPaving)nearMap=o.material.map;});medium.traverse(o=>{if(o.material?.map?.name==='worldfolk-starlets-street-atlas')base=o.material.map;});assert.ok(nearMap&&base);assert.equal(nearMap.image.height,256);assert.equal(nearMap.repeat.y,.5);assert.equal(base.image.height,128);const expected=base.image.data.slice();for(let y=64;y<128;y++)for(let x=48;x<64;x++){const tone=y<67||y>124?255:211;expected.set([tone,tone,tone,255],(y*1024+x)*4);}assert.deepEqual(nearMap.image.data.slice(0,expected.length),expected);
 const pixel=(x,y)=>nearMap.image.data[(y*1024+x)*4];assert.notEqual(pixel(1,129),pixel(0,128));
 }finally{disposeScene(near);disposeScene(medium);}
});
test('actual near and shipped paving planes agree with the unchanged floor datum and do not obscure the steps',()=>{
 const near=createCityLandmark(site).group,far=packed();try{for(const group of[near,far]){group.updateMatrixWorld(true);for(const t of[.2,.5,.8]){const pos=mix(mix(f.rings[0][0],f.rings[0][1],t),mix(f.rings[0][3],f.rings[0][2],t),.5),[x,z]=civicLocal(site,pos),hit=new T.Raycaster(new T.Vector3(x,.5,z),new T.Vector3(0,-1,0),0,.51).intersectObject(group,true)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-f.visualOffsetMetres)<.0001);}}
 }finally{disposeScene(near);disposeScene(far);}
});

test('forecourt photo pose has a clear connected approach, shared floor and stable saved identity without private admission',()=>{
 const activity=persistentPrecinctActivity('valco-main-shop-frontage-photo');const {heading,...catalogue}=activity;assert.deepEqual(catalogue,f.activity);assert.ok(Number.isFinite(heading));assert.equal(activity.kind,'photo');assert.equal(activity.elevation,0);assert.match(activity.text,/does not provide admission/);
 const context=read('tests/fixtures/independence-neighbourhood-context.json'),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});let position=f.approach,height=0;
 for(const destination of [activity.position,f.approach]){const start=position;for(let i=1;i<=20;i++){const target=mix(start,destination,i/20);physics.refresh(position,true);const next=physics.moveWalker(position,target,height);assert.equal(next.blocked,false);assert.equal(validatedElevation(position,next.position,height,next.elevation),0);position=next.position;height=next.elevation;}}
 assert.ok(distanceMetres(position,f.approach)<.000001);assert.equal(restoredPrecinctActivity({id:activity.id,startedAt:1},activity.position,0)?.id,activity.id);assert.equal(restoredPrecinctActivity({id:activity.id,startedAt:1},activity.position,.2),null);
});
