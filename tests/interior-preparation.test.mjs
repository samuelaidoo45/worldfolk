import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/game/three.module.js';
import {createInteriorPreparation} from '../public/game/interior-preparation.js';
import {attachInteriorEntry} from '../public/game/interior-entry.js';

function setup(){
 let time=0,ready=false,uniforms=0,draws=0,compiles=0,uploads=0,closed=0;
 const properties=new WeakMap(),health={generation:0,error:false,dispose(){}},scene=new T.Scene(),camera=new T.PerspectiveCamera();
 const texture=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);const material=new T.MeshStandardMaterial({map:texture});scene.add(new T.Mesh(new T.BoxGeometry(),material));
 const renderer={shadowMap:{enabled:false},properties:{get(m){if(!properties.has(m))properties.set(m,{});return properties.get(m)}},compile(view,actualCamera,target){assert.equal(actualCamera,camera);assert.equal(target,scene);assert.equal(view.parent,null);compiles++;time+=3;const program={isReady:()=>ready,getUniforms(){uniforms++;time+=2}};properties.set(view.material,{currentProgram:program,programs:new Map([[0,program]])});return new Set([view.material])},initTexture(t){assert.equal(t,texture);uploads++;time+=1},render(){draws++;time+=4},dispose(){closed++}};
 const prepare=createInteriorPreparation(renderer,health,{now:()=>time});
 return {scene,camera,renderer,health,prepare,material,setReady:v=>ready=v,counts:()=>({uniforms,draws,compiles,uploads,closed})};
}
test('textures, shader submission and readiness finalization occupy separate cancellable pumps',()=>{
 const f=setup(),children=[...f.scene.children];
 f.prepare.pump(f.scene,f.camera,0);assert.deepEqual(f.counts(),{uniforms:0,draws:0,compiles:0,uploads:0,closed:0});
 f.prepare.pump(f.scene,f.camera,0);assert.equal(f.counts().uploads,1);assert.equal(f.counts().compiles,0);
 f.prepare.pump(f.scene,f.camera,0);assert.equal(f.counts().compiles,1);assert.equal(f.counts().uniforms,0);
 for(let i=0;i<100;i++)f.prepare.pump(f.scene,f.camera,0);assert.equal(f.counts().uniforms,0,'pending shaders never force uniform/link validation');
 f.setReady(true);assert.equal(f.prepare.pump(f.scene,f.camera,0),false);assert.equal(f.counts().uniforms,1);assert.equal(f.prepare.pump(f.scene,f.camera,0),true);assert.equal(f.prepare.snapshot().maxMs,3);
 assert.deepEqual(f.scene.children,children,'compiler views cannot reparent the room');f.prepare.dispose();for(let i=0;i<10;i++)assert.equal(f.prepare.pump(f.scene,f.camera,0),false);assert.equal(f.counts().compiles,1);
});
test('actual room draws and their two-frame gate wait for prepared resources',()=>{
 const f=setup();attachInteriorEntry(f.renderer,{health:f.health,textures:()=>({textures:0,loaded:0,failed:0}),prepare:f.prepare});
 for(let i=0;i<10;i++)f.renderer.render(f.scene,f.camera);assert.equal(f.counts().draws,0);assert.equal(f.renderer.entryStatus.ready,false);
 f.setReady(true);for(let i=0;i<3;i++)f.renderer.render(f.scene,f.camera);assert.equal(f.counts().draws,2);assert.equal(f.renderer.entryStatus.ready,true);
 f.health.error=true;f.health.generation++;f.renderer.render(f.scene,f.camera);assert.equal(f.counts().draws,2);assert.equal(f.renderer.entryStatus.error,true);
 f.health.error=false;f.health.generation++;f.renderer.render(f.scene,f.camera);assert.equal(f.renderer.entryStatus.ready,false);assert.equal(f.counts().compiles,1);
 for(let i=0;i<6;i++)f.renderer.render(f.scene,f.camera);assert.equal(f.renderer.entryStatus.ready,true);assert.equal(f.counts().compiles,2);
 f.renderer.dispose();f.renderer.render(f.scene,f.camera);assert.equal(f.counts().closed,1);
});
test('closing during compilation cannot poll disposed renderer state or keep timers alive',()=>{
 const f=setup();for(let i=0;i<3;i++)f.prepare.pump(f.scene,f.camera,0);f.prepare.dispose();f.renderer.properties.get=()=>assert.fail('disposed material access');
 f.setReady(true);for(let i=0;i<100;i++)assert.equal(f.prepare.pump(f.scene,f.camera,0),false);assert.equal(f.counts().uniforms,0);
});
test('compiler failure, unsupported program API and plan overflow stay unready',()=>{
 for(const mode of ['throw','unsupported','overflow']){
  const f=setup();if(mode==='throw')f.renderer.compile=()=>{throw Error('fixture compiler failure')};if(mode==='unsupported')f.renderer.compile=()=>new Set();
  if(mode==='overflow')for(let i=0;i<4097;i++)f.scene.add(new T.Mesh(f.scene.children[0].geometry,f.material));
  for(let i=0;i<5;i++)f.prepare.pump(f.scene,f.camera,0);assert.equal(f.prepare.snapshot().error,true,mode);assert.equal(f.prepare.snapshot().ready,false,mode);f.prepare.dispose();
 }
});
test('resource revisions and reflection changes invalidate the old preparation plan',()=>{
 const f=setup();f.setReady(true);for(let i=0;i<5;i++)f.prepare.pump(f.scene,f.camera,0);assert.equal(f.prepare.snapshot().ready,true);
 assert.equal(f.prepare.matches(f.scene,1),false);f.prepare.pump(f.scene,f.camera,1);assert.equal(f.prepare.snapshot().ready,false);
 for(let i=0;i<4;i++)f.prepare.pump(f.scene,f.camera,1);assert.equal(f.prepare.snapshot().ready,true);
 f.scene.environment=new T.DataTexture();assert.equal(f.prepare.matches(f.scene,1),false);f.prepare.dispose();
});

test('the runtime budget permits cheap actions but stops after one operation crosses its allowance',()=>{
 const f=setup(),prepare=createInteriorPreparation(f.renderer,f.health,{now:()=>f.counts().uploads+f.counts().compiles*3,maxActions:4,budgetMs:2});
 prepare.pump(f.scene,f.camera,0);prepare.pump(f.scene,f.camera,0);assert.equal(f.counts().uploads,1);assert.equal(f.counts().compiles,1);assert.equal(f.counts().uniforms,0,'no extra finalization after the slow submission');
 assert.equal(prepare.snapshot().ready,false);prepare.dispose();
});
