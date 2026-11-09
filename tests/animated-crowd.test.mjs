import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/game/three.module.js';
import {createActor} from '../public/game/human-character.js';
import {instanceAnimatedModels,disposeScene} from '../public/game/render-utils.js';

test('loading human crowds batch rigid joints without losing roots or parent transforms',()=>{
 const actors=Array.from({length:22},(_,i)=>createActor(i%2?'👩🏾':'👨🏽','loading-'+i)),crowd=instanceAnimatedModels(actors.map(a=>a.group));
 assert.equal(crowd.drawCalls,18);assert.equal(crowd.stats.paletteBytes,0);
 const parent=new T.Group();parent.position.set(100,0,-40);parent.rotation.y=.4;parent.add(crowd.group);crowd.group.position.set(6,0,3);
 actors.forEach((a,i)=>{a.animate(.2+i*.1,true);a.group.position.x=i*3});crowd.update();
 const source=actors[21].group.getObjectsByProperty('isMesh',true).at(-1),batch=crowd.group.children.at(-1),instance=new T.Matrix4();batch.getMatrixAt(21,instance);instance.premultiply(batch.matrixWorld);
 for(let i=0;i<16;i++)assert.ok(Math.abs(instance.elements[i]-source.matrixWorld.elements[i])<1e-5);
 assert.equal(actors[21].group.parent,crowd.group);assert.notEqual(actors[2].leftLeg.rotation.x,actors[3].leftLeg.rotation.x);assert.equal(crowd.stats.rebuilds,1);disposeScene(crowd.group);
});
test('a pending root swap temporarily restores real meshes then batches only the replacement',()=>{
 const a=createActor('👩🏾'),b=createActor('👨🏽'),crowd=instanceAnimatedModels([a.group,b.group]);
 a.group.userData.entryAssetPending=true;crowd.update();assert.equal(crowd.stats.passthrough,true);assert.equal(crowd.group.userData.preparationPending,true,'hidden pending actors cannot trigger premature shader preparation');assert.ok(b.group.getObjectsByProperty('isMesh',true).every(m=>m.layers.mask===1));
 const replacement=createActor('👩🏽');for(const child of [...a.group.children])child.removeFromParent();for(const child of [...replacement.group.children])a.group.add(child);
 a.group.userData.entryAssetPending=false;crowd.update();assert.equal(crowd.stats.passthrough,false);assert.equal(crowd.drawCalls,18);assert.equal(crowd.stats.rebuilds,3);disposeScene(crowd.group);
});
test('oversized, unknown or unsupported rigs remain intact without rebuilding every frame',()=>{
 for(const kind of ['oversized','unknown','morph']){
  const models=Array.from({length:kind==='oversized'?129:1},()=>{const g=new T.Group();g.userData.humanoid=true;if(kind!=='unknown')g.userData.crowdRig='civilian-v1';const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());if(kind==='morph')mesh.morphTargetInfluences=[0];g.add(mesh);return g});
  const crowd=instanceAnimatedModels(models);for(let i=0;i<100;i++)crowd.update();assert.equal(crowd.stats.passthrough,true,kind);assert.equal(crowd.stats.rebuilds,1,kind);assert.ok(models.every(m=>m.children[0].layers.mask===1));disposeScene(crowd.group);
 }
});

test('staged crowds publish only complete batches and cancel cleanly between construction steps',()=>{
 const actors=Array.from({length:4},()=>createActor('👩🏾')),crowd=instanceAnimatedModels(actors.map(a=>a.group),{renderer:{isWebGLRenderer:true,capabilities:{isWebGL2:true}}});
 assert.equal(crowd.group.userData.preparationPending,true);assert.equal(crowd.stats.batches,1);assert.ok(actors.every(a=>a.group.children.every(m=>!m.isMesh||m.layers.mask===1)));
 let previous=1;while(crowd.stats.building){crowd.update();assert.ok(crowd.stats.batches-previous<=1);previous=crowd.stats.batches}
 assert.equal(crowd.group.userData.preparationPending,false);assert.equal(crowd.drawCalls,18);assert.equal(crowd.stats.rebuilds,1);
 actors[0].group.userData.entryAssetPending=true;crowd.update();crowd.dispose();const revision=crowd.group.userData.preparationRevision;for(let i=0;i<100;i++)crowd.update();assert.equal(crowd.stats.batches,0);assert.equal(crowd.group.userData.preparationRevision,revision);assert.ok(actors.every(a=>a.group.getObjectsByProperty('isMesh',true).every(m=>m.layers.mask===1)));disposeScene(crowd.group);
});
