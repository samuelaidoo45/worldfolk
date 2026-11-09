import {VALCO_MAIN_TREE} from '../public/game/valco-main-tree-data.js';
import {VALCO_ROADSIDE_PAVING} from '../public/game/valco-roadside-paving-data.js';
import {VALCO_ROADSIDE_UTILITY} from '../public/game/valco-roadside-utility-data.js';
import {VALCO_MAIN_FORECOURT} from '../public/game/valco-main-forecourt-data.js';
import {VALCO_SUPERMARKET_MAIN} from '../public/game/valco-supermarket-main-data.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {VALCO_SUPERMARKET_ENTRANCE} from '../public/game/valco-supermarket-entrance-data.js';
import {offsetMetres} from '../public/game/motion.js';
import {startingPlace} from '../public/game/city-places.js';
import {VALCO_PWD_LINK} from '../public/game/valco-pwd-link-data.js';
import {floorHeight} from '../public/game/precinct-navigation.js';
import {distanceMetres} from '../public/game/motion.js';
import {landmarkArrival} from '../public/game/landmark-arrival.js';
// Actual application handlers, signed-in accounts, D1 and WorldRoom sockets.
// Everything is synthetic in an ephemeral workerd instance; no saved local DB.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare,Log,LogLevel} from 'miniflare';
import {persistentPrecinctActivity,restoredPrecinctActivity} from '../public/game/persistent-precinct-activity.js';
import {mapReleaseHeaders} from '../public/game/map-release.js';

const fixtureActivityId=process.env.WORLDFOLK_ACTIVITY_FIXTURE_ID||'finance-frontage-photo';
const base='http://activity-fixture.invalid',spot=persistentPrecinctActivity(fixtureActivityId);
if(!spot)throw Error('Choose an existing persistent activity for the disposable fixture');
const fixturePlaceId=process.env.WORLDFOLK_ACTIVITY_FIXTURE_PLACE_ID||'independence-finance-visit';
const password='Disposable activity fixture 2026!';
let mf,db;
before(async()=>{
 const bundled=await build({stdin:{contents:`
 import {GET,POST} from './app/api/game/route.ts';
 import {POST as auth} from './app/api/auth/route.ts';
 import {loadPlayer} from './server/player-session.ts';
 import {WorldRoom,playerHeader,roomFor} from './server/world-room.ts';
 export {WorldRoom};
 export default {async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/api/auth')return auth(request);
  if(path==='/socket'||path==='/checkpoint'){
   const player=await loadPlayer(env.DB,request);
   if(!player?.handle)return new Response('Sign in',{status:401});
   const room=env.ROOMS.get(env.ROOMS.idFromName('fixture'));
   if(path==='/checkpoint')return room.fetch('https://room/checkpoint',{method:'POST',body:JSON.stringify({id:player.id,token:player.session_token,persist:true})});
   return room.fetch('https://room',{
    headers:{Upgrade:'websocket','X-World-Player':playerHeader(player),'X-World-Room':roomFor(player.pos_lng,player.pos_lat)}});
  }
  return request.method==='GET'?GET(request):POST(request);
 }};`,resolveDir:process.cwd(),sourcefile:'disposable-activity-worker.ts',loader:'ts'},bundle:true,
  format:'esm',platform:'neutral',external:['cloudflare:workers','node:crypto'],write:false,logLevel:'silent'});
 mf=new Miniflare({modules:true,script:bundled.outputFiles[0].text,compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
  d1Databases:['DB'],d1Persist:false,durableObjects:{ROOMS:'WorldRoom'},durableObjectsPersist:false,
  host:'127.0.0.1',port:0,log:new Log(LogLevel.NONE)});
 db=await mf.getD1Database('DB');
 for(const name of (await readdir('drizzle')).filter(n=>/^\d+.*\.sql$/.test(n)).sort()){
  const sql=await readFile('drizzle/'+name,'utf8');
  for(const statement of sql.split('--> statement-breakpoint').filter(s=>s.trim()))await db.prepare(statement).run();
 }
});
after(async()=>{await mf?.dispose()});
async function call(path,cookie,body,origin=base){
 const response=await mf.dispatchFetch(base+path,{method:body?'POST':'GET',headers:{...mapReleaseHeaders(),
  ...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json',Origin:origin}:{})},body:body?JSON.stringify(body):undefined});
 return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
async function user(name,position=spot.position,elevation=spot.elevation){
 const r=await call('/api/auth',null,{action:'register',username:name,password,name:'Outdoor activity fixture'});
 assert.equal(r.status,201,JSON.stringify(r.body));
 const self=(await call('/api/game',r.cookie)).body.self;
 const life={...self.life,explorationPending:false,elevation,inventory:{rice:3},momo:75};
 await db.prepare("UPDATE players SET place_id=?,pos_lng=?,pos_lat=?,driving=0,last_move_at=?,life_json=?,revision=revision+1 WHERE id=?")
  .bind(fixturePlaceId,...position,Date.now()-10000,JSON.stringify(life),self.id).run();
 return {cookie:r.cookie,id:self.id,name};
}
async function socket(cookie){
 const response=await mf.dispatchFetch(base+'/socket',{headers:{Cookie:cookie,Upgrade:'websocket'}});
 assert.equal(response.status,101);const ws=response.webSocket,queue=[],waiting=[];
 ws.addEventListener('message',event=>{const m=JSON.parse(event.data);if(waiting.length)waiting.shift()(m);else queue.push(m)});ws.accept();
 const next=()=>queue.length?Promise.resolve(queue.shift()):new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Missing room packet')),5000);waiting.push(m=>{clearTimeout(timer);resolve(m)});
 });
 const welcome=await next();assert.equal(welcome.type,'welcome');return {ws,next,welcome};
}
test('signed-in catalogue activity survives reload, logout/login and vitals until explicit stop; other accounts cannot stop it',{timeout:60000},async()=>{
 const a=await user('outdoor_one'),b=await user('outdoor_two');
 assert.equal((await call('/api/game',null,{type:'precinct-activity-start',activityId:spot.id})).status,401);
 assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:'unknown'})).status,400);
 assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:spot.id},'https://wrong.example')).status,403);
 const started=await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:spot.id,playerId:b.id,lng:0,lat:0});
 assert.equal(started.status,200,JSON.stringify(started.body));const saved=started.body.self.life.precinctActivity;
 assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:spot.id})).status,400);
 assert.equal(saved.id,spot.id);assert.equal((await call('/api/game',b.cookie)).body.self.life.precinctActivity,null);
 assert.equal((await call('/api/game',b.cookie,{type:'precinct-activity-end',playerId:a.id})).status,200);
 assert.deepEqual((await call('/api/game',a.cookie)).body.self.life.precinctActivity,saved);
 assert.equal((await call('/api/game',a.cookie,{type:'move',lng:spot.position[0]+.000001,lat:spot.position[1],heading:0,elevation:spot.elevation})).status,400);
 assert.equal((await call('/api/game',a.cookie,{type:'vehicle',enter:true})).status,400);
 assert.deepEqual((await call('/api/game',a.cookie,{type:'vitals'})).body.self.life.precinctActivity,saved);
 assert.equal((await call('/api/auth',a.cookie,{action:'logout'})).status,200);
 const login=await call('/api/auth',null,{action:'login',username:a.name,password});assert.equal(login.status,200);
 const resumed=(await call('/api/game',login.cookie)).body.self;
 assert.deepEqual(resumed.life.precinctActivity,saved);assert.equal(restoredPrecinctActivity(saved,[resumed.lng,resumed.lat],resumed.life.elevation).id,spot.id);
 assert.deepEqual(resumed.life.inventory,{rice:3});assert.equal(resumed.life.momo,75);assert.equal(resumed.money,100000);
 const ended=await call('/api/game',login.cookie,{type:'precinct-activity-end'});assert.equal(ended.status,200);assert.equal(ended.body.self.life.precinctActivity,null);
 assert.equal((await call('/api/game',login.cookie,{type:'precinct-activity-end'})).status,200,'stop is idempotent');
 assert.equal((await call('/api/game',login.cookie,{type:'move',lng:spot.position[0]+.000001,lat:spot.position[1],heading:0,elevation:spot.elevation})).status,200);
});
test('actual compact WorldRoom attachment preserves the activity movement lock',{timeout:30000},async()=>{
 const a=await user('outdoor_socket');assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:spot.id})).status,200);
 const live=await socket(a.cookie);assert.equal(live.welcome.players.find(p=>p.id===a.id).activityId,spot.id);
 try{
  live.ws.send(JSON.stringify({type:'move',seq:1,lng:spot.position[0]+.000001,lat:spot.position[1],heading:0,elevation:spot.elevation}));
  const packet=await live.next();assert.equal(packet.type,'correct');assert.equal(packet.player.lng,spot.position[0]);
  const stored=await db.prepare('SELECT life_json FROM players WHERE id=?').bind(a.id).first();assert.equal(JSON.parse(stored.life_json).precinctActivity.id,spot.id);
  assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-end'})).status,200);
  live.ws.send(JSON.stringify({type:'sync',seq:2}));assert.equal((await live.next()).type,'synced');
  await new Promise(resolve=>setTimeout(resolve,180));
  live.ws.send(JSON.stringify({type:'move',seq:3,lng:spot.position[0]+.000001,lat:spot.position[1],heading:0,elevation:spot.elevation}));
  assert.equal((await live.next()).type,'ack');
  const checkpoint=await call('/checkpoint',a.cookie);assert.equal(checkpoint.status,200);
 }finally{live.ws.close()}
 const row=await db.prepare('SELECT life_json,pos_lng FROM players WHERE id=?').bind(a.id).first();
 assert.equal(JSON.parse(row.life_json).precinctActivity,null,'later socket checkpoint cannot resurrect the stopped pose');
 assert.ok(Math.abs(row.pos_lng-(spot.position[0]+.000001))<1e-10);
});
test('real handler rejects distant, wrong-floor and driving starts; obsolete records can always be explicitly stopped',{timeout:30000},async()=>{
 const a=await user('outdoor_validation');
 await db.prepare('UPDATE players SET pos_lng=? WHERE id=?').bind(spot.position[0]+.01,a.id).run();
 assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:spot.id})).status,400);
 await db.prepare("UPDATE players SET pos_lng=?,life_json=json_set(life_json,'$.elevation',2) WHERE id=?").bind(spot.position[0],a.id).run();
 assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:spot.id})).status,400);
 await db.prepare("UPDATE players SET driving=1,life_json=json_set(life_json,'$.elevation',?) WHERE id=?").bind(spot.elevation,a.id).run();
 assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:spot.id})).status,400);
 await db.prepare("UPDATE players SET driving=0,life_json=json_set(life_json,'$.precinctActivity',json(?)) WHERE id=?")
  .bind(JSON.stringify({id:'removed-fixture-activity',startedAt:1}),a.id).run();
 assert.equal((await call('/api/game',a.cookie,{type:'precinct-activity-end'})).status,200);
 assert.equal((await call('/api/game',a.cookie)).body.self.life.precinctActivity,null);
});


test('fresh signed-in world entry and later exploration use the canonical public arrival without resetting the life',{timeout:30000},async()=>{
 const registration=await call('/api/auth',null,{action:'register',username:'outdoor_arrival',password,name:'Arrival fixture'});
 assert.equal(registration.status,201);const cookie=registration.cookie;
 const before=(await call('/api/game',cookie)).body.self;assert.equal(before.life.explorationPending,true);
 const place=startingPlace(fixturePlaceId),arrival=landmarkArrival(place);assert.ok(place&&arrival);
 const started=await call('/api/game',cookie,{type:'start-exploring',placeId:fixturePlaceId});assert.equal(started.status,200,JSON.stringify(started.body));
 const self=started.body.self;assert.equal(self.placeId,fixturePlaceId);assert.equal(self.life.explorationPending,false);assert.equal(self.money,100000);
 assert.ok(Math.abs(self.lng-arrival.position[0])<1e-10&&Math.abs(self.lat-arrival.position[1])<1e-10);
 const continued=await call('/api/game',cookie,{type:'explore-place',placeId:fixturePlaceId});assert.equal(continued.status,200,JSON.stringify(continued.body));
 assert.equal(continued.body.self.money,self.money);assert.deepEqual(continued.body.self.life.inventory,self.life.inventory);assert.deepEqual(continued.body.self.life.properties,self.life.properties);assert.equal(continued.body.self.life.home,self.life.home);
 assert.ok(Math.abs(continued.body.self.lng-arrival.position[0])<1e-10&&Math.abs(continued.body.self.lat-arrival.position[1])<1e-10);
});

test('signed-in Valco Drive round trip retains activity, route elevation and belongings',{timeout:60000},async()=>{
 const activity=persistentPrecinctActivity('valco-service-frontage-photo'),route=VALCO_PWD_LINK.route;
 const a=await user('outdoor_valco_route',route[0],floorHeight(route[0]));
 const walk=async (cookie,points)=>{
  let start=points[0],elevation=floorHeight(start);
  for(const end of points.slice(1)){
   const steps=Math.ceil(distanceMetres(start,end)/2.5);
   for(let i=1;i<=steps;i++){
    const point=i===steps?end:start.map((v,j)=>v+(end[j]-v)*i/steps);
    elevation=floorHeight(point,elevation);
    await new Promise(resolve=>setTimeout(resolve,185));
    const r=await call('/api/game',cookie,{type:'move',lng:point[0],lat:point[1],heading:0,elevation});
    assert.equal(r.status,200,JSON.stringify({point,elevation,result:r.body}));
   }
   start=end;
  }
  return elevation;
 };
 assert.equal(await walk(a.cookie,route),activity.elevation);
 const started=await call('/api/game',a.cookie,{type:'precinct-activity-start',activityId:activity.id});
 assert.equal(started.status,200,JSON.stringify(started.body));
 const saved=started.body.self.life.precinctActivity;
 assert.equal((await call('/api/auth',a.cookie,{action:'logout'})).status,200);
 const login=await call('/api/auth',null,{action:'login',username:a.name,password});assert.equal(login.status,200);
 const resumed=(await call('/api/game',login.cookie)).body.self;
 assert.deepEqual([resumed.lng,resumed.lat],route.at(-1));
 assert.deepEqual(resumed.life.precinctActivity,saved);
 assert.equal(restoredPrecinctActivity(saved,[resumed.lng,resumed.lat],resumed.life.elevation)?.id,activity.id);
 assert.equal((await call('/api/game',login.cookie,{type:'precinct-activity-end'})).status,200);
 assert.equal(await walk(login.cookie,[...route].reverse()),floorHeight(route[0]));
 const returned=(await call('/api/game',login.cookie)).body.self;
 assert.deepEqual([returned.lng,returned.lat],route[0]);
 assert.equal(returned.life.elevation,floorHeight(route[0]));
 assert.equal(returned.life.precinctActivity,null);
 assert.deepEqual(returned.life.inventory,{rice:3});
 assert.equal(returned.life.momo,75);
 assert.equal(returned.money,100000);
});

// This synthetic account and all D1 rows exist only inside this fixture.
test('supermarket exterior steps persist the authoritative floor through sign out and resume',{timeout:30000},async()=>{
 const entrance=VALCO_SUPERMARKET_ENTRANCE,first=entrance.steps[0];
 const start=offsetMetres(first.position,entrance.normal[0]*.35,entrance.normal[1]*.35);
 const account=await user('outdoor_valco_annex',start,0);
 let cookie=account.cookie,elevation=0;
 const walk=async points=>{for(const point of points){
  elevation=floorHeight(point,elevation);assert.notEqual(elevation,null);
  await new Promise(resolve=>setTimeout(resolve,185));
  const moved=await call('/api/game',cookie,{type:'move',lng:point[0],lat:point[1],heading:180,elevation});
  assert.equal(moved.status,200,JSON.stringify(moved.body));assert.equal((await call('/api/game',cookie)).body.self.life.elevation,elevation);
 }};
 await walk(entrance.steps.map(s=>s.position));assert.equal(elevation,.54);
 const landing=entrance.steps.at(-1).position;
 await new Promise(resolve=>setTimeout(resolve,185));
 const legacy=await user('outdoor_valco_legacy',landing,0);
 const recovered=await call('/api/game',legacy.cookie,{type:'move',lng:landing[0],lat:landing[1],heading:180,elevation:.54});assert.equal(recovered.status,200,JSON.stringify(recovered.body));assert.equal((await call('/api/game',legacy.cookie)).body.self.life.elevation,.54);
 const forged=await call('/api/game',cookie,{type:'move',lng:landing[0],lat:landing[1],heading:180,elevation:1});assert.equal(forged.status,400);
 assert.equal((await call('/api/auth',cookie,{action:'logout'})).status,200);
 const login=await call('/api/auth',null,{action:'login',username:account.name,password});assert.equal(login.status,200);cookie=login.cookie;
 const resumed=(await call('/api/game',cookie)).body.self;assert.deepEqual([resumed.lng,resumed.lat],landing);assert.equal(resumed.life.elevation,.54);
 await walk([...entrance.steps.slice(0,-1)].reverse().map(s=>s.position).concat([start]));assert.equal(elevation,0);
 const returned=(await call('/api/game',cookie)).body.self;assert.deepEqual([returned.lng,returned.lat],start);assert.equal(returned.life.elevation,0);assert.deepEqual(returned.life.inventory,{rice:3});assert.equal(returned.money,100000);assert.equal(returned.life.momo,75);
});

test('saved ground position inside the added supermarket recovers and persists without losing belongings',{timeout:30000},async()=>{
 const context=JSON.parse(await readFile('tests/fixtures/independence-neighbourhood-context.json','utf8')),main=VALCO_SUPERMARKET_MAIN;
 const inside=main.supplement[0].rings[0].slice(0,-1).reduce((p,q)=>p.map((v,k)=>v+q[k]/(main.supplement[0].rings[0].length-1)),[0,0]);
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});physics.refresh(inside,true);assert.ok(physics.collision(inside,.7,0));
 const open=physics.findOpen(inside,.7);assert.equal(physics.collision(open,.7,0),null);assert.ok(distanceMetres(inside,open)<35);
 const account=await user('legacy_valco_main_save',inside,0);
 const moved=await call('/api/game',account.cookie,{type:'move',lng:open[0],lat:open[1],heading:90,elevation:0,spawnCorrection:true});assert.equal(moved.status,200,JSON.stringify(moved.body));
 assert.equal((await call('/api/auth',account.cookie,{action:'logout'})).status,200);
 const login=await call('/api/auth',null,{action:'login',username:account.name,password});assert.equal(login.status,200);
 const resumed=(await call('/api/game',login.cookie)).body.self;assert.deepEqual([resumed.lng,resumed.lat],open);assert.equal(resumed.life.elevation,0);assert.deepEqual(resumed.life.inventory,{rice:3});assert.equal(resumed.life.momo,75);assert.equal(resumed.money,100000);
});

// Actual handler/session persistence against this fixture's disposable D1 only.
test('main supermarket six-rise landing survives sign out and localized ground-save recovery',{timeout:30000},async()=>{
 const porch=VALCO_SUPERMARKET_MAIN.porch,first=porch.steps.at(-1),start=offsetMetres(first.position,porch.normal[0]*.55,porch.normal[1]*.55),account=await user('outdoor_main_porch',start,0);let cookie=account.cookie,elevation=0;
 const walk=async points=>{for(const pos of points){elevation=floorHeight(pos,elevation);assert.notEqual(elevation,null);await new Promise(resolve=>setTimeout(resolve,185));const result=await call('/api/game',cookie,{type:'move',lng:pos[0],lat:pos[1],heading:180,elevation});assert.equal(result.status,200,JSON.stringify(result.body));assert.equal((await call('/api/game',cookie)).body.self.life.elevation,elevation);}};
 await walk([...porch.steps].reverse().map(s=>s.position));assert.equal(elevation,.9);const landing=porch.steps[0].position;
 await new Promise(resolve=>setTimeout(resolve,185));const forged=await call('/api/game',cookie,{type:'move',lng:landing[0],lat:landing[1],heading:180,elevation:1.2});assert.equal(forged.status,400);
 assert.equal((await call('/api/auth',cookie,{action:'logout'})).status,200);const login=await call('/api/auth',null,{action:'login',username:account.name,password});assert.equal(login.status,200);cookie=login.cookie;const restored=(await call('/api/game',cookie)).body.self;assert.deepEqual([restored.lng,restored.lat],landing);assert.equal(restored.life.elevation,.9);
 const old=await user('old_main_porch_life',landing,0),recover=await call('/api/game',old.cookie,{type:'move',lng:landing[0],lat:landing[1],heading:180,elevation:.9});assert.equal(recover.status,200,JSON.stringify(recover.body));
 await walk(porch.steps.slice(1).map(s=>s.position).concat([start]));assert.equal(elevation,0);const returned=(await call('/api/game',cookie)).body.self;assert.deepEqual([returned.lng,returned.lat],start);assert.deepEqual(returned.life.inventory,{rice:3});assert.equal(returned.life.momo,75);assert.equal(returned.money,100000);
});

test('main forecourt photo visit walks in, persists across login, stops explicitly and returns without losing belongings',{timeout:30000},async()=>{
 const f=VALCO_MAIN_FORECOURT,activity=persistentPrecinctActivity(f.activity.id),a=await user('outdoor_main_photo',f.approach,0);let cookie=a.cookie;
 const walk=async(start,end)=>{for(let i=1;i<=8;i++){const p=start.map((v,k)=>v+(end[k]-v)*i/8);await new Promise(resolve=>setTimeout(resolve,185));const r=await call('/api/game',cookie,{type:'move',lng:p[0],lat:p[1],heading:180,elevation:0});assert.equal(r.status,200,JSON.stringify(r.body));}};
 await walk(f.approach,activity.position);const started=await call('/api/game',cookie,{type:'precinct-activity-start',activityId:activity.id});assert.equal(started.status,200,JSON.stringify(started.body));const saved=started.body.self.life.precinctActivity;
 assert.equal((await call('/api/auth',cookie,{action:'logout'})).status,200);const login=await call('/api/auth',null,{action:'login',username:a.name,password});assert.equal(login.status,200);cookie=login.cookie;const resumed=(await call('/api/game',cookie)).body.self;assert.deepEqual(resumed.life.precinctActivity,saved);assert.equal(restoredPrecinctActivity(saved,[resumed.lng,resumed.lat],resumed.life.elevation)?.id,activity.id);
 assert.equal((await call('/api/game',cookie,{type:'precinct-activity-end'})).status,200);await walk(activity.position,f.approach);const end=(await call('/api/game',cookie)).body.self;assert.deepEqual([end.lng,end.lat],f.approach);assert.equal(end.life.elevation,0);assert.equal(end.life.precinctActivity,null);assert.equal(end.money,100000);assert.equal(end.life.momo,75);assert.deepEqual(end.life.inventory,{rice:3});
});

test('new roadside shaft keeps an old saved walker escapable and the signed-in public detour survives login',{timeout:30000},async()=>{
 const pole=VALCO_ROADSIDE_UTILITY,context=JSON.parse(await readFile('tests/fixtures/independence-neighbourhood-context.json','utf8')),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});physics.refresh(pole.position,true);const safe=physics.findOpen(pole.position,.32);assert.equal(physics.collision(safe,.32),null);assert.ok(distanceMetres(safe,pole.position)<2.401);const old=await user('outdoor_utility_old',pole.position,0),recovered=await call('/api/game',old.cookie,{type:'move',lng:safe[0],lat:safe[1],heading:0,elevation:0});assert.equal(recovered.status,200,JSON.stringify(recovered.body));assert.deepEqual((await call('/api/game',old.cookie)).body.self.life.inventory,{rice:3});
 const at=(x,y)=>offsetMetres(pole.position,x,y),route=[at(-.8,.6),at(.8,.6),at(.8,-.6),at(-.8,-.6),at(-.8,.6)],a=await user('outdoor_utility_route',route[0],0);let cookie=a.cookie,position=route[0];
 for(let j=1;j<route.length;j++){const start=position;for(let i=1;i<=4;i++){const q=start.map((v,k)=>v+(route[j][k]-v)*i/4);physics.refresh(position,true);const moved=physics.moveWalker(position,q,0);assert.equal(moved.blocked,false);await new Promise(resolve=>setTimeout(resolve,185));const r=await call('/api/game',cookie,{type:'move',lng:moved.position[0],lat:moved.position[1],heading:0,elevation:moved.elevation});assert.equal(r.status,200,JSON.stringify(r.body));position=moved.position;}if(j===2){assert.equal((await call('/api/auth',cookie,{action:'logout'})).status,200);const login=await call('/api/auth',null,{action:'login',username:a.name,password});assert.equal(login.status,200);cookie=login.cookie;const saved=(await call('/api/game',cookie)).body.self;assert.deepEqual([saved.lng,saved.lat],position);assert.equal(saved.life.elevation,0);}}
 const end=(await call('/api/game',cookie)).body.self;assert.ok(distanceMetres([end.lng,end.lat],route[0])<.000001);assert.deepEqual(end.life.inventory,{rice:3});assert.equal(end.life.momo,75);assert.equal(end.money,100000);
});

// Fresh synthetic account, ephemeral D1/workerd only; never a developer save.
test('connected supermarket paving supports mid-route resume, persistent photo stop and return with belongings',{timeout:60000},async()=>{
 const route=VALCO_ROADSIDE_PAVING.connectionRoute,activity=persistentPrecinctActivity('valco-main-shop-frontage-photo');
 const a=await user('outdoor_connected_apron',route[0],0);let cookie=a.cookie;
 const walk=async points=>{for(let n=1;n<points.length;n++){
  const start=points[n-1],end=points[n],steps=Math.ceil(distanceMetres(start,end)/2.5);
  for(let i=1;i<=steps;i++){
   const point=i===steps?end:start.map((v,k)=>v+(end[k]-v)*i/steps);
   await new Promise(resolve=>setTimeout(resolve,185));
   const moved=await call('/api/game',cookie,{type:'move',lng:point[0],lat:point[1],heading:0,elevation:0});
   assert.equal(moved.status,200,JSON.stringify({point,response:moved.body}));
  }
 }};
 const relogin=async()=>{assert.equal((await call('/api/auth',cookie,{action:'logout'})).status,200);const r=await call('/api/auth',null,{action:'login',username:a.name,password});assert.equal(r.status,200);cookie=r.cookie;return (await call('/api/game',cookie)).body.self;};
 await walk(route.slice(0,4));const middle=await relogin();assert.deepEqual([middle.lng,middle.lat],route[3]);assert.equal(middle.life.elevation,0);
 await walk(route.slice(3));const started=await call('/api/game',cookie,{type:'precinct-activity-start',activityId:activity.id});assert.equal(started.status,200,JSON.stringify(started.body));
 const saved=started.body.self.life.precinctActivity,resumed=await relogin();assert.deepEqual(resumed.life.precinctActivity,saved);assert.equal(restoredPrecinctActivity(saved,[resumed.lng,resumed.lat],0)?.id,activity.id);
 assert.equal((await call('/api/game',cookie,{type:'precinct-activity-end'})).status,200);
 await walk([...route].reverse());const returned=(await call('/api/game',cookie)).body.self;
 assert.deepEqual([returned.lng,returned.lat],route[0]);assert.equal(returned.life.elevation,0);assert.equal(returned.life.precinctActivity,null);assert.deepEqual(returned.life.inventory,{rice:3});assert.equal(returned.life.momo,75);assert.equal(returned.money,100000);
});

// Synthetic old saves only; the fixture never touches the developer's life.
test('historical supermarket trunk allows safe old-save escape and a signed-in route with mid-route login',{timeout:30000},async()=>{
 const tree=VALCO_MAIN_TREE,context=JSON.parse(await readFile('tests/fixtures/independence-neighbourhood-context.json','utf8')),p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});p.refresh(tree.position,true);const safe=p.findOpen(tree.position,.32);assert.equal(p.collision(safe,.32,0),null);
 const old=await user('outdoor_tree_old',tree.position,0),escaped=await call('/api/game',old.cookie,{type:'move',lng:safe[0],lat:safe[1],heading:0,elevation:0});assert.equal(escaped.status,200,JSON.stringify(escaped.body));assert.deepEqual((await call('/api/game',old.cookie)).body.self.life.inventory,{rice:3});
 const at=(x,y)=>offsetMetres(tree.position,x,y),route=[at(-1.8,1.8),at(1.8,1.8),at(1.8,-1.8),at(-1.8,-1.8),at(-1.8,1.8)],a=await user('outdoor_tree_route',route[0],0);let cookie=a.cookie;
 const blocked=await call('/api/game',cookie,{type:'move',lng:tree.position[0],lat:tree.position[1],heading:0,elevation:0});assert.equal(blocked.status,400,'new move into trunk is rejected by authoritative collision');
 for(let j=1;j<route.length;j++){const start=route[j-1];for(let i=1;i<=4;i++){const q=start.map((v,k)=>v+(route[j][k]-v)*i/4);await new Promise(r=>setTimeout(r,185));const moved=await call('/api/game',cookie,{type:'move',lng:q[0],lat:q[1],heading:0,elevation:0});assert.equal(moved.status,200,JSON.stringify(moved.body));}if(j===2){assert.equal((await call('/api/auth',cookie,{action:'logout'})).status,200);const r=await call('/api/auth',null,{action:'login',username:a.name,password});assert.equal(r.status,200);cookie=r.cookie;const resumed=(await call('/api/game',cookie)).body.self;assert.deepEqual([resumed.lng,resumed.lat],route[j]);}}
 const end=(await call('/api/game',cookie)).body.self;assert.ok(distanceMetres([end.lng,end.lat],route[0])<1e-6);assert.deepEqual(end.life.inventory,{rice:3});assert.equal(end.money,100000);assert.equal(end.life.momo,75);
});

test('actual WorldRoom corrects a move into new tree wood and accepts a clear detour',{timeout:30000},async()=>{
 const start=offsetMetres(VALCO_MAIN_TREE.position,-2,0),a=await user('outdoor_tree_socket',start,0),live=await socket(a.cookie);
 try{live.ws.send(JSON.stringify({type:'move',seq:1,lng:VALCO_MAIN_TREE.position[0],lat:VALCO_MAIN_TREE.position[1],heading:0,elevation:0}));const rejected=await live.next();assert.equal(rejected.type,'correct');assert.deepEqual([rejected.player.lng,rejected.player.lat],start);await new Promise(r=>setTimeout(r,180));const safe=offsetMetres(start,0,.4);live.ws.send(JSON.stringify({type:'move',seq:2,lng:safe[0],lat:safe[1],heading:0,elevation:0}));assert.equal((await live.next()).type,'ack');assert.equal((await call('/checkpoint',a.cookie)).status,200);const row=await db.prepare('SELECT pos_lng,pos_lat FROM players WHERE id=?').bind(a.id).first();assert.deepEqual([row.pos_lng,row.pos_lat],safe);}finally{live.ws.close();}
});
