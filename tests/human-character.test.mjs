import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../public/game/three.module.js';
import {GLTFLoader} from '../public/game/humanoid-loader.js';
import {prepareHumanTemplate,createRiggedActor} from '../public/game/human-character.js';
import {instanceAnimatedModels,disposeScene,batchStaticMeshes} from '../public/game/render-utils.js';
import {chaseCamera} from '../public/game/chase-camera.js';
import {distanceMetres} from '../public/game/motion.js';

// Test the shipped geometry/skeleton without browser image decoding or network.
const dir=new URL('../public/game/assets/humans/',import.meta.url);
globalThis.ProgressEvent??=class{constructor(type,data){this.type=type;Object.assign(this,data)}};
async function template(sex){
 const data=JSON.parse(await readFile(new URL(`Superhero_${sex}_FullBody.gltf`,dir),'utf8'));
 for(const buffer of data.buffers)buffer.uri='data:application/octet-stream;base64,'+(await readFile(new URL(buffer.uri,dir))).toString('base64');
 for(const material of data.materials){delete material.normalTexture;delete material.pbrMetallicRoughness.baseColorTexture;delete material.pbrMetallicRoughness.metallicRoughnessTexture}
 delete data.images;delete data.textures;
 return prepareHumanTemplate((await new GLTFLoader().parseAsync(JSON.stringify(data),'')).scene);
}
const male=await template('Male'),female=await template('Female');
function bounds(actor){actor.group.updateMatrixWorld(true);actor.group.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();o.computeBoundingBox()}});return new T.Box3().setFromObject(actor.group)}

test('male and female assets have weighted hands, human stature and opaque civilian clothes',()=>{
 for(const [model,icon]of [[male,'👨🏾'],[female,'👩🏾']]){
  const actor=createRiggedActor(model,icon),b=bounds(actor),height=b.max.y-b.min.y;assert.ok(height>1.7&&height<1.95,`height ${height}`);assert.ok(b.max.x-b.min.x<1,'resting arms must be down');
  let body,bones=0;actor.group.traverse(o=>{if(o.isBone)bones++;if(Array.isArray(o.material))body=o});assert.ok(bones>40,'finger and facial attachment bones are preserved');
  assert.deepEqual(body.material.map(m=>m.name),['skin','shirt','pants','shoes']);assert.equal(body.material[0].vertexColors,false,'garment remeshing cannot leave an absent colour attribute rendering skin black');
  const weights=body.geometry.attributes.skinWeight;for(let i=0;i<weights.count;i++){const sum=weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i);assert.ok(Math.abs(sum-1)<1e-5)}
  assert.ok(body.geometry.attributes.position.count<100000,'bounded remeshing cost');disposeScene(actor.group);
 }
});
test('real bones deform while crowd characters keep separate skeletons and clothing',()=>{
 const a=createRiggedActor(male,'👨🏾','a'),b=createRiggedActor(male,'👨🏾','b'),crowd=instanceAnimatedModels([a.group,b.group]);
 assert.equal(crowd.group.children[0],a.group);let mesh;a.group.traverse(o=>{if(Array.isArray(o.material))mesh=o});
 const before=bounds(a).clone();for(let i=0;i<60;i++)a.animate(i/60,true,{speed:5.8});const after=bounds(a);assert.ok(before.min.distanceTo(after.min)+before.max.distanceTo(after.max)>.05);
 assert.equal(b.leftArm.rotation.x,0,'one player animation never moves another');assert.ok(crowd.drawCalls<=16);
 batchStaticMeshes(crowd.group);assert.ok(mesh.parent,'static batching must preserve the skinned body');
 let disposed=0;mesh.geometry.addEventListener('dispose',()=>disposed++);disposeScene(a.group);assert.equal(disposed,0,'shared template geometry survives another player leaving');disposeScene(b.group);
});
test('run and walk have different cadence, and pose transitions reset all joints',()=>{
 const a=createRiggedActor(male),b=createRiggedActor(male);
 for(let i=0;i<60;i++){a.animate(i/60,true,{speed:1.5});b.animate(i/60,true,{speed:5.8})}
 assert.notEqual(a.leftLeg.rotation.x,b.leftLeg.rotation.x);assert.ok(Math.abs(b.elbows[0].rotation.x)>Math.abs(a.elbows[0].rotation.x));
 b.animate(2,false,{action:'sit'});assert.ok(b.knees.every(k=>k.rotation.x>1));
 b.animate(3,false,{action:'shower'});assert.ok(b.leftArm.rotation.x<-2);
 b.animate(4,false,{action:'dance'});assert.notEqual(b.spine.rotation.z,0);
 b.animate(5,false);assert.ok(b.leftArm.rotation.x>-.8,'stopped activities cannot leave the arms overhead');disposeScene(a.group);disposeScene(b.group);
});
test('default camera keeps an adult readable without filling the screen or showing mostly ground',()=>{
 const origin=[-.19,5.56],pose=chaseCamera({position:origin,heading:0}),ahead=distanceMetres(origin,pose.to);
 const camera=new T.PerspectiveCamera(58,16/9,.05,2000);camera.position.set(0,pose.altitude,pose.distance);camera.lookAt(0,pose.targetAltitude,-ahead);camera.updateMatrixWorld();
 const foot=new T.Vector3(0,0,0).project(camera),head=new T.Vector3(0,1.8,0).project(camera);const fraction=(head.y-foot.y)/2;
 assert.ok(fraction>.18&&fraction<.33,`character screen height ${fraction}`);assert.ok(foot.y>-.85&&head.y<.7,'whole body remains in frame');
 const near=chaseCamera({position:origin,heading:0,previousDistance:pose.distance,physics:{collision:p=>distanceMetres(origin,p)>2}});assert.ok(near.distance<2);
});

test('wardrobe recolours a single player and keeps fabric at a fine weave scale',()=>{
 const a=createRiggedActor(male,'👨🏾','same'),b=createRiggedActor(male,'👨🏾','same');
 let bodyA,bodyB;a.group.traverse(o=>{if(Array.isArray(o.material))bodyA=o});b.group.traverse(o=>{if(Array.isArray(o.material))bodyB=o});
 const before=bodyB.material[1].color.getHex();a.outfit('coastal');
 assert.equal(bodyA.material[1].color.getHex(),0x517fa1);assert.equal(bodyA.material[2].color.getHex(),0xafa084);
 assert.equal(bodyB.material[1].color.getHex(),before);assert.equal(bodyA.material[1].map.repeat.x,12);
 for(let i=0;i<60;i++)a.animate(i/60,true,{speed:5.2});for(let i=60;i<180;i++)a.animate(i/60,false);
 assert.ok(Math.abs(a.leftLeg.rotation.x)<.001&&Math.abs(a.group.position.y)<.001,'stopping settles to an upright idle');
 disposeScene(a.group);disposeScene(b.group);
});

function paletteFor(mesh){const shader={uniforms:{},vertexShader:'#include <skinning_pars_vertex>\n#include <color_vertex>',fragmentShader:'#include <color_fragment>'};(Array.isArray(mesh.material)?mesh.material[0]:mesh.material).onBeforeCompile(shader);return shader.uniforms.crowdPalette?.value}
function palettePoint(mesh,palette,instance,vertex){
 const width=palette.image.width,data=palette.image.data,row=instance*width*4,read=offset=>new T.Matrix4().fromArray(data,row+offset);
 const geometry=mesh.geometry,indices=new T.Vector4().fromBufferAttribute(geometry.attributes.skinIndex,vertex),weights=new T.Vector4().fromBufferAttribute(geometry.attributes.skinWeight,vertex),base=new T.Vector3().fromBufferAttribute(geometry.attributes.position,vertex).applyMatrix4(read(0)),out=new T.Vector3(),tmp=new T.Vector3();
 for(let j=0;j<4;j++)out.addScaledVector(tmp.copy(base).applyMatrix4(read(32+indices.getComponent(j)*16)),weights.getComponent(j));
 const instanceMatrix=new T.Matrix4();mesh.getMatrixAt(instance,instanceMatrix);return out.applyMatrix4(read(16)).applyMatrix4(instanceMatrix).applyMatrix4(mesh.matrixWorld);
}

test('22 real independently animated people use bounded draws and preserve skinning in world space',()=>{
 const actors=Array.from({length:22},(_,i)=>createRiggedActor(i%2?female:male,i%2?'👩🏾':'👨🏽','crowd-'+i));
 const crowd=instanceAnimatedModels(actors.map(a=>a.group));crowd.group.position.set(13,2,-7);crowd.group.rotation.y=.37;
 actors.forEach((a,i)=>{a.animate(1+i*.17,false,{action:['dance','sit','shower','drive'][i%4]});a.group.position.x=i*2;a.group.rotation.y=i*.31});crowd.update();
 assert.ok(crowd.drawCalls<20,`${crowd.drawCalls} actual material draws`);assert.ok(crowd.stats.paletteBytes<1024*1024,JSON.stringify({stats:crowd.stats,parts:crowd.group.children.filter(o=>o.isInstancedMesh).map(o=>({count:o.count,groups:o.geometry.groups.length,bones:paletteFor(o)?.image.width}))}));assert.equal(crowd.stats.passthrough,false);
 const body=actors[0].group.getObjectsByProperty('isSkinnedMesh',true).find(o=>Array.isArray(o.material));
 const batch=crowd.group.children.find(o=>o.isInstancedMesh&&Array.isArray(o.material)),palette=paletteFor(batch);assert.ok(palette);
 for(const vertex of [0,100,1000,5000,body.geometry.attributes.position.count-1]){
  const expected=new T.Vector3().fromBufferAttribute(body.geometry.attributes.position,vertex);body.applyBoneTransform(vertex,expected);expected.applyMatrix4(body.matrixWorld);
  assert.ok(expected.distanceTo(palettePoint(batch,palette,0,vertex))<1e-4,'palette preserves weighted positions including transformed parents');
 }
 const sibling=actors[2].group.getObjectsByProperty('isSkinnedMesh',true).find(o=>Array.isArray(o.material));
 actors[0].outfit('coastal');const before=sibling.material[1].color.getHex();crowd.update();assert.equal(sibling.material[1].color.getHex(),before);
 const colorColumn=(body.skeleton.bones.length+2)*4;assert.ok(Math.abs(palette.image.data[(colorColumn+1)*4]-body.material[1].color.r)<1e-6);
 actors[0].group.visible=false;crowd.update();assert.equal(batch.count,10,'hidden actor is removed from its sex-specific batch');
 assert.equal(crowd.stats.rebuilds,1,'poses, visibility and outfits never rebuild geometry');
 let textureDisposals=0;palette.addEventListener('dispose',()=>textureDisposals++);disposeScene(crowd.group);crowd.dispose();crowd.update();assert.equal(textureDisposals,1);assert.equal(body.layers.mask,1,'release restores source render layers');
});

test('crowds survive asynchronous fallback replacement and LOD changes without stale rigs',()=>{
 const {group:root}=createRiggedActor(male,'👨🏾','swap'),other=createRiggedActor(female,'👩🏾','other');
 root.userData.entryAssetPending=true;const crowd=instanceAnimatedModels([root,other.group]);assert.equal(crowd.stats.passthrough,true);assert.ok(root.getObjectsByProperty('isSkinnedMesh',true).every(m=>m.layers.mask===1));
 const fresh=createRiggedActor(female,'👩🏾','fresh');for(const child of [...root.children])child.removeFromParent();for(const child of [...fresh.group.children])root.add(child);root.userData.entryAssetPending=false;crowd.update();assert.equal(crowd.stats.passthrough,false);
 const body=root.getObjectsByProperty('isSkinnedMesh',true).find(o=>Array.isArray(o.material));const replacement=body.geometry.clone();replacement.userData.shared=true;body.geometry=replacement;crowd.update();assert.equal(crowd.stats.rebuilds,3);assert.ok(crowd.group.children.some(m=>m.isInstancedMesh&&m.geometry.attributes.position.count===replacement.attributes.position.count));
 disposeScene(crowd.group);replacement.dispose();
});


test('a legacy WebGL renderer keeps the real skeleton instead of compiling an unsupported palette shader',()=>{
 const actor=createRiggedActor(male),crowd=instanceAnimatedModels([actor.group],{renderer:{capabilities:{isWebGL2:false}}});
 assert.equal(crowd.stats.passthrough,true);assert.equal(crowd.stats.paletteBytes,0);crowd.update();assert.equal(crowd.stats.rebuilds,1);assert.ok(actor.group.getObjectsByProperty('isSkinnedMesh',true).every(m=>m.layers.mask===1));disposeScene(crowd.group);
});
