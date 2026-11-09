import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../public/game/three.module.js';
import {updateAmbientActorPose} from '../public/game/ambient-actor-pose.js';
import {floorHeight} from '../public/game/precinct-navigation.js';
import {CIVIC_FINANCE_COVER_RELIEF as cover} from '../public/game/civic-roadside-map.js';
import {GLTFLoader} from '../public/game/humanoid-loader.js';
import {prepareHumanTemplate,createRiggedActor} from '../public/game/human-character.js';
import {disposeScene} from '../public/game/render-utils.js';
const itemWithBob=bob=>{const group=new T.Group(),calls=[];return {model:{group},actor:{animate:(t,m,options)=>{group.position.y=bob;calls.push({t,m,options});}},calls};};
test('raised ambient residents retain animation cadence without accumulating floors on skipped frames',()=>{
 for(const cadence of [0,33,100,250]){
  const item=itemWithBob(.017),npc={elevation:.14,poseOffset:.05,moving:true,speed:1.3};const source=structuredClone(npc);
  for(let frame=0;frame<1200;frame++){updateAmbientActorPose(item,npc,frame/60,frame*1000/60,cadence);assert.ok(Math.abs(item.model.group.position.y-.207)<1e-9);}
  assert.deepEqual(npc,source);assert.ok(item.calls.length>1);if(cadence>=100)assert.ok(item.calls.length<220);
 }
});
test('skipped frames apply changing authoritative floors and seated offsets once, with no phantom animation tick',()=>{
 const item=itemWithBob(.01),npc={elevation:5,moving:false,speed:0,action:'sit',poseOffset:-.45};updateAmbientActorPose(item,npc,0,0,250);assert.equal(item.calls.length,1);
 npc.elevation=.14;updateAmbientActorPose(item,npc,.016,16,250);assert.ok(Math.abs(item.model.group.position.y-(-.3))<1e-9);assert.equal(item.calls.length,1);
 npc.elevation=0;npc.poseOffset=0;updateAmbientActorPose(item,npc,.032,32,250);assert.equal(item.model.group.position.y,.01);assert.equal(item.calls.length,1);
 assert.equal(item.calls[0].options.action,'sit');
 const vehicle={model:{group:new T.Group()}};vehicle.model.group.position.y=3.25;assert.equal(updateAmbientActorPose(vehicle,{driving:true,elevation:9},1,1000,0),false);assert.equal(vehicle.model.group.position.y,3.25);
});
test('actual shipped rig keeps its relative bob on the Finance cover through throttled animation frames',async()=>{
 const dir=new URL('../public/game/assets/humans/',import.meta.url),data=JSON.parse(await readFile(new URL('Superhero_Male_FullBody.gltf',dir),'utf8'));
 for(const b of data.buffers)b.uri='data:application/octet-stream;base64,'+(await readFile(new URL(b.uri,dir))).toString('base64');
 for(const m of data.materials){delete m.normalTexture;delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}
 delete data.images;delete data.textures;globalThis.ProgressEvent??=class{constructor(type,data){this.type=type;Object.assign(this,data)}};
 const template=prepareHumanTemplate((await new GLTFLoader().parseAsync(JSON.stringify(data),'')).scene),actor=createRiggedActor(template,'👨🏾','finance-ground-regression'),item={actor,model:actor},ring=cover.walks[0].rings[0],point=ring.slice(0,-1).reduce((n,p)=>n.map((v,k)=>v+p[k]/(ring.length-1)),[0,0]),elevation=floorHeight(point,.3),npc={position:point,elevation,moving:true,speed:1.1};
 assert.ok(elevation>.14&&elevation<.42);let bob;
 try{for(let frame=0;frame<240;frame++){
  const animated=updateAmbientActorPose(item,npc,frame/60,frame*1000/60,100);
  if(animated){bob=actor.group.position.y-elevation;assert.ok(Math.abs(bob)<.1,'actual rig animation remains relative to its floor');}
  assert.ok(Math.abs(actor.group.position.y-(elevation+bob))<1e-8,'rendering preserves the last actual rig bob on the shared cover');
 }}finally{disposeScene(actor.group);}
});
