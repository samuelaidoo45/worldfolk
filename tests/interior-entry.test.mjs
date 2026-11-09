import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/game/three.module.js';
import {createInteriorEntry,attachInteriorEntry} from '../public/game/interior-entry.js';
import {watchShaderHealth} from '../public/game/shader-health.js';

function fixture(){
 const events={},renderer={debug:{onShaderError:null},domElement:{addEventListener:(name,fn)=>events[name]=fn,removeEventListener:name=>delete events[name]}};
 const health=watchShaderHealth(renderer,'fixture'),textures={textures:2,loaded:2,failed:0};
 const entry=createInteriorEntry({health,textures:()=>textures}),scene=new T.Scene(),actor=new T.Group();actor.userData.humanoid=true;scene.add(actor);
 let surveys=0;const traverse=scene.traverseVisible.bind(scene);scene.traverseVisible=fn=>{surveys++;traverse(fn)};
 return {events,health,textures,entry,scene,actor,surveys:()=>surveys};
}
test('room entry waits for actor and texture completion, then two rendered frames',()=>{
 const f=fixture();f.actor.userData.entryAssetPending=true;f.textures.loaded=1;
 for(let n=0;n<100;n++)f.entry.afterRender(f.scene);assert.equal(f.entry.snapshot().ready,false);
 f.actor.userData.entryAssetPending=false;f.entry.afterRender(f.scene);assert.equal(f.entry.snapshot().ready,false);
 f.textures.loaded=2;f.entry.afterRender(f.scene);assert.equal(f.entry.snapshot().ready,false);
 f.entry.afterRender(f.scene);assert.equal(f.entry.snapshot().ready,true);
 for(let n=0;n<1000;n++)f.entry.afterRender(f.scene);assert.equal(f.surveys(),1,'no settled-frame scene survey');
});
test('context loss invalidates completed frames and restore needs new rendered frames',()=>{
 const f=fixture();f.entry.afterRender(f.scene);f.entry.afterRender(f.scene);assert.equal(f.entry.snapshot().ready,true);
 f.events.webglcontextlost();assert.equal(f.entry.snapshot().ready,false);assert.equal(f.entry.snapshot().error,true);
 for(let n=0;n<4;n++)f.entry.afterRender(f.scene);assert.equal(f.entry.snapshot().ready,false);
 f.events.webglcontextrestored();assert.equal(f.entry.snapshot().ready,false);
 f.entry.afterRender(f.scene);assert.equal(f.entry.snapshot().ready,false);f.entry.afterRender(f.scene);assert.equal(f.entry.snapshot().ready,true);
 f.entry.dispose();f.health.dispose();assert.equal(Object.keys(f.events).length,0);assert.equal(f.entry.snapshot().ready,false);
});
test('character failure, missing textures and oversized crowds cannot masquerade as ready',()=>{
 for(const failure of ['actor','texture','crowd']){
  const f=fixture();
  if(failure==='actor')f.actor.userData.assetError='fixture unavailable';
  if(failure==='texture')f.textures.failed=1;
  if(failure==='crowd')for(let i=0;i<128;i++){const a=new T.Group();a.userData.humanoid=true;f.scene.add(a)}
  f.entry.afterRender(f.scene);f.entry.afterRender(f.scene);
  assert.equal(f.entry.snapshot().ready,false,failure);assert.equal(f.entry.snapshot().error,true,failure);
 }
});
test('hidden actors do not hold the visible room and camera/position are not changed',()=>{
 const f=fixture(),hidden=new T.Group();hidden.visible=false;hidden.userData.humanoid=true;hidden.userData.entryAssetPending=true;f.scene.add(hidden);
 f.actor.position.set(1,2,3);f.entry.afterRender(f.scene);f.entry.afterRender(f.scene);
 assert.equal(f.entry.snapshot().ready,true);assert.deepEqual(f.actor.position.toArray(),[1,2,3]);assert.equal(hidden.visible,false);
});

test('recursive reflection renders cannot count as room frames or hide pending actors',()=>{
 const f=fixture(),inner=new T.Scene(),seen=[],health=f.health;f.actor.userData.entryAssetPending=true;
 let draws=0,disposals=0;const renderer={render(scene){draws++;seen.push(scene);if(scene===f.scene)this.render(inner)},dispose(){disposals++}};
 attachInteriorEntry(renderer,{health,textures:()=>f.textures});
 renderer.render(f.scene);assert.equal(renderer.entryStatus.frame,1);assert.equal(renderer.entryStatus.ready,false);
 f.actor.userData.entryAssetPending=false;renderer.render(f.scene);assert.equal(renderer.entryStatus.ready,false);
 renderer.render(f.scene);assert.equal(renderer.entryStatus.ready,true);assert.equal(renderer.entryStatus.frame,3);assert.equal(draws,6);
 renderer.dispose();renderer.dispose();renderer.render(f.scene);assert.equal(disposals,1);assert.equal(draws,6);assert.equal(renderer.entryStatus.ready,false);
});
test('a thrown renderer call never counts as a completed room frame',()=>{
 const f=fixture(),renderer={render(){throw Error('fixture renderer failure')},dispose(){}};
 attachInteriorEntry(renderer,{health:f.health,textures:()=>f.textures});
 assert.throws(()=>renderer.render(f.scene),/fixture renderer failure/);assert.equal(renderer.entryStatus.frame,0);assert.equal(renderer.entryStatus.ready,false);renderer.dispose();
});
