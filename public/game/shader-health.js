// Bounded failure diagnostics; no shader-source capture or success-frame probes.
// Compilation failure does not throw from Three.js, so entry must check health.
export function watchShaderHealth(renderer,label){
 const previous=renderer.debug.onShaderError;
 let count=0,last=null,lost=false,generation=0;
 const canvas=renderer.domElement;
 const contextLost=()=>{lost=true;generation++},contextRestored=()=>{lost=false;count=0;last=null;generation++};
 canvas?.addEventListener('webglcontextlost',contextLost);canvas?.addEventListener('webglcontextrestored',contextRestored);
 function onShaderError(gl,program,vertex,fragment){
  count++;
  const shader=handle=>({compiled:gl.getShaderParameter(handle,gl.COMPILE_STATUS),log:String(gl.getShaderInfoLog(handle)||'').slice(0,600)});
  last={label,lost:gl.isContextLost(),glError:gl.getError(),linked:gl.getProgramParameter(program,gl.LINK_STATUS),
   vertex:shader(vertex),fragment:shader(fragment),programLog:String(gl.getProgramInfoLog(program)||'').slice(0,600)};
  if(previous)previous(gl,program,vertex,fragment);
  else if(count<=3)console.error('Worldfolk shader failure',JSON.stringify(last));
 }
 renderer.debug.onShaderError=onShaderError;
 return {get error(){return count>0||lost},get generation(){return generation},snapshot:()=>({failures:count,lost,generation,last}),dispose(){canvas?.removeEventListener('webglcontextlost',contextLost);canvas?.removeEventListener('webglcontextrestored',contextRestored);if(renderer.debug.onShaderError===onShaderError)renderer.debug.onShaderError=previous}};
}
