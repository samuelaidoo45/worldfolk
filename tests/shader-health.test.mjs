import test from 'node:test';
import assert from 'node:assert/strict';
import {watchShaderHealth} from '../public/game/shader-health.js';
import {createWorldEntryGate} from '../public/game/world-entry.js';

const gl={COMPILE_STATUS:1,LINK_STATUS:2,isContextLost:()=>false,getError:()=>1282,
 getProgramParameter:()=>false,getShaderParameter:()=>false,getProgramInfoLog:()=>'',getShaderInfoLog:()=>''};
test('a silent Three.js shader failure remains observable and cannot satisfy entry readiness',()=>{
 const renderer={debug:{onShaderError:null}},logs=[],previous=console.error;console.error=(...args)=>logs.push(args);
 try{
  const health=watchShaderHealth(renderer,'interior'),gate=createWorldEntryGate();gate.begin();
  assert.equal(health.error,false);renderer.debug.onShaderError(gl,{},'vertex','fragment');
  assert.equal(health.error,true);assert.equal(health.snapshot().last.linked,false);assert.equal(health.snapshot().last.programLog,'');
  for(const frame of [1,2,3,4])assert.equal(gate.update({mapReady:true,visual:{ready:!health.error,error:health.error,frame}},frame*1000),false);
  assert.equal(logs.length,1);health.dispose();assert.equal(renderer.debug.onShaderError,null);
 }finally{console.error=previous}
});
test('failure diagnostics and logs stay bounded and retain an existing observer',()=>{
 let priorCalls=0;const renderer={debug:{onShaderError:()=>priorCalls++}},prior=renderer.debug.onShaderError;
 const health=watchShaderHealth(renderer,'world'),verbose={...gl,getShaderInfoLog:()=> 'x'.repeat(10000)};
 for(let n=0;n<100;n++)renderer.debug.onShaderError(verbose,{},1,2);
 assert.equal(priorCalls,100);assert.equal(health.snapshot().failures,100);assert.equal(health.snapshot().last.vertex.log.length,600);
 health.dispose();assert.equal(renderer.debug.onShaderError,prior);
});
