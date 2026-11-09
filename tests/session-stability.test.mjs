import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {DatabaseSync} from 'node:sqlite';
import {mapIdentity} from '../public/game/map-release.js';
import {movementFailure,correctedPosition,newestPlayer} from '../public/game/movement-sync.js';
import {facadeLayout} from '../public/game/facade-layout.js';
import {buildingDesign} from '../public/game/building-design.js';
const compiled=ts.transpileModule(fs.readFileSync('server/world-room.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replaceAll("'../public/game/persistent-precinct-activity.js'",JSON.stringify(new URL('../public/game/persistent-precinct-activity.js',import.meta.url).href)).replaceAll("'../public/game/precinct-navigation.js'",JSON.stringify(new URL('../public/game/precinct-navigation.js',import.meta.url).href)).replaceAll("'../public/game/map-region.js'",JSON.stringify(new URL('../public/game/map-region.js',import.meta.url).href)).replaceAll("'../public/game/map-release.js'",JSON.stringify(new URL('../public/game/map-release.js',import.meta.url).href)).replaceAll("'../public/game/map-save.js'",JSON.stringify(new URL('../public/game/map-save.js',import.meta.url).href)).replace("import { DurableObject } from 'cloudflare:workers';",'class DurableObject {constructor(ctx,env){this.ctx=ctx;this.env=env}}');
globalThis.WebSocketRequestResponsePair=class {};
const {WorldRoom,validMove}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
function fixture(){
 const row={id:'p',session_token:'token',name:'Test',handle:'test_player',life_json:'{"health":100}',revision:2,pos_lng:-.18,pos_lat:5.56,heading:0,driving:0,last_move_at:1000,place_id:'home'};
 const live={...row,revision:1,pos_lng:-.17995,last_move_at:2000},m={player:live,at:2000,savedAt:1000,dirty:true};
 let attachment=structuredClone(m);
 const sent=[],closes=[],ws={deserializeAttachment:()=>structuredClone(attachment),serializeAttachment:v=>attachment=structuredClone(v),send:v=>sent.push(JSON.parse(v)),close(code,reason){closes.push({code,reason})}};
 const ctx={setWebSocketAutoResponse(){},getWebSockets:()=>[],blockConcurrencyWhile:fn=>fn()};
 const db={prepare(sql){return {bind(...args){return {
  first:async()=>structuredClone(row),
  run:async()=>{
   const sqlite=new DatabaseSync(':memory:');
   try{
    sqlite.exec('CREATE TABLE players(pos_lng REAL,pos_lat REAL,heading REAL,last_move_at INTEGER,last_seen_at INTEGER,life_json TEXT,id TEXT,session_token TEXT,revision INTEGER)');
    sqlite.prepare('INSERT INTO players VALUES(?,?,?,?,?,?,?,?,?)').run(row.pos_lng,row.pos_lat,row.heading,row.last_move_at,0,row.life_json,row.id,row.session_token,row.revision);
    const result=sqlite.prepare(sql).run(...args);
    Object.assign(row,sqlite.prepare('SELECT * FROM players').get());
    return {meta:{changes:Number(result.changes)}};
   }finally{sqlite.close()}
  }
 }}}}};
 return {row,m,ws,sent,closes,room:new WorldRoom(ctx,{DB:db})};
}
test('routine life revisions preserve and save newer live movement without a correction',async()=>{const f=fixture();await f.room.save(f.ws,f.m);assert.equal(f.row.pos_lng,-.17995);assert.equal(f.row.last_move_at,2000);assert.equal(f.ws.deserializeAttachment().dirty,false);assert.equal(f.sent.filter(v=>v.type==='correct').length,0)});
test('explicit travel and arrests remain authoritative',async()=>{for(const arrested of [false,true]){const f=fixture();if(arrested)f.row.life_json='{"health":100,"arrested":true}';else {f.row.last_move_at=2100;f.row.pos_lng=-.21}await f.room.reload(f.ws,f.m,true);assert.equal(f.ws.deserializeAttachment().player.pos_lng,f.row.pos_lng);assert.equal(f.sent[0].type,'correct')}});
test('minor packet jitter is accepted but teleporting is still rejected',()=>{const f=fixture(),now=2300;assert.equal(validMove(f.m,{lng:-.17993,lat:5.56,heading:0},now),true);assert.equal(validMove(f.m,{lng:-.1,lat:5.56,heading:0},now),false)});
test('connection failure is not a location reset; explicit corrections align the car too',()=>{assert.equal(movementFailure(new Error('Live connection closed')),'offline');assert.equal(movementFailure({status:503,message:'Unavailable'}),'offline');assert.equal(movementFailure({code:'POSITION_CORRECTED'}),'corrected');assert.equal(movementFailure({status:400,message:'Move through the city to get there'}),'rejected');const s={self:{id:'p'},mode:'drive',carSpeed:30,carDrift:[5,1]};assert.equal(correctedPosition(s,{id:'other',lng:0,lat:0}),false);correctedPosition(s,{id:'p',lng:-.18,lat:5.56,heading:90});assert.deepEqual(s.position,s.carPosition);assert.equal(s.carSpeed,0);assert.deepEqual(s.carDrift,[0,0])});
test('facades vary deterministically while mapped roof shapes and colours take priority',()=>{const designs=Array.from({length:64},(_,seed)=>facadeLayout({seed,kind:'home',style:'plaster'}));assert.equal(new Set(designs.map(d=>d.window)).size,4);assert.ok(designs.some(d=>d.balcony));assert.ok(designs.some(d=>d.roof==='flat')&&designs.some(d=>d.roof==='pitched'));assert.equal(facadeLayout({seed:5,kind:'home',roofMapped:true,roof:'flat'}).roof,'flat');const f={geometry:{type:'Polygon',coordinates:[[[-.18,5.56],[-.1799,5.56],[-.1799,5.5601],[-.18,5.5601],[-.18,5.56]]]},properties:{'building:material':'brick','building:colour':'#c0c0c0','roof:colour':'#884433',height:9}};const d=buildingDesign(f);assert.equal(d.style,'brick');assert.equal(d.palette.wall,'#c0c0c0');assert.equal(d.palette.roof,'#884433');assert.equal(d.height,9);assert.deepEqual(facadeLayout(d),facadeLayout(buildingDesign(f)))});

test('late poll responses cannot resurrect a finished trip or undo a restart',()=>{const current={id:'p',revision:12,life:{transit:null}},old={id:'p',revision:11,life:{transit:{rideId:'old-trip'}}};assert.equal(newestPlayer(current,old),current);assert.equal(newestPlayer(current,{...old,revision:13}).revision,13);assert.equal(correctedPosition({self:current},{id:'p',revision:11,lng:-.18,lat:5.56}),false)});
test('WebSocket correction settles only its request and never triggers a second fetch',async t=>{
 const sockets=[];class Socket {constructor(){this.readyState=1;sockets.push(this)}send(data){this.last=JSON.parse(data)}close(code=1000){this.readyState=3;this.onclose?.({code})}}
 t.mock.timers.enable({apis:['setInterval','setTimeout']});
 t.mock.method(globalThis,'setTimeout',globalThis.setTimeout);
 const previous={document:globalThis.document,location:globalThis.location,WebSocket:globalThis.WebSocket};
 Object.assign(globalThis,{document:{hidden:false,addEventListener(){}},location:{href:'http://game.test',protocol:'http:'},WebSocket:Socket});
 const {createRealtime}=await import('../public/game/realtime.js');let corrections=0;const rt=createRealtime({onPlayers(){},onCorrection(){corrections++},onStatus(){}});
 try{rt.start();const s=sockets[0];s.onmessage({data:JSON.stringify({type:'welcome',room:'a',players:[]})});const move=rt.move({lng:-.18,lat:5.56,heading:0});const failed=assert.rejects(move,e=>e.code==='POSITION_CORRECTED');s.onmessage({data:JSON.stringify({type:'correct',seq:1,player:{id:'p',lng:-.18,lat:5.56}})});await failed;assert.equal(corrections,1);const next=rt.move({lng:-.18,lat:5.56,heading:0});s.onmessage({data:JSON.stringify({type:'ack',seq:2})});assert.equal((await next).type,'ack');s.onmessage({data:JSON.stringify({type:'correct',seq:1,player:{id:'p',lng:-.2,lat:5.56}})});assert.equal(corrections,1,'a late correction for a settled request is ignored');
 const retry=rt.move({lng:-.18,lat:5.56,heading:0});const rejected=assert.rejects(retry,/Slow down/);s.onmessage({data:JSON.stringify({type:'retry',seq:3})});await rejected;
 }finally{rt.close();Object.assign(globalThis,previous)}
});
test('facade textures are shared only while buildings are resident and released after streaming out',async()=>{
 const old=globalThis.document,ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})});
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
 try{const {createBuildingFacade}=await import('../public/game/building-facades.js'),{disposeScene}=await import('../public/game/render-utils.js');const position=[-.18,5.56],rings=[[position,[-.1799,5.56],[-.1799,5.5601],[-.18,5.5601],position]],design=buildingDesign({properties:{height:6,type:'house'},geometry:{type:'Polygon',coordinates:rings}}),data={position,rings,height:6,seed:design.seed,style:design.style,design,distance:30};
 const a=createBuildingFacade(data),b=createBuildingFacade(data);const material=a.group.children.find(m=>m.material?.userData.refs)?.material;assert.ok(material);assert.equal(material.userData.refs,2);let freed=0;material.map.addEventListener('dispose',()=>freed++);disposeScene(a.group);assert.equal(freed,0);disposeScene(b.group);assert.equal(freed,1);const c=createBuildingFacade(data);assert.notEqual(c.group.children.find(m=>m.material?.userData.refs)?.material,material);disposeScene(c.group);
 }finally{globalThis.document=old}
});
test('task-based workers can move between assignments and still cannot teleport',()=>{
 const f=fixture();f.m.player.life_json=JSON.stringify({health:100,shift:{version:2,jobId:'police'}});
 assert.equal(validMove(f.m,{lng:-.17993,lat:5.56,heading:0},2300),true);
 assert.equal(validMove(f.m,{lng:-.1,lat:5.56,heading:0},2300),false);
});

test('validated auto-drive speeds allow fast-forward without allowing walking teleports',async()=>{
 const f=fixture(),now=2300;f.m.player.driving=1;
 for(const rate of [4,8]){f.m.player.life_json=JSON.stringify({health:100,drivingSince:2000,autoDriveRate:rate});assert.equal(validMove(f.m,{lng:f.m.player.pos_lng+rate*.000045,lat:5.56,heading:90},now),true)}
 f.m.player.driving=0;assert.equal(validMove(f.m,{lng:f.m.player.pos_lng+.00036,lat:5.56,heading:90},now),false);
 f.m.player.driving=1;assert.equal(validMove(f.m,{lng:-.1,lat:5.56,heading:90},now),false);
 f.row.driving=1;f.row.life_json=JSON.stringify({health:100,autoDriveRate:8});await f.room.reload(f.ws,f.m);assert.equal(JSON.parse(f.ws.deserializeAttachment().player.life_json).autoDriveRate,8);
});

test('saved resting state stops WebSocket movement and discards pending steps',async()=>{
 for(const kind of ['sleep','relax']){
  const f=fixture();f.row.life_json=JSON.stringify({health:100,rest:{kind,placeId:'home',startedAt:1}});
  await f.room.reload(f.ws,f.m,true);const m=f.ws.deserializeAttachment();
  assert.equal(m.dirty,false);assert.equal(JSON.parse(m.player.life_json).rest.kind,kind);
  assert.equal(validMove(m,{lng:-.179999,lat:5.56,heading:0},3000),false);
 }
});

test('entering a nearby venue does not discard newer movement at the next checkpoint',async()=>{
 const f=fixture();f.row.place_id='church';await f.room.save(f.ws,f.m);
 assert.equal(f.row.pos_lng,-.17995);assert.equal(f.sent.filter(v=>v.type==='correct').length,0);
});
test('idle checkpoint does not issue a position correction for a routine life update',async()=>{
 const f=fixture();const idle={...f.m,dirty:false};f.ws.serializeAttachment(idle);await f.room.save(f.ws,idle);
 assert.equal(f.sent.length,0);
});
test('queued sync uses the latest attachment, not the pre-checkpoint snapshot',async()=>{
 const f=fixture();const initial=f.ws.deserializeAttachment();initial.room='accra:9:6';f.ws.serializeAttachment(initial);
 f.room.ctx.blockConcurrencyWhile=async fn=>{const latest=f.ws.deserializeAttachment();latest.player.pos_lng=-.17988;latest.at=4000;latest.savedAt=3000;latest.dirty=true;f.row.pos_lng=-.17990;f.row.last_move_at=3000;f.ws.serializeAttachment(latest);return fn()};
 await f.room.webSocketMessage(f.ws,JSON.stringify({type:'sync',seq:7}));
 assert.equal(f.ws.deserializeAttachment().player.pos_lng,-.17988);assert.equal(f.ws.deserializeAttachment().at,4000);
});
test('correction from before an accepted arrival cannot move the player back',()=>{
 const s={self:{id:'p',revision:3,positionAt:8000},position:[-.2,5.6]};
 assert.equal(correctedPosition(s,{id:'p',revision:3,positionAt:7000,lng:-.18,lat:5.56}),false);assert.deepEqual(s.position,[-.2,5.6]);
});


test('incompatible saved socket attachment cannot move or checkpoint a player',async()=>{
 const f=fixture(),m=f.ws.deserializeAttachment();m.mapRelease={id:'other-map',sourceSha256:'f'.repeat(64)};f.ws.serializeAttachment(m);
 assert.equal(validMove(m,{lng:-.17993,lat:5.56,heading:0},2300),false);
 await f.room.webSocketMessage(f.ws,JSON.stringify({type:'move',seq:1,lng:-.17993,lat:5.56,heading:0}));
 assert.equal(f.closes.at(-1).code,4004);assert.deepEqual(f.sent,[]);
 await f.room.save(f.ws,m);assert.equal(f.row.pos_lng,-.18);assert.equal(f.row.last_move_at,1000);
 await f.room.webSocketClose(f.ws,4004,'Map release changed');assert.equal(f.row.pos_lng,-.18,'close cannot flush incompatible pending movement');
});


test('D1 provenance changes cannot be overwritten by a queued compatible socket',async()=>{
 const f=fixture();
 f.m.player.revision=f.row.revision;f.ws.serializeAttachment(f.m);
 const future={id:'accra-next',sourceSha256:'b'.repeat(64)};
 f.row.life_json=JSON.stringify({mapRelease:future,health:100,inventory:{rice:3},home:'osu',rest:{kind:'sleep'}});
 const saved=f.row.life_json,position=f.row.pos_lng;
 await f.room.save(f.ws,f.m);
 assert.equal(f.row.life_json,saved);assert.equal(f.row.pos_lng,position);
 assert.equal(f.ws.deserializeAttachment().dirty,false);
 assert.equal(f.closes.at(-1).code,4005);assert.equal(f.sent.length,0);
});
test('current saved provenance survives compact reload and movement checkpoint',async()=>{
 const f=fixture();f.row.life_json=JSON.stringify({mapRelease:mapIdentity(),health:100,inventory:{rice:3}});
 await f.room.save(f.ws,f.m);
 assert.deepEqual(JSON.parse(f.row.life_json).mapRelease,mapIdentity());
 assert.deepEqual(JSON.parse(f.ws.deserializeAttachment().player.life_json).mapRelease,mapIdentity());
 assert.deepEqual(JSON.parse(f.row.life_json).inventory,{rice:3});
});
