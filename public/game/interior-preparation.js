import * as THREE from './three.module.js';

const MAX_JOBS=2048,MAX_MESHES=4096;
// The shipped renderer's compileAsync uses these same program readiness hooks.
// Poll on the room frame instead of retaining uncancellable timer callbacks that
// could outlive disposed room materials/context. Keep the adapter pinned/tested.
export function createInteriorPreparation(renderer,health,{now=()=>performance.now(),maxActions=1,budgetMs=2}={}){
 maxActions=Math.max(1,Math.min(4,Math.floor(maxActions)||1));budgetMs=Math.max(.25,Math.min(4,Number(budgetMs)||2));
 let jobs=[],index=0,active=null,closed=false,failed=false,planned=false,generation=health.generation,revision=0,environment=null;
 let meshes=0,shaderJobs=0,textureJobs=0,lastMs=0,maxMs=0,firstDrawMs=0,maxDrawMs=0;
 const owned=new Set();
 function reset(){jobs=[];index=0;active=null;failed=false;planned=false;lastMs=maxMs=firstDrawMs=maxDrawMs=0;for(const material of owned)material.dispose();owned.clear()}
 function shadowMaterial(object,material,point){
  const custom=point?object.customDistanceMaterial:object.customDepthMaterial;if(custom)return custom;
  const result=point?new THREE.MeshDistanceMaterial():new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  for(const key of ['map','alphaMap','alphaTest','displacementMap','displacementScale','displacementBias','clipShadows','clippingPlanes','clipIntersection','wireframe'])result[key]=material[key];
  result.side=material.shadowSide??(material.side===THREE.FrontSide?THREE.BackSide:material.side===THREE.BackSide?THREE.FrontSide:THREE.DoubleSide);
  owned.add(result);return result;
 }
 function plan(scene,camera,nextRevision){
  reset();generation=health.generation;revision=nextRevision;environment=scene.environment;planned=true;meshes=shaderJobs=textureJobs=0;
  const textures=new Set(),skeletons=new Set(),keys=new Set(),shaders=[];
  let shadowDepth=false,shadowDistance=false;
  scene.traverseVisible(o=>{if(o.isLight&&o.castShadow&&renderer.shadowMap.enabled){if(o.isPointLight)shadowDistance=true;else shadowDepth=true}});
  function texture(value){if(!value?.isTexture||textures.has(value))return;textures.add(value);textureJobs++;jobs.push({kind:'texture',run:()=>renderer.initTexture(value)})}
  function shader(object,material){
   const key=`${material.uuid}:${!!object.isSkinnedMesh}:${!!object.isInstancedMesh}:${!!object.instanceColor}`;
   if(keys.has(key))return;keys.add(key);
   // Compile-only view: never reparent the live mesh or copy its geometry,
   // skeleton or instance buffer. Three.compile only traverses/material-inspects.
   const view=Object.create(object);view.children=[];view.parent=null;view.material=material;
   shaders.push({kind:'shader',run:()=>{
    renderer.compile(view,camera,scene);
    const properties=renderer.properties.get(material),programs=new Set(properties.programs?.values?.()||[]);
    if(properties.currentProgram)programs.add(properties.currentProgram);
    if(!programs.size||[...programs].some(p=>typeof p.isReady!=='function'||typeof p.getUniforms!=='function'))throw Error('Unsupported renderer preparation interface');
    return [...programs];
   }});shaderJobs++;
  }
  texture(scene.environment);texture(scene.background);
  scene.traverse(object=>{
   if(!object.isMesh||!object.layers.test(camera.layers))return;
   if(++meshes>MAX_MESHES)throw Error('Room preparation exceeds mesh limit');
   for(const value of object.userData.entryTextures||[])texture(value);
   if(object.isSkinnedMesh&&!skeletons.has(object.skeleton)){
    skeletons.add(object.skeleton);const skeleton=object.skeleton;textureJobs++;
    jobs.push({kind:'texture',run:()=>{if(!skeleton.boneTexture)skeleton.computeBoneTexture();renderer.initTexture(skeleton.boneTexture)}});
   }
   for(const material of Array.isArray(object.material)?object.material:[object.material]){
    if(!material)continue;
    for(const value of Object.values(material))texture(value);
    shader(object,material);
    if(object.castShadow){if(shadowDepth)shader(object,shadowMaterial(object,material,false));if(shadowDistance)shader(object,shadowMaterial(object,material,true))}
   }
  });
  jobs.push(...shaders);if(jobs.length>MAX_JOBS)throw Error('Room preparation exceeds job limit');
 }
 function matches(scene,nextRevision){return planned&&generation===health.generation&&revision===nextRevision&&environment===scene.environment}
 function pump(scene,camera,nextRevision){
  if(closed||health.error)return false;
  const started=now();
  try{
   if(!matches(scene,nextRevision)){plan(scene,camera,nextRevision);return false}
   if(failed)return false;
   if(!active&&index===jobs.length)return true;
   for(let action=0;action<maxActions;action++){
    if(active){
     // Completion polling is non-blocking with KHR. Drivers without it may
     // still stall during this one finalization; do not hide that cost.
     const program=active[0];if(!program.isReady())break;program.getUniforms();active.shift();
     if(!active.length){active=null;index++}
    }else{
     if(index===jobs.length)break;
     const job=jobs[index],programs=job.run();
     if(job.kind==='shader')active=programs;else index++;
    }
    if(now()-started>=budgetMs)break;
   }
   // Begin the full draw on a separate frame from the last preparation action.
   return false;
  }catch{failed=true;return false}
  finally{lastMs=now()-started;maxMs=Math.max(maxMs,lastMs)}
 }
 return {pump,matches,reset,recordDraw(ms){if(!firstDrawMs)firstDrawMs=ms;maxDrawMs=Math.max(maxDrawMs,ms)},
  snapshot(){return {ready:planned&&!failed&&!active&&index===jobs.length,error:failed,planned,jobs:jobs.length,completed:index,meshes,shaderJobs,textureJobs,lastMs:+lastMs.toFixed(2),maxMs:+maxMs.toFixed(2),firstDrawMs:+firstDrawMs.toFixed(2),maxDrawMs:+maxDrawMs.toFixed(2)}},
  dispose(){closed=true;reset()},
 };
}
