// The real bundled HTTP handler with an in-memory D1/session boundary. No
// network, accounts, existing SQLite, provider credentials or player state.
import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mapIdentity,mapReleaseHeaders} from '../public/game/map-release.js';
import {TERMINALS,JOBS} from '../public/game/life-catalog.js';
import {publicPlacePosition} from '../public/game/place-coordinates.js';
import {FRONTAGE_PLACE} from '../public/game/mall-frontage-data.js';

const fixtureEnv={};
globalThis.__worldfolkMapSaveFixture=fixtureEnv;
const built=await build({entryPoints:['app/api/game/route.ts'],bundle:true,format:'esm',platform:'node',write:false,logLevel:'silent',plugins:[{
  name:'fixture-worker-boundary',setup(b){
    b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'workers',namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const env=globalThis.__worldfolkMapSaveFixture; export class DurableObject {}',loader:'js'}));
  }
}]});
const {GET,POST}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
delete globalThis.__worldfolkMapSaveFixture;

function fixture(life){
  const row={id:'test-player',handle:'fixture_player',session_token:'00000000-0000-0000-0000-000000000001',revision:3,name:'Fixture',avatar:'🧑🏾',place_id:'home',pos_lng:-.18,pos_lat:5.56,heading:0,driving:0,last_move_at:1000,last_action_at:1000,money:100000,energy:80,hunger:80,fun:50,social:50,hygiene:80,xp:0,jobs_done:0,job:'',day:1,minute:600,home_tier:1,chats_sent:0,visits:1,life_json:JSON.stringify(life)};
  const calls={writes:0,checkpoints:0};
  fixtureEnv.DB={prepare(sql){return {bind(...args){return {
    first:async()=>structuredClone(row),
    run:async()=>{calls.writes++;if(sql.startsWith('UPDATE players SET money=')){row.life_json=args[1];row.revision++}return {meta:{changes:1}}},
  }}}}};
  fixtureEnv.WORLD_SESSIONS={idFromName:()=>null,get:()=>({fetch:async()=>{calls.checkpoints++;return Response.json({player:null})}})};
  const request=(method,input)=>new Request('http://127.0.0.1/api/game',{method,headers:{...mapReleaseHeaders(),Origin:'http://127.0.0.1',Cookie:'accralife_session='+row.session_token,...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:JSON.stringify(input)}:{})});
  return {row,calls,get:()=>GET(request('GET')),post:input=>POST(request('POST',input))};
}
test('incompatible position/trip saves fail before HTTP checkpoints or writes',async()=>{
  const future={id:'accra-next',sourceSha256:'c'.repeat(64)};
  for(const life of [{mapRelease:future,inventory:{rice:4},rest:{kind:'sleep'}},{mapRelease:mapIdentity(),transit:{mapRelease:future,progress:.6}},{mapRelease:null}]){
    const f=fixture(life),before=structuredClone(f.row);
    for(const run of [()=>f.get(),()=>f.post({type:'heartbeat'}),()=>f.post({type:'respawn'}),()=>f.post({type:'ride-skip'})]){
      const response=await run();assert.equal(response.status,409);
      assert.equal((await response.json()).code,'MAP_SAVE_MIGRATION_REQUIRED');
      assert.equal(response.headers.get('X-World-Map'),mapIdentity().id);
    }
    assert.deepEqual(f.row,before);assert.deepEqual(f.calls,{writes:0,checkpoints:0});
  }
});
test('ordinary legacy life writes persist provenance and include response release headers',async()=>{
  const f=fixture({health:100,home:'starter',rest:{kind:'sleep',placeId:'home',startedAt:1},inventory:{rice:4}});
  const response=await f.post({type:'rest-end',mapRelease:{id:'client-selected'}});
  assert.equal(response.status,200);assert.equal(response.headers.get('X-World-Map-Source'),mapIdentity().sourceSha256);
  const saved=JSON.parse(f.row.life_json);
  assert.deepEqual(saved.mapRelease,mapIdentity());assert.deepEqual(saved.inventory,{rice:4});assert.equal(saved.rest,null);
  assert.equal(f.row.pos_lng,-.18);assert.equal(f.row.money,100000);assert.equal(f.row.revision,4);
});
test('new pending flight stores the route release independently of the position',async()=>{
  const f=fixture({health:100,mapRelease:mapIdentity()}),from=TERMINALS[0],to=TERMINALS[1];
  f.row.pos_lng=from.lng;f.row.pos_lat=from.lat;f.row.place_id=from.id;
  const response=await f.post({type:'flight-book',destination:to.id});
  assert.equal(response.status,200);
  const saved=JSON.parse(f.row.life_json);
  assert.deepEqual(saved.mapRelease,mapIdentity());assert.deepEqual(saved.flight.mapRelease,mapIdentity());
  assert.equal(saved.flight.from,from.id);assert.equal(saved.flight.to,to.id);
});

test('work applications use the actual public markers, rejecting the displaced legacy locations',async()=>{
  for(const [place,jobId,legacy] of [
    ['makola','trader',[-.2141,5.5485]],
    ['kaneshie','mechanic',[-.2346,5.5724]],
    ['theatre','musician',[-.2047,5.5516]],
  ]){
    const f=fixture({health:100,home:'starter',properties:['starter'],inventory:{rice:4}});
    f.row.pos_lng=legacy[0];f.row.pos_lat=legacy[1];
    const before=structuredClone(f.row),rejected=await f.post({type:'job-apply',jobId});
    assert.equal(rejected.status,400,place);assert.equal(f.calls.writes,0);assert.deepEqual(f.row,before);
    [f.row.pos_lng,f.row.pos_lat]=publicPlacePosition(place);
    const accepted=await f.post({type:'job-apply',jobId});assert.equal(accepted.status,200,place);
    assert.equal(JSON.parse(f.row.life_json).job,jobId);assert.deepEqual(JSON.parse(f.row.life_json).inventory,{rice:4});
    assert.equal(f.row.money,100000);assert.equal(f.row.revision,before.revision+1);
  }
});

test('canonical workplace still requires parking and does not bypass a running shift',async()=>{
  const f=fixture({health:100,home:'starter',properties:['starter'],drivingSince:1});
  [f.row.pos_lng,f.row.pos_lat]=publicPlacePosition('theatre');f.row.driving=1;
  assert.equal((await f.post({type:'job-apply',jobId:'musician'})).status,400);assert.equal(f.calls.writes,0);
  f.row.driving=0;f.row.life_json=JSON.stringify({health:100,job:'musician',shift:{jobId:'musician',version:2,step:1,endsAt:Date.now()+10000}});
  assert.equal((await f.post({type:'job-apply',jobId:'musician'})).status,400);assert.equal(f.calls.writes,0);
});

test('all current professions accept their public workplace and the roadside counter keeps its stricter range',async()=>{
  for(const job of JOBS){
    const f=fixture({health:100,home:'starter',properties:['starter']});
    [f.row.pos_lng,f.row.pos_lat]=publicPlacePosition(job.place);
    assert.equal((await f.post({type:'job-apply',jobId:job.id})).status,200,job.id);
  }
  const f=fixture({health:100,home:'starter',properties:['starter']});
  f.row.pos_lng=FRONTAGE_PLACE.lng+.00045;f.row.pos_lat=FRONTAGE_PLACE.lat;
  assert.equal((await f.post({type:'job-apply',jobId:'mall-roadside-vendor'})).status,400);
  assert.equal(f.calls.writes,0);
});
