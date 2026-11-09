// Explicit synthetic-fixture profiling only. Records method counts/durations,
// never GL handles, arguments, shader source, URLs or player data. Native calls
// and errors retain their original result; no extra GL queries are introduced.
const METHODS=['createProgram','compileShader','linkProgram','getProgramParameter','getShaderParameter','getProgramInfoLog','getShaderInfoLog','getUniformLocation','getAttribLocation','createBuffer','bindBuffer','bufferData','bufferSubData','createVertexArray','bindVertexArray','enableVertexAttribArray','vertexAttribPointer','vertexAttribIPointer','useProgram','uniformMatrix4fv','uniformMatrix3fv','uniform1i','uniform1iv','uniform1f','uniform2f','uniform3f','uniform4f','uniform2fv','uniform3fv','uniform4fv','activeTexture','bindTexture','texImage2D','texSubImage2D','texStorage2D','generateMipmap','bindFramebuffer','framebufferTexture2D','checkFramebufferStatus','drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','clear'];
const PHASES=new Set(['construction','assets','preparation','first-draw','second-draw','steady','held-error']);
export function installGlCallProfiler(prototypes,{now=()=>performance.now(),maxCycles=16,maxSteadyFrames=60}={}){
 const patches=[],cycles=new Map();let scope=null,closed=false,cpuProbes=0;
 maxCycles=Math.max(1,Math.min(16,Math.floor(maxCycles)||16));maxSteadyFrames=Math.max(1,Math.min(120,Math.floor(maxSteadyFrames)||60));
 for(const prototype of prototypes){
  if(!prototype)continue;
  for(const method of METHODS){
   const descriptor=Object.getOwnPropertyDescriptor(prototype,method);if(typeof descriptor?.value!=='function'||descriptor.writable===false)continue;
   const native=descriptor.value;
   const wrapper=function(){
    const current=scope;if(!current)return native.apply(this,arguments);
    const start=now();try{return native.apply(this,arguments)}finally{
     const ms=now()-start;let stat=current.methods[method];if(!stat)stat=current.methods[method]={calls:0,totalMs:0,maxMs:0};
     stat.calls++;stat.totalMs+=ms;stat.maxMs=Math.max(stat.maxMs,ms);current.glMs+=ms;
    }
   };
   Object.defineProperty(prototype,method,{...descriptor,value:wrapper});patches.push({prototype,method,descriptor,wrapper});
  }
 }
 function frame(cycle,phase,run){
  if(closed||!PHASES.has(phase)||!Number.isInteger(cycle)||cycle<1||cycle>maxCycles)return run();
  let record=cycles.get(cycle);if(!record){if(cycles.size>=maxCycles)return run();record={steady:0,phases:{}};cycles.set(cycle,record)}
  if(phase==='steady'&&record.steady++>=maxSteadyFrames)return run();
  let stat=record.phases[phase];if(!stat)stat=record.phases[phase]={frames:0,totalMs:0,maxMs:0,glMs:0,methods:{},cpuMethods:{}};
  const previous=scope,start=now();scope=stat;
  try{return run()}finally{const elapsed=now()-start;scope=previous;stat.frames++;stat.totalMs+=elapsed;stat.maxMs=Math.max(stat.maxMs,elapsed)}
 }
 const round=n=>+n.toFixed(3);
 return {frame,instrumentCpu(prototype,method,label){
  if(closed||cpuProbes>=8||!/^[a-z0-9: -]{1,64}$/i.test(label))return;
  const descriptor=Object.getOwnPropertyDescriptor(prototype,method);if(typeof descriptor?.value!=='function'||descriptor.writable===false)return;
  const native=descriptor.value,wrapper=function(){const current=scope;if(!current)return native.apply(this,arguments);const start=now();try{return native.apply(this,arguments)}finally{const ms=now()-start;let stat=current.cpuMethods[label];if(!stat)stat=current.cpuMethods[label]={calls:0,totalMs:0,maxMs:0};stat.calls++;stat.totalMs+=ms;stat.maxMs=Math.max(stat.maxMs,ms)}};
  Object.defineProperty(prototype,method,{...descriptor,value:wrapper});patches.push({prototype,method,descriptor,wrapper});cpuProbes++;
 },snapshot(cycle){
  const record=cycles.get(cycle);if(!record)return null;
  return {instrumented:true,steadyFrameLimit:maxSteadyFrames,phases:Object.fromEntries(Object.entries(record.phases).map(([name,p])=>[name,{frames:p.frames,totalMs:round(p.totalMs),maxMs:round(p.maxMs),glMs:round(p.glMs),outsideGlMs:round(Math.max(0,p.totalMs-p.glMs)),cpuMethods:Object.entries(p.cpuMethods).map(([method,s])=>({method,calls:s.calls,totalMs:round(s.totalMs),maxMs:round(s.maxMs)})).sort((a,b)=>b.totalMs-a.totalMs),methods:Object.entries(p.methods).map(([method,s])=>({method,calls:s.calls,totalMs:round(s.totalMs),maxMs:round(s.maxMs)})).sort((a,b)=>b.totalMs-a.totalMs)}]))};
 },dispose(){closed=true;scope=null;for(const p of patches)if(p.prototype[p.method]===p.wrapper)Object.defineProperty(p.prototype,p.method,p.descriptor);patches.length=0;cycles.clear()}};
}
