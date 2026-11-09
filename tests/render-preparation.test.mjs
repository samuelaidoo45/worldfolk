import test from 'node:test';
import assert from 'node:assert/strict';
import {createPreparationQueue,landmarkDetail,humanDetail} from '../public/game/render-preparation.js';
import {planLandmarkStream} from '../public/game/world-streaming.js';
const flush=()=>new Promise(r=>setImmediate(r));
test('preparation only starts on a frame pump, deduplicates, and permits one active job',async()=>{
 let done,started=0,time=0;const q=createPreparationQueue({now:()=>time});const a=q.enqueue('a',()=>{started++;return new Promise(r=>done=r)});assert.equal(q.enqueue('a',()=>assert.fail()),a);const b=q.enqueue('b',()=>started++);
 assert.equal(started,0);q.pump();q.pump();assert.equal(started,1);time=35;done();assert.equal(await a,true);await flush();q.pump();assert.equal(await b,true);await flush();assert.equal(started,2);assert.equal(q.snapshot().maxMs,35);assert.equal(q.snapshot().completed,2);
});
test('travel/disposal invalidates queued and completing jobs without hanging callers',async()=>{
 const q=createPreparationQueue();let current=true,done;const a=q.enqueue('a',()=>new Promise(r=>done=r),()=>current),b=q.enqueue('b',()=>assert.fail(),()=>current);q.pump();current=false;done();assert.equal(await a,false);await flush();q.pump();assert.equal(await b,false);const c=q.enqueue('c',()=>assert.fail());q.close();assert.equal(await c,false);assert.equal(await q.enqueue('d',()=>{}),false);
});
test('preparation errors leave the queue usable and are reported',async()=>{
 const q=createPreparationQueue(),a=q.enqueue('bad',()=>{throw Error('driver unavailable')});q.pump();assert.equal(await a,false);await flush();const b=q.enqueue('good',()=>{});q.pump();assert.equal(await b,true);await flush();assert.equal(q.snapshot().failed,1);
});
test('opt-in job attribution separates submission from asynchronous wait and stays bounded',async()=>{
 let time=0,done;
 const q=createPreparationQueue({now:()=>time,captureSubmissions:true});
 const first=q.enqueue('asset-key',()=>{time+=20;return new Promise(r=>done=r)},()=>true,'shaders:landmark:mall:near');
 q.pump();time+=900;done();await first;await flush();
 assert.equal(q.snapshot().lastSubmitMs,20);assert.equal(q.snapshot().lastMs,920);
 assert.deepEqual(q.snapshot().recentSubmissions,[{label:'shaders:landmark:mall:near',submittedAtMs:0,submitMs:20}]);
 for(let i=0;i<24;i++){
  const p=q.enqueue(i,()=>{time+=30+i},()=>true,'texture-upload');q.pump();await p;await flush();
 }
 const snapshot=q.snapshot();assert.equal(snapshot.recentSubmissions.length,8);assert.equal(snapshot.slowestSubmissions.length,8);
 assert.equal(snapshot.slowestSubmissions[0].submitMs,53);
 snapshot.slowestSubmissions[0].label='mutated';assert.equal(q.snapshot().slowestSubmissions[0].label,'texture-upload');
 const secret=q.enqueue({},()=>{time+=100},()=>true,'https://host/?token=private');q.pump();await secret;await flush();
 assert.equal(q.snapshot().recentSubmissions.at(-1).label,'graphics');assert.ok(!JSON.stringify(q.snapshot()).includes('private'));
 const normal=createPreparationQueue({now:()=>time}),job=normal.enqueue('plain',()=>{time+=100});normal.pump();await job;await flush();
 assert.equal(normal.snapshot().recentSubmissions,undefined,'ordinary gameplay does not retain attribution history');
});
test('building-edge and human LOD thresholds have hysteresis and protect close views',()=>{
 const building={width:80,depth:60};assert.equal(landmarkDetail(building,80,'medium'),'near');assert.equal(landmarkDetail(building,145,'near'),'near');assert.equal(landmarkDetail(building,145,'medium'),'medium');assert.equal(landmarkDetail(building,200),'medium');assert.equal(landmarkDetail(building,140,'near',{mobile:true}),'medium');
 assert.equal(humanDetail(10,'medium'),'near');assert.equal(humanDetail(30,'near'),'near');assert.equal(humanDetail(30,'medium'),'medium');assert.equal(humanDetail(40),'medium');
});
test('stream budget uses requested detail cost and schedules atomic detail replacement',()=>{
 const item={data:{id:'a',position:[0,0]},model:{},detail:'near',desiredDetail:'medium',cost:{vertices:200000,draws:80},costs:{medium:{vertices:30000,draws:12}}},plan=planLandmarkStream([item],[0,0]);assert.equal(plan.next,item);assert.deepEqual(plan.usage,{models:1,vertices:30000,draws:12});item.detail='medium';assert.equal(planLandmarkStream([item],[0,0]).next,undefined);
});
