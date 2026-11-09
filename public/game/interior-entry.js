// One visible-actor snapshot at entry, not a recurring scene-graph survey.
// Readiness includes completed GPU submissions after actor/texture preparation.
export function createInteriorEntry({health,textures,maxActors=128}){
 let actors=null,tasks=[],frame=0,readyFrames=0,generation=health.generation,revision=0,oversized=false,disposed=false;
 const taskRevision=()=>tasks.reduce((n,task)=>n+(task.userData.preparationRevision||0),0);
 function observe(scene){
  if(!actors){actors=[];tasks=[];scene.traverseVisible(object=>{if(object.userData.humanoid){if(actors.length<maxActors)actors.push(object);else oversized=true}if(object.userData.entryPreparation){if(tasks.length<64)tasks.push(object);else oversized=true}})}
  const next=health.generation,nextRevision=taskRevision();if(next!==generation||nextRevision!==revision){generation=next;revision=nextRevision;readyFrames=0}
 }
 function status(){
  const pbr=textures();
  if(disposed)return {ready:false,error:true,message:'This room has closed.'};
  if(health.error)return {ready:false,error:true,message:'Your room graphics could not load. Retry loading the world.'};
  if(oversized)return {ready:false,error:true,message:'This room exceeds the character preparation limit.'};
  if(actors?.some(actor=>actor.userData.assetError||actor.userData.entryAssetError))return {ready:false,error:true,message:'A character could not load. Retry loading the world.'};
  if(tasks.some(task=>task.userData.preparationError))return {ready:false,error:true,message:'A room character could not load. Retry loading the world.'};
  if(pbr.failed)return {ready:false,error:true,message:'Room textures could not load. Retry loading the world.'};
  if(!actors||actors.some(actor=>actor.userData.entryAssetPending||actor.userData.gpuReady===false))return {ready:false,message:'Preparing people in your room…'};
  if(tasks.some(task=>task.userData.preparationPending))return {ready:false,message:'Preparing people in your room…'};
  if(pbr.loaded<pbr.textures)return {ready:false,message:'Preparing room textures…'};
  return {ready:true,message:'Preparing your room…'};
 }
 return {
  observe,assetsStatus:status,get settled(){return !!actors&&readyFrames>=2&&!health.error&&health.generation===generation&&taskRevision()===revision&&!tasks.some(t=>t.userData.preparationPending||t.userData.preparationError)&&!actors.some(a=>a.userData.entryAssetPending||a.userData.gpuReady===false||a.userData.assetError||a.userData.entryAssetError)},get revision(){return taskRevision()},invalidateFrames(){readyFrames=0},
  reset(){actors=null;tasks=[];frame=0;readyFrames=0;oversized=false;generation=health.generation;revision=0},
  afterRender(scene){
   if(disposed)return;
   frame++;
   observe(scene);
   // Settled rooms add only scalar bookkeeping to the render loop.
   if(readyFrames>=2&&!health.error)return;
   if(status().ready)readyFrames++;else readyFrames=0;
  },
  snapshot(){const current=status();return {...current,contract:'interior-entry-v1',ready:current.ready&&health.generation===generation&&taskRevision()===revision&&readyFrames>=2,frame}},
  dispose(){disposed=true;actors=null;tasks=[];readyFrames=0;},
 };
}

export function attachInteriorEntry(renderer,{health,textures,prepare=null,onPreparing=()=>{}}){
 const entry=createInteriorEntry({health,textures}),render=renderer.render.bind(renderer),dispose=renderer.dispose.bind(renderer);
 let disposed=false,depth=0,announced=false;
 const announce=()=>{if(!announced){announced=true;onPreparing()}};
 renderer.render=(scene,camera)=>{
  if(disposed)return;
  const outer=depth++===0;
  try{
   if(outer&&prepare&&(!entry.settled||!prepare.matches(scene,entry.revision))){
    announce();entry.observe(scene);const assets=entry.assetsStatus();
    if(!assets.ready){if(prepare.snapshot().planned)prepare.reset();return}
    if(!prepare.matches(scene,entry.revision))entry.invalidateFrames();
    if(!prepare.pump(scene,camera,entry.revision))return;
   }
   const started=outer&&prepare?performance.now():0,result=render(scene,camera);
   if(outer&&prepare)prepare.recordDraw(performance.now()-started);
   // Three.js may render internal PMREM scenes recursively. They are not room
   // frames and must never supply the visible-actor snapshot or entry count.
   if(outer){entry.afterRender(scene);if(entry.settled)announced=false}
   return result;
  }finally{depth--;}
 };
 Object.defineProperty(renderer,'entryStatus',{get:()=>{
  const status=entry.snapshot();if(!prepare)return status;const preparation=prepare.snapshot();
  if(status.error)return {...status,preparation};
  if(preparation.error)return {...status,ready:false,error:true,message:'Room graphics preparation failed. Retry loading the world.',preparation};
  return {...status,ready:status.ready&&preparation.ready,message:!preparation.ready&&entry.assetsStatus().ready?'Preparing room shaders and textures…':status.message,preparation};
 }});
 renderer.resetEntryPreparation=()=>{announced=false;entry.reset();prepare?.reset()};
 renderer.dispose=()=>{if(disposed)return;disposed=true;entry.dispose();prepare?.dispose();health.dispose();dispose()};
 return renderer;
}
