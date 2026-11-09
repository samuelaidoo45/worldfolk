// Real workerd/D1, synthetic in-memory players only. No provider credentials,
// application binding, persistent path or released migration replay.
import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {Miniflare,Log,LogLevel} from 'miniflare';
import {ACTIVE_MAP_RELEASE,mapIdentity} from '../public/game/map-release.js';
import {SAVED_MAP_SQL,savedMapSqlValues} from '../public/game/map-save.js';
import {transitionDigest,savedMapStateDigest,planSavedMapTransition} from '../scripts/city/saved-map-transition.mjs';

const source={...mapIdentity(),bounds:[...ACTIVE_MAP_RELEASE.bounds]};
const target={id:'accra-fixture-v3',sourceSha256:'a'.repeat(64),bounds:[-.55,5.37,.70,6.14]};
const proof='f'.repeat(64);
let mf,db,sequence=0;
before(async()=>{
 const bundled=await build({stdin:{contents:`
 import {applyD1SavedMapTransition,planD1SavedMapRollback} from './server/maps/saved-map-transition.ts';
 export default {async fetch(request,env){
   const body=await request.json();
   // Fixture-only interleaving at the batch boundary, never a product endpoint.
   const database=body.beforeBatch||body.mutateAfterRead?{withSession(constraint){
     const session=env.DB.withSession(constraint);
     let mutated=false;
     return {prepare(sql){
       const statement=session.prepare(sql);
       if(!body.mutateAfterRead||mutated||!sql.includes('FROM map_transition_receipts WHERE id='))return statement;
       mutated=true;
       return {bind(...args){const bound=statement.bind(...args);return {async first(){
         const result=await bound.first();
         body.plan.expected.life_json='{}';body.plan.replacement.life_json='{}';
         body.plan.from.sourceSha256='b'.repeat(64);body.plan.review.evidence.length=0;
         return result;
       }}}};
     },async batch(statements){
       if(body.beforeBatch)await env.DB.prepare(body.beforeBatch.sql).bind(...(body.beforeBatch.args||[])).run();
       return session.batch(statements);
     }};
   }}:env.DB;
   try{return Response.json(body.rollback
     ? await planD1SavedMapRollback(database,body.rollback,body.review,body.options)
     : await applyD1SavedMapTransition(database,body.plan,body.reviewId));
   }catch(error){return Response.json({error:error.code||'UNEXPECTED',message:error.message},{status:409});}
 }};`,resolveDir:process.cwd(),sourcefile:'disposable-map-transition-worker.ts',loader:'ts'},
  bundle:true,format:'esm',platform:'neutral',external:['node:crypto'],write:false,logLevel:'silent'});
 mf=new Miniflare({modules:true,script:bundled.outputFiles[0].text,compatibilityDate:'2026-05-15',
  compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],d1Persist:false,host:'127.0.0.1',port:0,
  log:new Log(LogLevel.NONE)});
 db=await mf.getD1Database('DB');
 await db.prepare(`CREATE TABLE players(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,life_json TEXT NOT NULL,
   pos_lng REAL,pos_lat REAL,heading REAL,driving INTEGER,place_id TEXT,last_move_at INTEGER,last_action_at INTEGER,
   money INTEGER,energy INTEGER,session_token TEXT)`).run();
 await db.prepare("INSERT INTO players VALUES('migration_control',7,'{\"inventory\":{\"rice\":8}}',-.18,5.56,42,0,'home',1000,1000,100777,80,'fixture-only')").run();
 const retained=await db.prepare("SELECT * FROM players WHERE id='migration_control'").first();
 const migration=await readFile(new URL('../drizzle/0012_map_transition_journal.sql',import.meta.url),'utf8');
 // Apply ONLY the new additive migration to disposable state.
 await db.batch(migration.split('--> statement-breakpoint').filter(sql=>sql.trim()).map(sql=>db.prepare(sql)));
 assert.deepEqual(await db.prepare("SELECT * FROM players WHERE id='migration_control'").first(),retained);
});
after(async()=>{await mf?.dispose();});
async function call(body){
 const response=await mf.dispatchFetch('http://fixture.invalid/transition',{method:'POST',body:JSON.stringify(body)});
 return response.json();
}
function anchor(row){const life=JSON.parse(row.life_json);return {position:[row.pos_lng,row.pos_lat],elevation:life.elevation??0,placeId:row.place_id,heading:row.heading,driving:row.driving};}
function reviewFor(row,{from=source,to=target,targetAnchor=anchor(row)}={}){
 const life=JSON.parse(row.life_json),evidence=[{kind:'position-access',sha256:proof},{kind:'persistent-references',sha256:proof}];
 if(life.rest)evidence.push({kind:'active-rest',sha256:proof});
 if(life.shift)evidence.push({kind:'active-shift',sha256:proof});
 return {schema:1,from,to,saveStateSha256:savedMapStateDigest(row),targetAnchorSha256:transitionDigest(targetAnchor),evidence,journeys:{}};
}
function options(review,extra={}){return {transitionId:`transition_${++sequence}`,now:Date.now(),acceptedReviewSha256:transitionDigest(review),...extra};}
async function fixture(extra={}){
 const id=`fixture_${++sequence}`,life={home:'starter',properties:['starter'],inventory:{rice:4},momo:100,
  rest:null,shift:null,futurePrivateNote:'fixture-private-note',...extra};
 await db.prepare('INSERT INTO players VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,4,JSON.stringify(life),-.18,5.56,42,0,'home',1000,1000,100000,80,'fixture-secret-not-for-journal').run();
 const row=()=>db.prepare('SELECT * FROM players WHERE id=?').bind(id).first();
 const count=()=>db.prepare('SELECT count(*) AS n FROM map_transition_receipts WHERE player_id=?').bind(id).first().then(r=>r.n);
 const before=await row(),review=reviewFor(before),plan=planSavedMapTransition(before,review,options(review));
 assert.equal(plan.status,'ready');return {id,row,count,plan};
}
async function approve(plan,changes={}){
 const reviewId=`review_${++sequence}`,now=Date.now();
 const row={id:reviewId,player_id:plan.playerId,review_sha256:plan.reviewSha256,state_sha256:savedMapStateDigest(plan.expected),
  from_map_id:plan.from.id,from_source_sha256:plan.from.sourceSha256,to_map_id:plan.to.id,to_source_sha256:plan.to.sourceSha256,
  reverses_transition_id:plan.reverseOf?.transitionId||null,recovery_choice_sha256:plan.recoveryChoice?transitionDigest(plan.recoveryChoice):null,
  status:'approved',approved_by:'fixture_maintainer',approved_at:now-5000,expires_at:now+60000,...changes};
 await db.prepare(`INSERT INTO map_transition_reviews(${Object.keys(row).join(',')}) VALUES(${Object.keys(row).map(()=>'?').join(',')})`).bind(...Object.values(row)).run();
 return reviewId;
}
const apply=(plan,reviewId,beforeBatch)=>call({plan,reviewId,beforeBatch});

test('workerd/D1 applies atomically, preserves private progress and supports harmless retries',async()=>{
 const f=await fixture({rest:{kind:'sleep',placeId:'p_fixture_starter',startedAt:900}}),before=await f.row();
 const reviewId=await approve(f.plan),result=await apply(f.plan,reviewId),after=await f.row();
 assert.equal(result.status,'applied',JSON.stringify(result));assert.equal(await f.count(),1);
 assert.equal(after.revision,5);assert.deepEqual(JSON.parse(after.life_json),{...JSON.parse(before.life_json),mapRelease:mapIdentity(target)});
 for(const key of ['money','energy','session_token','pos_lng','pos_lat','heading','place_id','driving','last_action_at'])assert.equal(after[key],before[key],key);
 for(const secret of ['fixture-secret-not-for-journal','fixture-private-note','inventory','life_json'])assert.equal(JSON.stringify(result.receipt).includes(secret),false);
 await db.prepare('UPDATE players SET money=money+500,revision=revision+1,pos_lng=-.179 WHERE id=?').bind(f.id).run();
 await db.prepare("UPDATE map_transition_reviews SET status='revoked' WHERE id=?").bind(reviewId).run();
 const played=await f.row();assert.equal((await apply(f.plan,reviewId)).status,'already-applied');assert.deepEqual(await f.row(),played);
 assert.equal((await apply(f.plan,'another_review')).error,'MAP_TRANSITION_INVALID');
});

test('self checksums cannot approve plans; pending, expired and mismatched reviews hold without writes',async()=>{
 const f=await fixture(),before=await f.row();assert.equal((await apply(f.plan,'missing_review')).status,'held');
 for(const mismatch of [{status:'pending'},{status:'revoked'},{approved_by:null},{expires_at:Date.now()-1},
   {state_sha256:'b'.repeat(64)},{review_sha256:'b'.repeat(64)},{to_source_sha256:'b'.repeat(64)},
   {recovery_choice_sha256:'b'.repeat(64)},{reverses_transition_id:'not_an_inverse'}]){
  assert.equal((await apply(f.plan,await approve(f.plan,mismatch))).status,'held',JSON.stringify(mismatch));
 }
 assert.deepEqual(await f.row(),before);assert.equal(await f.count(),0);
});

test('concurrent duplicate requests apply once and competing approved plans cannot double-write',async()=>{
 const f=await fixture(),reviewId=await approve(f.plan);
 const outcomes=await Promise.all(Array.from({length:8},()=>apply(f.plan,reviewId)));
 assert.equal(outcomes.filter(r=>r.status==='applied').length,1,JSON.stringify(outcomes));
 assert.equal(outcomes.filter(r=>r.status==='already-applied').length,7);assert.equal(await f.count(),1);assert.equal((await f.row()).revision,5);
 const g=await fixture(),reviewA=await approve(g.plan),review=g.plan.review;
 const planB=planSavedMapTransition(g.plan.expected,review,options(review)),reviewB=await approve(planB);
 const competing=await Promise.all([apply(g.plan,reviewA),apply(planB,reviewB)]);
 assert.deepEqual(competing.map(r=>r.status).sort(),['applied','conflict']);assert.equal(await g.count(),1);
});

test('checkpoint, review revocation and expiry races at the batch boundary cannot claim receipts',async()=>{
 for(const race of ['checkpoint','revocation','expiry']){
  const f=await fixture(),reviewId=await approve(f.plan);
  const beforeBatch=race==='checkpoint'?{sql:'UPDATE players SET revision=revision+1,pos_lng=-.179 WHERE id=?',args:[f.id]}
   :{sql:`UPDATE map_transition_reviews SET ${race==='revocation'?"status='revoked'":'expires_at=1'} WHERE id=?`,args:[reviewId]};
  assert.equal((await apply(f.plan,reviewId,beforeBatch)).status,'conflict');assert.equal(await f.count(),0);
  assert.equal((await f.row()).revision,race==='checkpoint'?5:4);
 }
});

test('failed and silently ignored player writes roll back the receipt and allow a clean retry',async()=>{
 for(const behavior of ['ABORT','IGNORE']){
  const f=await fixture(),reviewId=await approve(f.plan),before=await f.row();
  await db.prepare(`CREATE TRIGGER fixture_fail BEFORE UPDATE ON players WHEN OLD.id='${f.id}' BEGIN SELECT RAISE(${behavior}${behavior==='ABORT'?",'fixture failure'":''}); END`).run();
  try{const result=await apply(f.plan,reviewId);assert.equal(result.error,'MAP_TRANSITION_FAILED',JSON.stringify(result));assert.deepEqual(await f.row(),before);assert.equal(await f.count(),0);}
  finally{await db.prepare('DROP TRIGGER fixture_fail').run();}
  assert.equal((await apply(f.plan,reviewId)).status,'applied');
 }
});

test('a receipt-insert trigger that changes expected state aborts the whole batch',async()=>{
 const f=await fixture(),reviewId=await approve(f.plan),before=await f.row();
 await db.prepare(`CREATE TRIGGER fixture_race AFTER INSERT ON map_transition_receipts WHEN NEW.player_id='${f.id}' BEGIN UPDATE players SET pos_lng=-.179 WHERE id=NEW.player_id; END`).run();
 try{assert.equal((await apply(f.plan,reviewId)).error,'MAP_TRANSITION_FAILED');assert.deepEqual(await f.row(),before);assert.equal(await f.count(),0);}
 finally{await db.prepare('DROP TRIGGER fixture_race').run();}
});

test('inverse planning uses the stored receipt and latest life; stale sockets cannot rewrite either map',async()=>{
 const f=await fixture();assert.equal((await apply(f.plan,await approve(f.plan))).status,'applied');
 const current=await f.row(),progress={...JSON.parse(current.life_json),inventory:{rice:12,shirt:1},home:'legon',properties:['starter','legon'],rest:{kind:'sleep',placeId:'p_fixture_legon',startedAt:Date.now()}};
 await db.prepare('UPDATE players SET life_json=?,money=money+750,revision=revision+1,last_action_at=? WHERE id=?').bind(JSON.stringify(progress),Date.now()-1,f.id).run();
 const before=await f.row(),review=reviewFor(before,{from:target,to:source});
 const inverse=await call({rollback:f.plan.transitionId,review,options:options(review)});assert.equal(inverse.status,'ready');
 assert.equal((await apply(inverse,await approve(inverse))).status,'applied');
 const after=await f.row();assert.deepEqual(JSON.parse(after.life_json),{...progress,mapRelease:mapIdentity(source)});assert.equal(after.money,100750);assert.equal(after.revision,before.revision+1);
 const held=await call({rollback:f.plan.transitionId,review,options:options(review)});assert.equal(held.status,'held');assert.equal(held.reason,'transition-already-reversed');
 // A pre-migration checkpoint requires both its old revision and map provenance.
 const stale=await db.prepare(`UPDATE players SET pos_lng=-.178 WHERE id=? AND revision=? AND ${SAVED_MAP_SQL}`).bind(f.id,4,...savedMapSqlValues(source)).run();
 assert.equal(stale.meta.changes,0);assert.equal((await f.row()).pos_lng,after.pos_lng);
});

test('expanded rollback requires an independently approved exact-state player choice',async()=>{
 const f=await fixture();const forward=await apply(f.plan,await approve(f.plan));assert.equal(forward.status,'applied');
 await db.prepare('UPDATE players SET pos_lng=.4,pos_lat=5.9,revision=revision+1 WHERE id=?').bind(f.id).run();
 const expanded=await f.row(),baseReview=reviewFor(expanded,{from:target,to:source});
 const held=await call({rollback:f.plan.transitionId,review:baseReview,options:options(baseReview)});assert.equal(held.status,'held');assert.deepEqual(held.choices,['hold','return-recorded-anchor']);
 const targetAnchor={...anchor(expanded),position:forward.receipt.beforeAnchor.position,elevation:forward.receipt.beforeAnchor.elevation,placeId:forward.receipt.beforeAnchor.placeId};
 const review=reviewFor(expanded,{from:target,to:source,targetAnchor}),choice={kind:'return-recorded-anchor',stateSha256:savedMapStateDigest(expanded),anchorTransitionId:f.plan.transitionId,receiptId:'fixture_player_choice'};
 const inverse=await call({rollback:f.plan.transitionId,review,options:options(review,{recoveryChoice:choice})});assert.equal(inverse.status,'ready');
 assert.equal((await apply(inverse,await approve(inverse,{recovery_choice_sha256:null}))).status,'held');assert.deepEqual(await f.row(),expanded);
 assert.equal((await apply(inverse,await approve(inverse))).status,'applied');assert.equal((await f.row()).pos_lng,f.plan.expected.pos_lng);
});

test('deleting the disposable player cascades private approval and location receipts',async()=>{
 const f=await fixture(),reviewId=await approve(f.plan);assert.equal((await apply(f.plan,reviewId)).status,'applied');
 await db.prepare('DELETE FROM players WHERE id=?').bind(f.id).run();
 assert.equal(await f.count(),0);assert.equal(await db.prepare('SELECT id FROM map_transition_reviews WHERE id=?').bind(reviewId).first(),null);
});

test('additive schema defaults to pending and keeps unrelated player data intact',async()=>{
 const f=await fixture(),before=await f.row(),reviewId=`pending_${++sequence}`;
 await db.prepare(`INSERT INTO map_transition_reviews(id,player_id,review_sha256,state_sha256,from_map_id,from_source_sha256,to_map_id,to_source_sha256) VALUES(?,?,?,?,?,?,?,?)`)
  .bind(reviewId,f.id,f.plan.reviewSha256,savedMapStateDigest(f.plan.expected),source.id,source.sourceSha256,target.id,target.sourceSha256).run();
 const review=await db.prepare('SELECT status,approved_by,approved_at,expires_at FROM map_transition_reviews WHERE id=?').bind(reviewId).first();
 assert.deepEqual(review,{status:'pending',approved_by:null,approved_at:0,expires_at:0});
 assert.equal((await apply(f.plan,reviewId)).status,'held');assert.deepEqual(await f.row(),before);assert.equal(await f.count(),0);
});

test('stale clocks and self-rehashed inventory changes cannot apply even with a registry review',async()=>{
 const f=await fixture(),reviewId=await approve(f.plan),before=await f.row();
 const stale=planSavedMapTransition(before,f.plan.review,options(f.plan.review,{now:Date.now()-300001}));assert.equal(stale.status,'ready');
 assert.equal((await apply(stale,await approve(stale))).reason,'rebuild-plan-with-current-clock');
 const tampered=structuredClone(f.plan);tampered.replacement.life_json=JSON.stringify({inventory:{rice:99999}});
 const {planSha256,...body}=tampered;tampered.planSha256=transitionDigest(body);
 assert.equal((await apply(tampered,reviewId)).error,'MAP_TRANSITION_INVALID');assert.deepEqual(await f.row(),before);assert.equal(await f.count(),0);
});

test('an inverse cannot substitute a different original receipt or use a corrupt journal',async()=>{
 const f=await fixture();const forward=await apply(f.plan,await approve(f.plan));assert.equal(forward.status,'applied');
 const row=await f.row(),review=reviewFor(row,{from:target,to:source});
 const forged={...forward.receipt,beforeStateSha256:'b'.repeat(64)};
 const inverse=planSavedMapTransition(row,review,options(review,{reverseOf:forged}));assert.equal(inverse.status,'ready');
 assert.equal((await apply(inverse,await approve(inverse))).status,'conflict');assert.deepEqual(await f.row(),row);assert.equal(await f.count(),1);
 await db.prepare("UPDATE map_transition_receipts SET receipt_json='{}' WHERE id=?").bind(f.plan.transitionId).run();
 const corrupt=await call({rollback:f.plan.transitionId,review,options:options(review)});assert.equal(corrupt.error,'MAP_TRANSITION_INVALID');assert.deepEqual(await f.row(),row);
});

test('caller mutation during an awaited D1 read cannot change the validated plan snapshot',async()=>{
 const f=await fixture(),reviewId=await approve(f.plan),before=await f.row();
 const result=await call({plan:f.plan,reviewId,mutateAfterRead:true});assert.equal(result.status,'applied',JSON.stringify(result));
 assert.deepEqual(JSON.parse((await f.row()).life_json),{...JSON.parse(before.life_json),mapRelease:mapIdentity(target)});
});
