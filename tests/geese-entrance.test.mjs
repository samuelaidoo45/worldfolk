import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../public/game/three.module.js';
import {GEESE_ENTRANCE,GEESE_ENTRANCE_BUDGET,geeseGatePoint,geeseEntranceColliders,GEESE_GATE_PARTS} from '../public/game/geese-entrance-data.js';
import {GEESE_WALK,GEESE_ACTIVITIES} from '../public/game/geese-frontage-data.js';
import {GEESE_GATE_FRAME} from '../public/game/geese-frontage-map.js';
import {createGeeseEntrance} from '../public/game/geese-entrance.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {packStaticModel,unpackStaticModel} from '../public/game/static-model-transfer.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {distanceMetres} from '../public/game/motion.js';
const context=JSON.parse(fs.readFileSync(new URL('./fixtures/geese-frontage-context.json',import.meta.url)));
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
test('estimated entrance connects the roadside walk and keeps every visible obstacle closed',()=>{
 assert.deepEqual(GEESE_ENTRANCE.sourceIds,[]);assert.equal(GEESE_GATE_FRAME.placement,'estimated');
 const p=physics();let current=GEESE_WALK[1];
 for(const end of [GEESE_WALK[2],...GEESE_ACTIVITIES.map(a=>a.position),geeseGatePoint(0,-.9),GEESE_WALK[2],GEESE_WALK[1]]){const start=current,n=Math.ceil(distanceMetres(start,end)/.5);for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(current,true);const moved=p.moveWalker(current,to,0);assert.ok(distanceMetres(moved.position,to)<.025,'public approach stays clear');current=moved.position;}}
 assert.ok(distanceMetres(current,GEESE_WALK[1])<.025);
 for(const part of [...GEESE_GATE_PARTS.pillars,GEESE_GATE_PARTS.gate,GEESE_GATE_PARTS.plaque,GEESE_GATE_PARTS.booth]){const at=geeseGatePoint(part.x,part.z);p.refresh(at,true);assert.ok(p.collision(at,.32,0),'rendered structure is solid');}
 // Full frontage remains closed, including both joins to the old wire fence.
 for(let x=-10;x<=10;x+=.2){const at=geeseGatePoint(x,0);p.refresh(at,true);assert.ok(p.collision(at,.32,0),'closed boundary at '+x);}
 assert.equal(geeseEntranceColliders().length,GEESE_ENTRANCE_BUDGET.colliders);assert.equal(geeseEntranceColliders(),geeseEntranceColliders());assert.equal(geeseEntranceColliders([-.1,5.7]).length,0);
});
test('entrance stays static and bounded; worker hydration preserves the original plaque pixels',()=>{
 for(const detail of ['near','medium']){const model=createGeeseEntrance(GEESE_ENTRANCE,{detail}),cost=modelCost(model.group);let hydrated;
 try{assert.ok(cost.vertices<=GEESE_ENTRANCE_BUDGET[detail+'Vertices']);assert.ok(cost.draws<=GEESE_ENTRANCE_BUDGET.draws);assert.ok(!model.update);const bounds=new T.Box3().setFromObject(model.group);assert.ok(bounds.max.y>=4.09&&bounds.max.y<4.3);assert.ok(bounds.min.y>=-.001);model.group.traverse(o=>{assert.ok(!o.isLight&&!o.isSkinnedMesh);if(o.isMesh){assert.equal(o.castShadow,false);assert.equal(o.material.transparent,false);}});
 const packed=packStaticModel(model.group);assert.ok(packed.transfer.reduce((n,a)=>n+a.byteLength,0)<=GEESE_ENTRANCE_BUDGET.workerBytes);hydrated=unpackStaticModel(packed.snapshot);
 assert.deepEqual(modelCost(hydrated.group),cost);
 if(detail==='near'){const original=packed.snapshot.textures.find(t=>t.settings.name==='geese-entrance-plaque');assert.ok(original);let texture;hydrated.group.traverse(o=>{if(o.material?.map?.name==='geese-entrance-plaque')texture=o.material.map;});assert.ok(texture);assert.deepEqual(texture.image.data,original.pixels);assert.equal(texture.flipY,true);assert.ok(original.pixels.filter((v,i)=>i%4!==3&&v>200).length>3000,'legible generated lettering');}
 else assert.equal(packed.snapshot.textures.length,0,'distant silhouette needs no sign texture');
 }finally{disposeScene(model.group);if(hydrated)disposeScene(hydrated.group);}}
});
