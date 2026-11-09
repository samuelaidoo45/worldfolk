import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {frontageSignMap} from '../public/game/civic-west-office.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import{createHash}from'node:crypto';
import * as T from '../public/game/three.module.js';
import{VALCO_SUPERMARKET_MAIN as main}from'../public/game/valco-supermarket-main-data.js';import{CIVIC_SITES,CIVIC_BUILDINGS,civicColliders,civicLocal}from'../public/game/independence-neighbourhood-data.js';
import{createBuildingPhysics}from'../public/game/building-physics.js';import{createCityLandmark}from'../public/game/city-landmarks.js';import{disposeScene}from'../public/game/render-utils.js';import{floorHeight,validatedElevation}from'../public/game/precinct-navigation.js';import{offsetMetres,distanceMetres}from'../public/game/motion.js';import{areaInside}from'../public/game/mahama-neighbourhood-data.js';import{decodeLodGeometry}from'../public/game/lod-assets.js';
const read=f=>JSON.parse(fs.readFileSync(f)),site=CIVIC_SITES.find(s=>s.zone==='west-south'),porch=main.porch,context=read('tests/fixtures/independence-neighbourhood-context.json');
const centre=r=>r.slice(0,-1).reduce((p,q)=>p.map((v,k)=>v+q[k]/(r.length-1)),[0,0]);
function physics(){return createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});}
function packed(){const f='public/game/assets/lods/'+site.id,header=read(f+'.json'),bytes=fs.readFileSync(f+'.bin'),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),group=new T.Group();for(const item of header.meshes)group.add(new T.Mesh(decodeLodGeometry(item.geometry,buffer),new T.MeshBasicMaterial({side:item.material.side})));return group;}
test('selected historical porch preserves raw native ownership and pins its construction inputs',()=>{
 const review=read('docs/realism/valco-supermarket-main-runtime-review.json');for(const[f,sha]of Object.entries(review.inputs))assert.equal(createHash('sha256').update(fs.readFileSync(f)).digest('hex'),sha,f);
 for(const n of main.rawNativeRecords){const b=CIVIC_BUILDINGS.find(b=>b.id===n.id);assert.deepEqual(b.rings,n.rings);assert.equal(b.sourceWallHeight,n.sourceHeightMetres);const clips=civicColliders(site).filter(c=>c.nativeSourceId===n.id);assert.deepEqual(clips.map(c=>c.rings),main.nativeCollisionParts[n.id]);}
 assert.equal(porch.selectedHypothesis,'visible-edge-as-wall-attachment');assert.equal(porch.currentAppearanceAccepted,false);assert.equal(porch.publicAdmissionGranted,false);assert.equal(main.wholePropertyAccepted,false);
 const prep=read('.cache/city-valco-main-porch/prepared.json');assert.ok(prep.registeredSupports.slice(0,3).every(c=>c.independentThirdRay&&c.maxResidualMetres<.15));assert.match(prep.registeredSupports[3].correspondenceStatus,/unresolved/);
 for(const spec of [...porch.steps,...porch.posts,porch.canopy])assert.equal(civicColliders(site).filter(c=>c.id===spec.id).length,1);
});
test('the actual pedestrian climbs and descends six rises with shared validated elevations and no buried body wall',()=>{
 const p=physics(),first=porch.steps.at(-1),start=offsetMetres(first.position,porch.normal[0]*.55,porch.normal[1]*.55),route=[...porch.steps].reverse().map(s=>s.position).concat(porch.steps.slice(1).map(s=>s.position),[start]);let position=start,height=0;
 for(const target of route){p.refresh(position,true);const old=position,prior=height,result=p.moveWalker(position,target,height);assert.equal(result.blocked,false,JSON.stringify({target,result}));assert.ok(distanceMetres(result.position,target)<.003);position=result.position;height=result.elevation;assert.equal(validatedElevation(old,position,prior,height),height);assert.equal(p.collision(position,.28,height),null);}
 assert.equal(height,0);assert.equal(validatedElevation(start,start,0,.9),null);for(const post of porch.posts){p.refresh(post.position,true);assert.equal(p.collision(post.position,.01,.9)?.id,post.id);assert.ok(porch.steps.some(s=>areaInside(post.position,s.rings)&&s.elevation===post.minHeight));}
 const [A,B]=porch.edge,mid=A.map((v,k)=>(v+B[k])/2),inside=offsetMetres(mid,-porch.normal[0]*.7,-porch.normal[1]*.7);p.refresh(inside,true);assert.ok(p.collision(inside,.01,.9),'glazed private room stays closed');
});
test('localized old ground saves recover at every tread and both ends of the wide landing, without granting unrelated heights',()=>{
 for(const step of porch.steps)for(const pos of [step.position,step.position.map((v,k)=>v+(step.rings[0][0][k]-step.position[k])*.8)]){assert.equal(floorHeight(pos,0),step.elevation);assert.equal(validatedElevation(pos,pos,0,step.elevation),step.elevation);assert.equal(validatedElevation(pos,pos,0,step.elevation,true),null);assert.equal(floorHeight(pos,3),null);}
});
test('near and shipped treads canopy and capped roof match shared physical surfaces',()=>{
 const near=createCityLandmark(site).group,far=packed();try{for(const group of [near,far]){group.updateMatrixWorld(true);for(const step of porch.steps){const[x,z]=civicLocal(site,step.position),hits=new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0),0,2).intersectObject(group,true);assert.ok(hits.length);assert.ok(Math.abs(hits[0].point.y-step.elevation)<.002);}
 for(const post of porch.posts){const[x,z]=civicLocal(site,post.position),hit=new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0),0,3).intersectObject(group,true)[0];assert.ok(hit&&hit.point.y>=post.height-.002&&hit.point.y<3.2);}
 }}finally{disposeScene(near);disposeScene(far);}
});

test('the entrance header reads along the facade without mirroring and preserves every original atlas pixel',()=>{
 const group=createCityLandmark(site).group;try{group.updateMatrixWorld(true);const[A,B]=porch.edge.map(p=>civicLocal(site,p)),dx=B[0]-A[0],dz=B[1]-A[1],len=Math.hypot(dx,dz),normal=new T.Vector3(-dz/len,0,dx/len),hits=[];
 for(const u of [.25,.75]){const p=new T.Vector3(A[0]+dx*u,3.25,A[1]+dz*u).addScaledVector(normal,.08),hit=new T.Raycaster(p,normal.clone().negate(),0,.09).intersectObject(group,true)[0];assert.ok(hit?.uv);hits.push(hit);assert.ok(hit.uv.y>.8&&hit.uv.y<1);}
 assert.ok(hits[0].uv.x<hits[1].uv.x,'left to right original lettering UVs');const texture=hits[0].object.material.map,base=frontageSignMap();assert.equal(texture.image.height,112);assert.deepEqual(texture.image.data.slice(0,base.image.data.length),base.image.data);assert.notEqual(texture,base);assert.equal(base.image.height,64);
 }finally{disposeScene(group);}
});

test('near concrete tread shading uses a local atlas copy without changing geometry or distant material policy',()=>{
 const near=createCityLandmark(site).group,medium=createCivicNeighbourhood(site,{detail:'medium'}).group;try{let map=null;near.traverse(o=>{if(o.material?.map?.userData.civicPorchStairShading)map=o.material.map;});assert.ok(map);assert.equal(map.image.width,1024);assert.equal(map.image.height,256);medium.traverse(o=>assert.notEqual(o.material?.map?.userData.civicPorchStairShading,true));
 const sample=(x,y)=>Array.from(map.image.data.slice((y*1024+x)*4,(y*1024+x)*4+4));assert.deepEqual(sample(56,64),[255,255,255,255]);assert.deepEqual(sample(56,127),[255,255,255,255]);assert.deepEqual(sample(56,96),[211,211,211,255]);assert.deepEqual(sample(922,115),[255,255,255,255]);
 }finally{disposeScene(near);disposeScene(medium);}
});
