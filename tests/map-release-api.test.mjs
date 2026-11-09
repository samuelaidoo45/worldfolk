// Read-only compatibility/authentication probes: no cookies, accounts or SQL writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {ACTIVE_MAP_RELEASE,mapReleaseHeaders,mapReleaseCompatible} from '../public/game/map-release.js';

const base=process.env.GAME_TEST_URL||'http://127.0.0.1:3001';
const url=new URL(base);
assert.ok(url.protocol==='http:'&&url.hostname==='127.0.0.1'&&url.port&&url.pathname==='/'&&!url.search&&!url.hash&&!url.username&&!url.password,'Use an explicit local preview');

test('HTTP release mismatch is rejected and compatible clients still need authentication',async()=>{
 const legacyStatus=mapReleaseCompatible(null)?401:409;
 for(const [name,headers,expected] of [
  ['wrong version',{'X-World-Map':'other-map','X-World-Map-Source':ACTIVE_MAP_RELEASE.sourceSha256},409],
  ['wrong source',{'X-World-Map':ACTIVE_MAP_RELEASE.id,'X-World-Map-Source':'f'.repeat(64)},409],
  ['partial identity',{'X-World-Map':ACTIVE_MAP_RELEASE.id},409],
  ['current',mapReleaseHeaders(),401],['untagged legacy',{},legacyStatus],
 ]){
  const response=await fetch(base+'/api/game',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({type:'heartbeat'})});
  assert.equal(response.status,expected,name);assert.equal(response.headers.get('X-World-Map'),ACTIVE_MAP_RELEASE.id);
  const body=await response.json();if(expected===409)assert.equal(body.code,'MAP_RELEASE_MISMATCH');
 }
 const state=await fetch(base+'/api/game');assert.equal(state.status,200);assert.equal(state.headers.get('X-World-Map-Source'),ACTIVE_MAP_RELEASE.sourceSha256);
});

test('compatible release does not bypass same-origin and JSON checks',async()=>{
 const foreign=await fetch(base+'/api/game',{method:'POST',headers:{...mapReleaseHeaders(),'Content-Type':'application/json',Origin:'https://other.invalid'},body:'{}'});
 assert.equal(foreign.status,403);
 const plain=await fetch(base+'/api/game',{method:'POST',headers:{...mapReleaseHeaders(),'Content-Type':'text/plain'},body:'{}'});
 assert.equal(plain.status,415);
});

test('WebSocket handshake rejects another release and preserves authentication/origin requirements',async()=>{
 for(const [query,origin,expected] of [
  ['?mapRelease=other-map&mapSource='+ACTIVE_MAP_RELEASE.sourceSha256,base,409],
  ['?mapRelease='+ACTIVE_MAP_RELEASE.id+'&mapSource='+ACTIVE_MAP_RELEASE.sourceSha256,base,401],
  ['',base,mapReleaseCompatible(null)?401:409],
  ['?mapRelease='+ACTIVE_MAP_RELEASE.id+'&mapSource='+ACTIVE_MAP_RELEASE.sourceSha256,'https://other.invalid',403],
 ])await new Promise((resolve,reject)=>{
  let settled=false;
  const socket=new WebSocket(base.replace('http','ws')+'/api/realtime'+query,{headers:{Origin:origin}});
  const timer=setTimeout(()=>{settled=true;socket.terminate();reject(Error('Handshake timeout'))},5000);
  socket.on('error',error=>{if(!settled){clearTimeout(timer);settled=true;reject(error)}});
  socket.on('unexpected-response',(_,response)=>{clearTimeout(timer);settled=true;response.resume();socket.terminate();try{assert.equal(response.statusCode,expected);resolve()}catch(error){reject(error)}});
  socket.on('open',()=>{clearTimeout(timer);settled=true;socket.close();reject(Error('Unauthenticated socket accepted'))});
 });
});
