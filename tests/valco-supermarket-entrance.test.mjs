import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {VALCO_SUPERMARKET_ENTRANCE as entrance} from '../public/game/valco-supermarket-entrance-data.js';
import {CIVIC_SITES,CIVIC_BUILDINGS,civicLocal,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {createCityLandmark} from '../public/game/city-landmarks.js';
import {disposeScene} from '../public/game/render-utils.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {floorHeight,validatedElevation,moveOnPrecinct} from '../public/game/precinct-navigation.js';
import {offsetMetres,distanceMetres} from '../public/game/motion.js';
const json=f=>JSON.parse(fs.readFileSync(f)),site=CIVIC_SITES.find(s=>s.zone==='west-south');
const context=json('tests/fixtures/independence-neighbourhood-context.json');
const centre=ring=>ring.slice(0,-1).reduce((p,q)=>p.map((v,k)=>v+q[k]/(ring.length-1)),[0,0]);
function packed(){const file='public/game/assets/lods/'+site.id,header=json(file+'.json'),bytes=fs.readFileSync(file+'.bin'),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),group=new T.Group();for(const item of header.meshes)group.add(new T.Mesh(decodeLodGeometry(item.geometry,buffer),new T.MeshBasicMaterial({side:item.material.side})));return group;}
test('white entrance is bound to the native annex, with dated controls and full supermarket held',()=>{
 const b=CIVIC_BUILDINGS.find(b=>b.id===entrance.sourceId);assert.deepEqual(b.rings,entrance.rings);assert.equal(b.wallHeight,entrance.wallHeightEstimated);assert.equal(b.sourceWallHeight,4.5);assert.match(b.identityStatus,/entrance-annex/);
 const source=json('docs/realism/valco-supermarket-entrance-source.json'),review=json('docs/realism/valco-supermarket-entrance-review.json');
 for(const[file,sha]of Object.entries(review.inputs))assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),sha,file);
 assert.ok(source.captures.every(c=>c.captureMonth==='2024-08'&&c.uploadDate===null&&c.publicationDate===null));assert.ok(review.cornerOffsetMetres<1.5);assert.equal(review.cornerFit.absoluteAccuracyMetres,null);assert.equal(review.stepsOutsideAllNativeSolids,true);
 assert.equal(entrance.currentAppearanceAccepted,false);assert.equal(entrance.wholePropertyAccepted,false);assert.equal(entrance.publicAdmissionGranted,false);
});
test('rendered treads and awning agree with shared floors and collision in near and packed models',()=>{
 const near=createCityLandmark(site).group,far=packed();
 try{for(const group of[near,far]){group.updateMatrixWorld(true);
  for(const step of entrance.steps){const[x,z]=civicLocal(site,step.position);const hit=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0),0,1).intersectObject(group,true)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-step.elevation)<.001);assert.equal(floorHeight(step.position,step.elevation),step.elevation);}
  for(const post of entrance.posts){const[x,z]=civicLocal(site,centre(post.rings[0]));const hit=new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0),0,1).intersectObject(group,true)[0];assert.ok(hit);assert.ok(hit.point.y>=post.height-.001&&hit.point.y<=entrance.awning.backHeight+.001);}
  const at=entrance.steps[1].position,[x,z]=civicLocal(site,at),roof=new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0),0,1).intersectObject(group,true)[0];assert.ok(roof&&roof.point.y>=entrance.roof.minHeight&&roof.point.y<=entrance.roof.height+.001);
 }}finally{disposeScene(near);disposeScene(far);}
 const ids=civicColliders(site).map(c=>c.id);for(const spec of [...entrance.steps,...entrance.posts,entrance.roof])assert.equal(ids.filter(id=>id===spec.id).length,1);
});
test('a pedestrian climbs and descends all three rises while closed native admission and canopy posts remain solid',()=>{
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const first=entrance.steps[0],start=offsetMetres(first.position,entrance.normal[0]*.35,entrance.normal[1]*.35),route=[...entrance.steps.map(s=>s.position),...entrance.steps.slice(0,-1).reverse().map(s=>s.position),start];
 let position=start,height=0;
 for(const target of route){p.refresh(position,true);const old=position,prior=height,result=p.moveWalker(position,target,height);assert.equal(result.blocked,false);assert.ok(distanceMetres(result.position,target)<.002);position=result.position;height=result.elevation;assert.equal(validatedElevation(old,position,prior,height),height);assert.equal(p.collision(position,.28,height),null);}
 assert.equal(height,0);assert.equal(validatedElevation(start,start,0,.54),null);
 for(const post of entrance.posts){const pos=centre(post.rings[0]);p.refresh(pos,true);assert.equal(p.collision(pos,.01,0)?.id,post.id);}
 const inside=centre(entrance.rings[0]);p.refresh(inside,true);assert.equal(p.collision(inside,.01,.54)?.id,'civic:'+entrance.sourceId);
});

test('old ground-level saves inside the new entrance recover only their matching tread',()=>{
 for(const step of entrance.steps){assert.equal(floorHeight(step.position,0),step.elevation);assert.equal(validatedElevation(step.position,step.position,0,step.elevation),step.elevation);assert.equal(validatedElevation(step.position,step.position,0,step.elevation,true),null);}
 const outside=offsetMetres(entrance.steps[0].position,entrance.normal[0],entrance.normal[1]);assert.equal(floorHeight(outside,0),0);assert.equal(validatedElevation(outside,outside,0,.54),null);
 assert.equal(floorHeight(entrance.steps.at(-1).position,3),null,'unrelated stored heights do not receive this recovery');
});
