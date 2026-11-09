import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ACTIVE_MAP_RELEASE,LEGACY_MAP_SOURCE_SHA256,mapIdentity,mapReleaseCompatible,assertMapRelease,mapReleaseHeaders,readMapReleaseHeaders,mapDataRoot,mapAssetPath} from '../public/game/map-release.js';
import {ACCRA_BOUNDS,inAccra} from '../public/game/map-region.js';
import {createRealtime} from '../public/game/realtime.js';

test('current release agrees with published source, tiles, routing and movement envelope',()=>{
 const manifest=JSON.parse(fs.readFileSync(new URL('../public'+ACTIVE_MAP_RELEASE.basePath+'/manifest.json',import.meta.url)));
 assert.equal(ACTIVE_MAP_RELEASE.sourceSha256,manifest.sourceSha256);
 assert.deepEqual(ACTIVE_MAP_RELEASE.bounds,manifest.bounds);assert.ok(Object.isFrozen(ACTIVE_MAP_RELEASE)&&Object.isFrozen(ACTIVE_MAP_RELEASE.bounds));
 assert.deepEqual(Object.values(ACCRA_BOUNDS),manifest.bounds);
 const [w,s,e,n]=manifest.bounds;
 for(const p of [[w,s],[e,n],[-.18,5.6]])assert.equal(inAccra(...p),true);
 for(const p of [[w-.000001,s],[e,n+.000001],[NaN,5.6]])assert.equal(inAccra(...p),false);
 assert.equal(mapAssetPath('graph.bin'),ACTIVE_MAP_RELEASE.basePath+'/graph.bin');
 for(const name of ['../graph.bin','https://other.test/graph.bin','/graph.bin','places.json?other=1'])assert.throws(()=>mapAssetPath(name),/Unknown/);
 assert.equal(mapDataRoot({mapData:ACTIVE_MAP_RELEASE.basePath}),ACTIVE_MAP_RELEASE.basePath);
 assert.equal(mapDataRoot({imagery:null}),ACTIVE_MAP_RELEASE.basePath);
 assert.throws(()=>mapDataRoot({mapData:'https://other.test/maps'}),e=>e.code==='MAP_RELEASE_MISMATCH');
});

test('version checks permit untagged legacy only for exact v1 and reject mixed or partial identities',()=>{
 const next={id:'accra-next',sourceSha256:'f'.repeat(64)};
 const legacy={id:'accra-v1',sourceSha256:LEGACY_MAP_SOURCE_SHA256};
 assert.equal(mapReleaseCompatible(null,legacy),true);
 assert.equal(mapReleaseCompatible({},next),false);
 assert.equal(mapReleaseCompatible({id:next.id,sourceSha256:next.sourceSha256},next),true);
 assert.equal(mapReleaseCompatible(null,{...ACTIVE_MAP_RELEASE,sourceSha256:next.sourceSha256}),false);
 for(const identity of [{id:'accra-v1'},{sourceSha256:ACTIVE_MAP_RELEASE.sourceSha256},{id:next.id,sourceSha256:ACTIVE_MAP_RELEASE.sourceSha256},{id:'accra-v1',sourceSha256:next.sourceSha256},{id:'',sourceSha256:''}]){
  assert.equal(mapReleaseCompatible(identity),false);assert.throws(()=>assertMapRelease(identity),e=>e.code==='MAP_RELEASE_MISMATCH'&&e.status===409);
 }
 assert.deepEqual(readMapReleaseHeaders(new Headers(mapReleaseHeaders())),mapIdentity());
 assert.doesNotThrow(()=>assertMapRelease(readMapReleaseHeaders(new Headers(mapReleaseHeaders()))));
});

test('socket welcome mismatch stops reconnects and never publishes another map’s players',async t=>{
 t.mock.timers.enable({apis:['setInterval','setTimeout']});
 const saved={document:globalThis.document,location:globalThis.location,WebSocket:globalThis.WebSocket};
 const sockets=[],publications=[],mismatches=[];
 class Socket{constructor(url){this.url=new URL(url);this.readyState=1;sockets.push(this)}send(){}close(code){this.readyState=3;this.onclose?.({code})}}
 Object.assign(globalThis,{document:{hidden:false,addEventListener(){}},location:{href:'https://game.test/game/',protocol:'https:'},WebSocket:Socket});
 const rt=createRealtime({onPlayers:p=>publications.push(p),onCorrection(){},onStatus(){},onMapMismatch:message=>mismatches.push(message)});
 try{
  rt.start();assert.equal(sockets[0].url.searchParams.get('mapRelease'),ACTIVE_MAP_RELEASE.id);assert.equal(sockets[0].url.searchParams.get('mapSource'),ACTIVE_MAP_RELEASE.sourceSha256);
  sockets[0].onmessage({data:JSON.stringify({type:'welcome',room:'wrong',mapRelease:{id:'other-map',sourceSha256:'f'.repeat(64)},players:[{id:'must-not-publish'}]})});
  assert.equal(rt.connected,false);assert.deepEqual(publications,[]);assert.ok(mismatches.length>=1);
  t.mock.timers.tick(60000);assert.equal(sockets.length,1);await assert.rejects(rt.move({lng:-.18,lat:5.6}),/unavailable/);
 }finally{rt.close();Object.assign(globalThis,saved)}
});

test('route worker rejects a mismatched graph URL before fetching',async()=>{
 const saved={self:globalThis.self,fetch:globalThis.fetch};let fetched=0;const messages=[];
 Object.assign(globalThis,{self:{location:{origin:'https://game.test'},postMessage:data=>messages.push(data)},fetch:async()=>{fetched++;throw Error('fixture fetch blocked')}});
 try{
  await import('../public/game/map-worker.js?release-test');
  for(const graphUrl of ['https://other.test/graph.bin','https://game.test/maps/other/graph.bin'])await self.onmessage({data:{id:1,from:[-.18,5.6],to:[-.17,5.6],graphUrl}});
  assert.equal(fetched,0);assert.ok(messages.every(m=>/Reload/.test(m.error)));
  await self.onmessage({data:{id:2,from:[-.18,5.6],to:[-.17,5.6],graphUrl:'https://game.test'+mapAssetPath('graph.bin')}});
  assert.equal(fetched,1);assert.match(messages.at(-1).error,/fixture fetch blocked/);
 }finally{Object.assign(globalThis,saved)}
});
