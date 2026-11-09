import test from 'node:test';
import assert from 'node:assert/strict';
import {installGlCallProfiler} from '../public/game/benchmarks/gl-call-profiler.js';

test('GL profiling preserves native return/error and separates method cost from JS work',()=>{
 let time=0;const prototype={bufferData(value){time+=3;return value},drawElements(){time+=2;throw Error('native fixture error')}};
 const original=prototype.bufferData,probe=installGlCallProfiler([prototype],{now:()=>time}),secret={url:'private shader or account data'};
 assert.equal(probe.frame(1,'first-draw',()=>{time+=5;return prototype.bufferData(secret)}),secret);
 assert.throws(()=>probe.frame(1,'first-draw',()=>prototype.drawElements()),/native fixture error/);
 const stat=probe.snapshot(1).phases['first-draw'];assert.equal(stat.frames,2);assert.equal(stat.totalMs,10);assert.equal(stat.glMs,5);assert.equal(stat.outsideGlMs,5);assert.equal(stat.methods.length,2);assert.ok(!JSON.stringify(probe.snapshot(1)).includes('private'));
 probe.dispose();assert.equal(prototype.bufferData,original);assert.equal(prototype.bufferData(7),7);
});
test('profiling cycles, phases and steady captures are bounded and optional',()=>{
 const prototype={bindBuffer(){return true}},probe=installGlCallProfiler([prototype],{now:()=>0,maxCycles:2,maxSteadyFrames:3});
 for(let i=0;i<100;i++)probe.frame(1,'steady',()=>prototype.bindBuffer());probe.frame(3,'first-draw',()=>prototype.bindBuffer());probe.frame(2,'arbitrary-secret-label',()=>prototype.bindBuffer());
 assert.equal(probe.snapshot(1).phases.steady.frames,3);assert.equal(probe.snapshot(3),null);assert.equal(probe.snapshot(2),null);probe.dispose();
});
test('inherited methods are wrapped once and unrelated later wrappers survive disposal',()=>{
 let time=0;const parent={bufferData(){time++;return 4}},child=Object.create(parent),probe=installGlCallProfiler([parent,child],{now:()=>time});
 assert.equal(probe.frame(1,'first-draw',()=>child.bufferData()),4);assert.equal(probe.snapshot(1).phases['first-draw'].methods[0].calls,1);
 const replacement=()=>8;parent.bufferData=replacement;probe.dispose();assert.equal(parent.bufferData,replacement);
});

test('CPU spans expose costly scene work without recording arguments or claiming additive times',()=>{
 let time=0;const prototype={computeBoundingSphere(value){time+=8;return value}},original=prototype.computeBoundingSphere,probe=installGlCallProfiler([],{now:()=>time});
 probe.instrumentCpu(prototype,'computeBoundingSphere','skinned-sphere');assert.equal(probe.frame(1,'first-draw',()=>prototype.computeBoundingSphere('secret geometry')), 'secret geometry');
 const phase=probe.snapshot(1).phases['first-draw'];assert.deepEqual(phase.cpuMethods,[{method:'skinned-sphere',calls:1,totalMs:8,maxMs:8}]);assert.equal(phase.glMs,0);assert.ok(!JSON.stringify(phase).includes('secret'));
 probe.dispose();assert.equal(prototype.computeBoundingSphere,original);
});
