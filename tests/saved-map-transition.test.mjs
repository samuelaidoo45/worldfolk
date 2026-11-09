// Disposable SQLite only. Synthetic accepted-review packets exercise the
// transaction contract; they do not approve the real v3 map or any position.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {ACTIVE_MAP_RELEASE,mapIdentity} from '../public/game/map-release.js';
import {savedMapCompatible,SAVED_MAP_SQL,savedMapSqlValues} from '../public/game/map-save.js';
import {transitionDigest,savedMapStateDigest,planSavedMapTransition,initializeMapTransitionJournal,applySavedMapTransition,readMapTransitionReceipt,planSavedMapRollback} from '../scripts/city/saved-map-transition.mjs';

const old={...mapIdentity(),bounds:[...ACTIVE_MAP_RELEASE.bounds]},next={id:'accra-fixture-v3',sourceSha256:'a'.repeat(64),bounds:[-.55,5.37,.70,6.14]};
const proof='f'.repeat(64);
function fixture(extra={}){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE players(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,life_json TEXT NOT NULL,pos_lng REAL,pos_lat REAL,heading REAL,driving INTEGER,place_id TEXT,last_move_at INTEGER,last_action_at INTEGER,money INTEGER,energy INTEGER,session_token TEXT);
 INSERT INTO players VALUES('fixture_player',4,'{}',-.18,5.56,42,0,'home',1000,1000,100000,80,'fixture-secret-not-for-journal')`);
 const life={home:'starter',properties:['starter'],inventory:{rice:4},furnished:['bed'],career:{teacher:{shifts:2,earned:500}},momo:100,rest:null,shift:null,futurePrivateNote:'fixture-private-note',...extra};
 db.prepare('UPDATE players SET life_json=?').run(JSON.stringify(life));initializeMapTransitionJournal(db);
 return {db,row:()=>db.prepare('SELECT * FROM players').get(),life:()=>JSON.parse(db.prepare('SELECT life_json FROM players').get().life_json),count:()=>db.prepare('SELECT count(*) AS n FROM worldfolk_map_transitions').get().n};
}
function at(row){const l=JSON.parse(row.life_json);return {position:[row.pos_lng,row.pos_lat],elevation:l.elevation??0,placeId:row.place_id,heading:row.heading,driving:row.driving};}
function reviewFor(row,{from=old,to=next,target=at(row),journeys={}}={}){
 const l=JSON.parse(row.life_json),evidence=[{kind:'position-access',sha256:proof},{kind:'persistent-references',sha256:proof}];
 if(l.rest)evidence.push({kind:'active-rest',sha256:proof});if(l.shift)evidence.push({kind:'active-shift',sha256:proof});
 if(journeys.transit)evidence.push({kind:'transit-route',sha256:proof});if(journeys.flight)evidence.push({kind:'flight-terminals',sha256:proof});
 return {schema:1,from,to,saveStateSha256:savedMapStateDigest(row),targetAnchorSha256:transitionDigest(target),evidence,journeys};
}
const options=(review,extra={})=>({transitionId:'forward_1',now:2000,acceptedReviewSha256:transitionDigest(review),...extra});
function forward(f,extra={}){const row=f.row(),review=reviewFor(row,extra);return planSavedMapTransition(row,review,options(review));}
function updateLife(f,changes){const row=f.row();f.db.prepare('UPDATE players SET life_json=?,revision=revision+1,last_action_at=3000,money=money+750').run(JSON.stringify({...JSON.parse(row.life_json),...changes}));}

test('reviewed transition is atomic and preserves progress, mobility, private fields and credentials',()=>{
 const f=fixture({rest:{kind:'sleep',placeId:'p_fixture_starter',startedAt:900}});
 try{
  const before=f.row(),plan=forward(f);assert.equal(plan.status,'ready');assert.deepEqual(f.row(),before);
  const result=applySavedMapTransition(f.db,plan),after=f.row();assert.equal(result.status,'applied');assert.equal(f.count(),1);
  const beforeLife=JSON.parse(before.life_json),afterLife=f.life();assert.deepEqual(afterLife,{...beforeLife,mapRelease:mapIdentity(next)});
  for(const k of ['pos_lng','pos_lat','heading','driving','place_id','last_action_at','money','energy','session_token'])assert.equal(after[k],before[k],k);
  assert.equal(after.revision,5);assert.equal(after.last_move_at,2000);assert.equal(savedMapCompatible(afterLife,next),true);
  const receipt=f.db.prepare('SELECT receipt_json FROM worldfolk_map_transitions').get().receipt_json;
  for(const secret of ['fixture-secret-not-for-journal','fixture-private-note','inventory','career','life_json'])assert.equal(receipt.includes(secret),false,secret);
  assert.deepEqual(readMapTransitionReceipt(f.db,'forward_1'),result.receipt);
 }finally{f.db.close();}
});

test('replaying an applied plan cannot overwrite newer life, position, earnings or revision',()=>{
 const f=fixture();try{
  const plan=forward(f);applySavedMapTransition(f.db,plan);
  updateLife(f,{inventory:{rice:8},momo:180});f.db.prepare('UPDATE players SET pos_lng=-.179,last_move_at=3100').run();const played=f.row();
  assert.equal(applySavedMapTransition(f.db,plan).status,'already-applied');assert.deepEqual(f.row(),played);assert.equal(f.count(),1);
  const other=clone(plan);other.review.evidence[0].sha256='c'.repeat(64);assert.throws(()=>applySavedMapTransition(f.db,other),/integrity/);
 }finally{f.db.close();}
});
const clone=value=>JSON.parse(JSON.stringify(value));

test('revision, checkpoint and JSON races fail without a journal entry; unrelated scalar earnings are retained',()=>{
 for(const sql of ["UPDATE players SET revision=revision+1","UPDATE players SET pos_lng=-.179,last_move_at=1100","UPDATE players SET life_json=json_set(life_json,'$.inventory.rice',9)"]){
  const f=fixture();try{const plan=forward(f);f.db.exec(sql);const raced=f.row();assert.equal(applySavedMapTransition(f.db,plan).status,'conflict');assert.deepEqual(f.row(),raced);assert.equal(f.count(),0);}finally{f.db.close();}
 }
 const f=fixture();try{const plan=forward(f);f.db.exec('UPDATE players SET money=money+7');assert.equal(applySavedMapTransition(f.db,plan).status,'applied');assert.equal(f.row().money,100007);}finally{f.db.close();}
});

test('a failed player write rolls back the journal and cannot consume the transition ID',()=>{
 const f=fixture();try{
  const plan=forward(f),before=f.row();f.db.exec("CREATE TRIGGER fail_transition BEFORE UPDATE ON players BEGIN SELECT RAISE(ABORT,'fixture write failure'); END");
  assert.throws(()=>applySavedMapTransition(f.db,plan),/fixture write failure/);assert.deepEqual(f.row(),before);assert.equal(f.count(),0);
  f.db.exec('DROP TRIGGER fail_transition');assert.equal(applySavedMapTransition(f.db,plan).status,'applied');
 }finally{f.db.close();}
});

test('tampered ready plans cannot change inventory even when their digest is recomputed',()=>{
 const f=fixture();try{
  const plan=forward(f),before=f.row();plan.replacement.life_json=JSON.stringify({...f.life(),inventory:{rice:999},mapRelease:mapIdentity(next)});
  const {planSha256,...body}=plan;plan.planSha256=transitionDigest(body);
  assert.throws(()=>applySavedMapTransition(f.db,plan),/validation failed/);assert.deepEqual(f.row(),before);assert.equal(f.count(),0);
 }finally{f.db.close();}
});

test('rollback retains current money, purchases, home, rest and work rather than restoring the old life',()=>{
 const f=fixture();try{
  applySavedMapTransition(f.db,forward(f));
  const progress={home:'legon',properties:['starter','legon'],inventory:{rice:7,shirt:1},rest:{kind:'sleep',placeId:'p_fixture_legon',startedAt:2800},shift:{jobId:'teacher',step:2,endsAt:7000},momo:250};
  updateLife(f,progress);const before=f.row(),review=reviewFor(before,{from:next,to:old});
  const rollback=planSavedMapRollback(f.db,'forward_1',review,options(review,{transitionId:'back_1',now:4000}));assert.equal(rollback.status,'ready');
  assert.equal(applySavedMapTransition(f.db,rollback).status,'applied');assert.deepEqual(f.life(),{...JSON.parse(before.life_json),mapRelease:mapIdentity(old)});
  assert.equal(f.row().money,before.money);assert.equal(f.row().revision,before.revision+1);assert.equal(f.row().last_move_at,4000);assert.equal(f.count(),2);
  assert.deepEqual(planSavedMapRollback(f.db,'forward_1',review,options(review,{transitionId:'back_2',now:5000})),{schema:1,status:'held',reasons:['transition-already-reversed']});
 }finally{f.db.close();}
});

test('expanded rollback holds verbatim unless the player chooses the stored anchor for this exact state',()=>{
 const f=fixture();try{
  const original=f.row();applySavedMapTransition(f.db,forward(f));updateLife(f,{inventory:{rice:12},momo:500});
  f.db.exec('UPDATE players SET pos_lng=.4,pos_lat=5.9,last_move_at=3200,revision=revision+1');const expanded=f.row();
  const heldReview=reviewFor(expanded,{from:next,to:old});
  const held=planSavedMapRollback(f.db,'forward_1',heldReview,options(heldReview,{transitionId:'back_1',now:4000}));
  assert.equal(held.status,'held');assert.deepEqual(held.choices,['hold','return-recorded-anchor']);assert.deepEqual(f.row(),expanded);assert.equal(f.count(),1);
  const stored=readMapTransitionReceipt(f.db,'forward_1'),target={...at(expanded),position:stored.beforeAnchor.position,elevation:stored.beforeAnchor.elevation,placeId:stored.beforeAnchor.placeId};
  const review=reviewFor(expanded,{from:next,to:old,target}),choice={kind:'return-recorded-anchor',stateSha256:savedMapStateDigest(expanded),anchorTransitionId:'forward_1',receiptId:'fixture_player_choice'};
  const stale=planSavedMapRollback(f.db,'forward_1',review,options(review,{transitionId:'back_stale',now:4000,recoveryChoice:{...choice,stateSha256:'b'.repeat(64)}}));assert.equal(stale.status,'held');assert.deepEqual(f.row(),expanded);
  const plan=planSavedMapRollback(f.db,'forward_1',review,options(review,{transitionId:'back_1',now:4000,recoveryChoice:choice}));assert.equal(plan.status,'ready');
  assert.equal(applySavedMapTransition(f.db,plan).status,'applied');assert.equal(f.row().pos_lng,original.pos_lng);assert.equal(f.row().pos_lat,original.pos_lat);assert.equal(f.row().money,expanded.money);assert.equal(f.life().inventory.rice,12);assert.equal(f.life().momo,500);
 }finally{f.db.close();}
});

test('expanded recovery cannot silently wake, stop work or discard a journey, and stale choices remain held',()=>{
 for(const activity of [{rest:{kind:'sleep',placeId:'home',startedAt:2800}},{shift:{jobId:'teacher',step:2}},{transit:{coordinates:[[.4,5.9],[.41,5.9]]}},{flight:{from:'airport',to:'legon'}}]){
  const f=fixture();try{
   applySavedMapTransition(f.db,forward(f));updateLife(f,activity);f.db.exec('UPDATE players SET pos_lng=.4,pos_lat=5.9,last_move_at=3200');const row=f.row(),receipt=readMapTransitionReceipt(f.db,'forward_1');
   const target={...at(row),...{position:receipt.beforeAnchor.position,elevation:0,placeId:'home'}},review=reviewFor(row,{from:next,to:old,target});
   const choice={kind:'return-recorded-anchor',stateSha256:savedMapStateDigest(row),anchorTransitionId:'forward_1',receiptId:'fixture_choice'};
   const result=planSavedMapRollback(f.db,'forward_1',review,options(review,{transitionId:'back_1',now:4000,recoveryChoice:choice}));
   assert.equal(result.status,'held');assert.deepEqual(f.row(),row);assert.equal(f.count(),1);
  }finally{f.db.close();}
 }
});

test('pending ground routes require independent retained-route evidence and preserve progress, fare and times',()=>{
 const transit={routeId:'pickup',rideId:'shared_ride',kind:'trotro',fare:15,coordinates:[[-.18,5.56],[-.17,5.57]],progress:.37,progressAt:1800,startedAt:1100,endsAt:6000};
 const f=fixture({transit});try{
  const row=f.row(),ordinary=reviewFor(row);assert.equal(planSavedMapTransition(row,ordinary,options(ordinary)).status,'held');
  const witness={decision:'exact-route-retained',tripSha256:transitionDigest(transit),fromGeometrySha256:transitionDigest(transit.coordinates),toGeometrySha256:transitionDigest(transit.coordinates),sourceEvidenceSha256:proof};
  const review=reviewFor(row,{journeys:{transit:witness}}),plan=planSavedMapTransition(row,review,options(review));assert.equal(plan.status,'ready');
  applySavedMapTransition(f.db,plan);assert.deepEqual(f.life().transit,{...transit,mapRelease:mapIdentity(next)});assert.equal(f.row().money,row.money);
  const badReview=reviewFor(row,{journeys:{transit:{...witness,toGeometrySha256:'c'.repeat(64)}}});assert.equal(planSavedMapTransition(row,badReview,options(badReview)).status,'held');
 }finally{f.db.close();}
});

test('flight terminal evidence is independent; mismatched/corrupt provenance and ambiguous releases are held',()=>{
 const flight={from:'airport',to:'legon',startedAt:1100,endsAt:61100},f=fixture({flight});try{
  assert.equal(forward(f).status,'held');const row=f.row(),witness={decision:'terminals-retained',tripSha256:transitionDigest(flight),sourceEvidenceSha256:proof},review=reviewFor(row,{journeys:{flight:witness}});
  const plan=planSavedMapTransition(row,review,options(review));assert.equal(plan.status,'ready');applySavedMapTransition(f.db,plan);assert.deepEqual(f.life().flight,{...flight,mapRelease:mapIdentity(next)});
  for(const life of [{mapRelease:null},{mapRelease:mapIdentity(old),transit:{mapRelease:mapIdentity(next)}},[]]){
   const broken={...row,life_json:JSON.stringify(life)},r=Array.isArray(life)?review:reviewFor(broken);assert.equal(planSavedMapTransition(broken,r,options(r)).status,'held');
  }
  const mutated=reviewFor(row,{to:{...next,id:old.id}});assert.equal(planSavedMapTransition(row,mutated,options(mutated)).status,'held');
 }finally{f.db.close();}
});

test('old socket checkpoints are rejected across migration and cannot replay after inverse rollback',()=>{
 const f=fixture();try{
  const original=f.row();applySavedMapTransition(f.db,forward(f));
  const unguardedRevision=f.db.prepare(`UPDATE players SET pos_lng=-.1 WHERE id=? AND ${SAVED_MAP_SQL}`);
  assert.equal(unguardedRevision.run(original.id,...savedMapSqlValues(old)).changes,0,'persisted provenance rejects even a missing caller revision guard');
  const row=f.row(),review=reviewFor(row,{from:next,to:old}),plan=planSavedMapRollback(f.db,'forward_1',review,options(review,{transitionId:'back_1',now:4000}));applySavedMapTransition(f.db,plan);
  const checkpoint=f.db.prepare(`UPDATE players SET pos_lng=-.1 WHERE id=? AND revision=? AND last_move_at<=? AND ${SAVED_MAP_SQL}`);
  assert.equal(checkpoint.run(original.id,original.revision,original.last_move_at,...savedMapSqlValues(old)).changes,0);
  assert.equal(f.row().pos_lng,original.pos_lng);assert.equal(f.row().revision,original.revision+2);
 }finally{f.db.close();}
});

test('journal corruption, stale reviews and invalid inputs fail without initializing or mutating another database',()=>{
 const f=fixture();try{
  const row=f.row(),review=reviewFor(row),bad=options(review,{acceptedReviewSha256:'b'.repeat(64)});
  const other=new DatabaseSync(':memory:');try{assert.throws(()=>applySavedMapTransition(other,forward(f)),/no such table/);assert.equal(other.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table'").get().n,0);}finally{other.close();}
  assert.equal(planSavedMapTransition(row,review,bad).status,'held');
  const changed={...row,revision:row.revision+1};assert.equal(planSavedMapTransition(changed,review,options(review)).status,'held');
  for(const opts of [{transitionId:"bad' SQL"},{transitionId:undefined},{now:500}])assert.equal(planSavedMapTransition(row,review,options(review,opts)).status,'held');
  const giant={...row,life_json:JSON.stringify({large:'x'.repeat(2*1024*1024)})};assert.equal(planSavedMapTransition(giant,review,options(review)).status,'held');
  applySavedMapTransition(f.db,forward(f));f.db.exec("UPDATE worldfolk_map_transitions SET receipt_json=json_set(receipt_json,'$.beforeAnchor.position[0]',99)");assert.throws(()=>readMapTransitionReceipt(f.db,'forward_1'),/integrity/);
 }finally{f.db.close();}
});

test('a caller-owned transaction is never rolled back when nested apply is rejected',()=>{
 const f=fixture();try{
  const plan=forward(f);f.db.exec('BEGIN; UPDATE players SET money=money+7');
  assert.throws(()=>applySavedMapTransition(f.db,plan),/transaction within a transaction/);assert.equal(f.row().money,100007);assert.equal(f.count(),0);
  f.db.exec('ROLLBACK');assert.equal(f.row().money,100000);
 }finally{f.db.close();}
});

test('deleting a disposable player also removes its private location journal',()=>{
 const f=fixture();try{applySavedMapTransition(f.db,forward(f));assert.equal(f.count(),1);f.db.exec('DELETE FROM players');assert.equal(f.count(),0);}finally{f.db.close();}
});


test('active outdoor activity requires its own accepted position review and remains intact through transition',()=>{
 const f=fixture({precinctActivity:{id:'finance-frontage-photo',startedAt:1000}});
 try{
  const row=f.row(),review=reviewFor(row);
  assert.ok(planSavedMapTransition(row,review,options(review)).reasons.includes('outdoor-activity-review-required'));
  review.evidence.push({kind:'active-outdoor-activity',sha256:proof});
  const plan=planSavedMapTransition(row,review,options(review));assert.equal(plan.status,'ready');
  assert.deepEqual(JSON.parse(plan.replacement.life_json).precinctActivity,{id:'finance-frontage-photo',startedAt:1000});
 }finally{f.db.close()}
});
