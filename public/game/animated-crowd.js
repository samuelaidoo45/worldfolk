import * as THREE from './three.module.js';

const MAX_MODELS=128,MAX_BONES=128,MAX_BATCHES=64,MAX_PALETTE_BYTES=4*1024*1024;
const white=new THREE.Color(0xffffff);
const skinChunk=`
uniform highp sampler2D crowdPalette;
mat4 crowdMatrix(int column) {
 int row=gl_InstanceID;
 return mat4(texelFetch(crowdPalette,ivec2(column,row),0),texelFetch(crowdPalette,ivec2(column+1,row),0),texelFetch(crowdPalette,ivec2(column+2,row),0),texelFetch(crowdPalette,ivec2(column+3,row),0));
}
#define bindMatrix crowdMatrix(0)
#define bindMatrixInverse crowdMatrix(4)
mat4 getBoneMatrix(const in float i) { return crowdMatrix(8+int(i)*4); }
varying vec3 vCrowdColor;
`;

function materials(mesh){return Array.isArray(mesh.material)?mesh.material:[mesh.material]}
function countDraws(root){let count=0;root.traverseVisible(o=>{if(o.isMesh&&o.layers.mask)count+=Array.isArray(o.material)?o.geometry.groups.filter(g=>g.count>0&&o.material[g.materialIndex]?.visible!==false).length:1});return count}
function visible(node,root){for(let o=node;o;o=o.parent){if(!o.visible)return false;if(o===root)return true}return false}

// Only the two authored character layouts opt in. Unknown rigs remain intact.
// Original roots and skeletons stay in the scene for activity/entry/lifecycle APIs.
export function createAnimatedCrowd(models,{skinning=true,staged=false}={}){
 const group=new THREE.Group();models.forEach(m=>group.add(m));
 let batches=[],records=[],skeletons=[],disposed=false,passthrough=false,retryPending=false,rebuilds=0,building=null,lastBuildMs=0,maxBuildMs=0;
 group.userData.entryPreparation=true;group.userData.preparationPending=false;group.userData.preparationRevision=0;
 const inverse=new THREE.Matrix4(),matrix=new THREE.Matrix4();
 function release(){
  for(const record of records)record.node.layers.mask=record.layer;
  for(const batch of batches){
   batch.mesh.removeFromParent();batch.mesh.dispose();batch.mesh.geometry.dispose();
   for(const m of materials(batch.mesh))m.dispose();
   batch.mesh.customDepthMaterial?.dispose();batch.mesh.customDistanceMaterial?.dispose();batch.palette?.dispose();
  }
  batches=[];records=[];skeletons=[];
 }
 function* buildSteps(){
  release();rebuilds++;
  // Pending async swaps render individually under the opaque entry cover. Build
  // once after all upgrades settle, rather than compiling every partial crowd.
  retryPending=models.some(m=>m.userData.entryAssetPending);
  passthrough=models.length>MAX_MODELS||models.some(m=>m.userData.entryAssetPending||!['fallback-v1','civilian-v1'].includes(m.userData.crowdRig));
  if(passthrough)return;
  const sets=new Map();
  for(const [index,model] of models.entries()){
   let part=0;model.traverse(node=>{
    if(!node.isMesh)return;
    const slot=part++,list=materials(node),bones=node.skeleton?.bones.length||0;
    if(node.isSkinnedMesh&&(!skinning||!bones||bones>MAX_BONES)||node.morphTargetInfluences?.length){passthrough=true;return}
    // Fallback geometry has a fixed part layout; civilian body/hair geometries
    // are immutable shared templates (near/medium and sex form separate sets).
    const key=model.userData.crowdRig==='fallback-v1'?`fallback:${slot}`:`${node.geometry.uuid}:${node.castShadow}:${node.receiveShadow}`;
    const record={node,model,index,list,boneData:node.skeleton?.boneMatrices.subarray(0,bones*16),layer:node.layers.mask,geometry:node.geometry,first:model.children[0],childCount:model.children.length};
    records.push(record);if(!sets.has(key))sets.set(key,[]);sets.get(key).push(record);
   });
  }
  const bytes=[...sets.values()].reduce((n,entries)=>{const node=entries[0].node;return n+(node.isSkinnedMesh?THREE.MathUtils.ceilPowerOfTwo((node.skeleton.bones.length+2)*4+materials(node).length)*entries.length*16:0)},0);
  if(passthrough||sets.size>MAX_BATCHES||bytes>MAX_PALETTE_BYTES){records=[];passthrough=true;return}
  for(const entries of sets.values()){
   const source=entries[0].node,sourceMaterials=materials(source),skinned=!!source.isSkinnedMesh;
   // Reject heterogeneous material layouts instead of silently changing a face.
   if(entries.some(e=>materials(e.node).length!==sourceMaterials.length||!!e.node.isSkinnedMesh!==skinned)){release();passthrough=true;return}
   const geometry=source.geometry.clone();geometry.userData={...geometry.userData,shared:false};
   let palette=null,data=null,width=0,colorColumn=0;
   if(skinned){
    colorColumn=(source.skeleton.bones.length+2)*4;
    width=THREE.MathUtils.ceilPowerOfTwo(colorColumn+sourceMaterials.length);
    data=new Float32Array(width*entries.length*4);
    palette=new THREE.DataTexture(data,width,entries.length,THREE.RGBAFormat,THREE.FloatType);
    palette.minFilter=palette.magFilter=THREE.NearestFilter;palette.generateMipmaps=false;
   }
   const cloned=sourceMaterials.map((original,slot)=>{
    const material=original.clone();material.userData={...original.userData,shared:false};material.color?.copy(white);
    if(skinned){
     material.defines={...material.defines,USE_SKINNING:''};
     material.onBeforeCompile=shader=>{
      shader.uniforms.crowdPalette={value:palette};
      shader.vertexShader=shader.vertexShader.replace('#include <skinning_pars_vertex>',skinChunk).replace('#include <color_vertex>',`#include <color_vertex>\nvCrowdColor=texelFetch(crowdPalette,ivec2(${colorColumn+slot},gl_InstanceID),0).rgb;`);
      shader.fragmentShader='varying vec3 vCrowdColor;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb *= vCrowdColor;');
     };
     material.customProgramCacheKey=()=>`worldfolk-crowd-v1:${colorColumn+slot}`;
    }
    return material;
   });
   const mesh=new THREE.InstancedMesh(geometry,Array.isArray(source.material)?cloned:cloned[0],entries.length);
   mesh.name='Worldfolk animated crowd';mesh.userData.dynamic=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.castShadow=source.castShadow;mesh.receiveShadow=source.receiveShadow;
   if(skinned&&mesh.castShadow){
    for(const [key,material] of [['customDepthMaterial',new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking})],['customDistanceMaterial',new THREE.MeshDistanceMaterial()]]){
     material.defines={USE_SKINNING:''};material.onBeforeCompile=shader=>{shader.uniforms.crowdPalette={value:palette};shader.vertexShader=shader.vertexShader.replace('#include <skinning_pars_vertex>',skinChunk)};material.customProgramCacheKey=()=> 'worldfolk-crowd-depth-v1';mesh[key]=material;
    }
   }
   mesh.visible=false;if(palette)mesh.userData.entryTextures=[palette];
   group.add(mesh);batches.push({mesh,entries,palette,data,width,colorColumn});
   yield;
  }
  const originals=[...new Set(records.map(r=>r.node.skeleton).filter(Boolean))];
  // Hidden source rigs no longer need a separate GPU bone texture each. This
  // releases only their texture; bones and CPU matrices remain available.
  for(const skeleton of originals)skeleton.dispose();
  for(const record of records){
   const candidate=record.node.skeleton;if(!candidate)continue;
   let shared=skeletons.find(s=>s.boneInverses===candidate.boneInverses&&s.bones.length===candidate.bones.length&&s.bones.every((b,i)=>b===candidate.bones[i]));
   if(!shared){shared=candidate;skeletons.push(shared)}
   record.boneData=shared.boneMatrices.subarray(0,shared.bones.length*16);
  }
  for(const record of records)record.node.layers.mask=0;
 }
 function advanceBuild(){
  const started=performance.now();const next=building.next();lastBuildMs=performance.now()-started;maxBuildMs=Math.max(maxBuildMs,lastBuildMs);
  if(next.done){building=null;group.userData.preparationPending=passthrough&&retryPending;group.userData.preparationError=models.some(m=>m.userData.assetError||m.userData.entryAssetError)}
 }
 function build(){
  building=buildSteps();group.userData.preparationPending=true;group.userData.preparationRevision++;
  if(!staged)while(building)advanceBuild();
 }
 function changed(){
  if(passthrough)return retryPending&&models.length<=MAX_MODELS&&!models.some(m=>m.userData.entryAssetPending||!['fallback-v1','civilian-v1'].includes(m.userData.crowdRig));
  return records.some(r=>r.model.children[0]!==r.first||r.model.children.length!==r.childCount||r.node.geometry!==r.geometry||r.model.userData.entryAssetPending);
 }
 function update(){
  if(disposed)return;if(!building&&changed())build();if(building)advanceBuild();group.updateWorldMatrix(true,false);group.updateMatrixWorld(true);
  if(passthrough||building)return;
  inverse.copy(group.matrixWorld).invert();
  // A body and its hair share a skeleton. Update each once, without allocating
  // sets or surveying the graph every frame.
  for(const skeleton of skeletons)skeleton.update();
  for(const batch of batches){
   const {mesh,entries,palette,data,width,colorColumn}=batch;let count=0;
   for(let i=0;i<entries.length;i++){
    const {node,model,layer,list,boneData}=entries[i];
    if(!layer||model.userData.disposed||!visible(node,model))continue;
    const slotIndex=count++;mesh.setMatrixAt(slotIndex,matrix.copy(inverse).multiply(node.matrixWorld));
    if(palette){
     const offset=slotIndex*width*4;
     node.bindMatrix.toArray(data,offset);node.bindMatrixInverse.toArray(data,offset+16);
     data.set(boneData,offset+32);
     for(let slot=0;slot<list.length;slot++)(list[slot].color||white).toArray(data,offset+(colorColumn+slot)*4);
    }else mesh.setColorAt(slotIndex,list[0].color||white);
   }
   mesh.visible=count>0;mesh.count=count;mesh.instanceMatrix.needsUpdate=true;
   if(palette)palette.needsUpdate=true;else if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
 }
 function dispose(){if(disposed)return;disposed=true;building=null;group.userData.preparationPending=false;release()}
 group.userData.releaseResources=dispose;build();update();
 return {group,update,dispose,get drawCalls(){return countDraws(group)},get stats(){return {models:models.length,batches:batches.length,skeletonUpdates:skeletons.length,passthrough,rebuilds,building:!!building,lastBuildMs:+lastBuildMs.toFixed(2),maxBuildMs:+maxBuildMs.toFixed(2),paletteBytes:batches.reduce((n,b)=>n+(b.data?.byteLength||0),0)}}};
}
