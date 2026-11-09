// Shared transition planning plus an explicit offline SQLite adapter. No CLI,
// provider connection, database discovery or runtime/schema activation.
// Review packets/ready plans contain private save state: never log or publish.
import {createHash} from 'node:crypto';
import {savedLife,savedMapCompatible,savedMapIdentity} from '../../public/game/map-save.js';

const COLUMNS=['id','revision','life_json','pos_lng','pos_lat','heading','driving','place_id','last_move_at','last_action_at'];
const SELECT=COLUMNS.join(',');
export const SAVED_MAP_COLUMNS=Object.freeze([...COLUMNS]);
const HASH=/^[a-f0-9]{64}$/;
const ID=/^[a-zA-Z0-9_-]{1,96}$/;
const validId=value=>typeof value==='string'&&ID.test(value);
const MAX_JSON_BYTES=1024*1024;
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const sameIdentity=(a,b)=>a?.id===b?.id&&a?.sourceSha256===b?.sourceSha256;
/** @returns {never} */
function fail(message){throw Object.assign(new Error(message),{code:'MAP_TRANSITION_INVALID'});}
function canonical(value,depth=0){
 if(depth>48)fail('Transition data nesting exceeds the limit');
 if(typeof value==='string'&&value.length>MAX_JSON_BYTES||Array.isArray(value)&&value.length>50000)fail('Transition field exceeds the limit');
 if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);
 if(typeof value==='number'){if(!Number.isFinite(value))fail('Transition data must be finite');return JSON.stringify(value);}
 if(Array.isArray(value))return '['+value.map(v=>canonical(v,depth+1)).join(',')+']';
 if(object(value)){
  const prototype=Object.getPrototypeOf(value);if(prototype!==Object.prototype&&prototype!==null)fail('Transition objects must be plain JSON');
  const keys=Object.keys(value);if(keys.length>50000)fail('Transition field exceeds the limit');
  return '{'+keys.sort().map(k=>JSON.stringify(k)+':'+canonical(value[k],depth+1)).join(',')+'}';
 }
 fail('Transition data must be JSON');
}
export function transitionDigest(value){
 const encoded=canonical(value);if(Buffer.byteLength(encoded)>MAX_JSON_BYTES)fail('Transition data exceeds the byte limit');
 return createHash('sha256').update(encoded).digest('hex');
}
function clone(value){return JSON.parse(canonical(value));}
function identity(release){return {id:release.id,sourceSha256:release.sourceSha256};}
function validRelease(r){return object(r)&&/^accra-[a-z0-9-]{1,64}$/.test(r.id)&&HASH.test(r.sourceSha256)&&Array.isArray(r.bounds)&&r.bounds.length===4&&r.bounds.every(Number.isFinite)&&r.bounds[0]<r.bounds[2]&&r.bounds[1]<r.bounds[3]&&r.bounds[0]>=-180&&r.bounds[2]<=180&&r.bounds[1]>=-85&&r.bounds[3]<=85;}
function inBounds(point,b){return point[0]>=b[0]&&point[0]<=b[2]&&point[1]>=b[1]&&point[1]<=b[3];}
function mapRow(row){
 const result=Object.fromEntries(COLUMNS.map(k=>[k,row[k]]));
 if(!validId(result.id)||!Number.isSafeInteger(result.revision)||result.revision<0||result.revision>=Number.MAX_SAFE_INTEGER||typeof result.life_json!=='string'||Buffer.byteLength(result.life_json)>MAX_JSON_BYTES)fail('Invalid saved-map row');
 if(![result.pos_lng,result.pos_lat,result.heading].every(Number.isFinite)||result.heading<0||result.heading>=360||![0,1].includes(result.driving)||typeof result.place_id!=='string'||!result.place_id||result.place_id.length>192)fail('Invalid saved position');
 for(const k of ['last_move_at','last_action_at'])if(!Number.isSafeInteger(result[k])||result[k]<0)fail('Invalid saved-map clock');
 savedLife(result.life_json);transitionDigest(result);return result;
}
export function savedMapStateDigest(row){return transitionDigest(mapRow(row));}
function anchor(row,life=savedLife(row.life_json)){
 const elevation=own(life,'elevation')?life.elevation:0;
 if(!Number.isFinite(elevation)||elevation<0||elevation>18)fail('Invalid saved platform elevation');
 return {position:[row.pos_lng,row.pos_lat],elevation,placeId:row.place_id,heading:row.heading,driving:row.driving};
}
function hold(...reasons){return {schema:1,status:'held',reasons};}
function active(value){return value!==undefined&&value!==null&&value!==false;}
function requireEvidence(review,kind,digest){return review.evidence.some(e=>object(e)&&e.kind===kind&&HASH.test(e.sha256)&&(!digest||e.sha256===digest));}
function preservedLife(value){
 const l=clone(savedLife(value));delete l.mapRelease;delete l.elevation;
 for(const key of ['transit','flight'])if(object(l[key]))delete l[key].mapRelease;
 return l;
}
function retainedTrips(life,review){
 const next=clone(life);
 if(active(life.transit)&&active(life.flight))return hold('overlapping-journeys');
 for(const kind of ['transit','flight']){
  const trip=life[kind];if(!active(trip))continue;
  if(!object(trip))return hold('invalid-'+kind);
  const witness=review.journeys?.[kind];
  if(!object(witness)||witness.tripSha256!==transitionDigest(trip))return hold(kind+'-review-required');
  if(!Number.isSafeInteger(trip.startedAt)||!Number.isSafeInteger(trip.endsAt)||trip.endsAt<=trip.startedAt)return hold('invalid-'+kind+'-clock');
  if(kind==='transit'){
   const coordinates=trip.coordinates;
   if(!Array.isArray(coordinates)||coordinates.length<2||coordinates.length>20000||coordinates.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||!inBounds(p,review.from.bounds)||!inBounds(p,review.to.bounds)))return hold('transit-route-coverage-unresolved');
   if(trip.progress!==undefined&&(!Number.isFinite(trip.progress)||trip.progress<0||trip.progress>1))return hold('invalid-transit-progress');
   const digest=transitionDigest(coordinates);
   if(witness.decision!=='exact-route-retained'||witness.fromGeometrySha256!==digest||witness.toGeometrySha256!==digest||!requireEvidence(review,'transit-route',witness.sourceEvidenceSha256))return hold('transit-route-retention-unverified');
  }else if(witness.decision!=='terminals-retained'||typeof trip.from!=='string'||typeof trip.to!=='string'||trip.from===trip.to||!requireEvidence(review,'flight-terminals',witness.sourceEvidenceSha256))return hold('flight-terminal-retention-unverified');
  next[kind]={...trip,mapRelease:identity(review.to)};
 }
 return {status:'ready',life:next};
}

// The checksum must come from the operator's accepted review, not from a game
// request supplying its own packet+checksum. This is an integrity boundary,
// not authentication and not a replacement for native/reference inspection.
export function planSavedMapTransition(input,review,options){
 try{
  const row=mapRow(input),life=savedLife(row.life_json),beforeAnchor=anchor(row,life);
  if(!object(review)||review.schema!==1||!validRelease(review.from)||!validRelease(review.to)||review.from.id===review.to.id)return hold('invalid-release-pair');
  if(!object(options)||!validId(options.transitionId)||!Number.isSafeInteger(options.now)||options.now<Math.max(row.last_move_at,row.last_action_at))return hold('invalid-transition-id-or-clock');
  if(!HASH.test(options.acceptedReviewSha256)||transitionDigest(review)!==options.acceptedReviewSha256)return hold('review-integrity-mismatch');
  if(review.saveStateSha256!==savedMapStateDigest(row))return hold('review-is-for-another-save-state');
  if(!savedMapCompatible(life,review.from)||!sameIdentity(savedMapIdentity(life),review.from))return hold('saved-map-provenance-mismatch');
  if(!inBounds(beforeAnchor.position,review.from.bounds))return hold('saved-position-outside-source');
  if(!Array.isArray(review.evidence)||review.evidence.length>32||!requireEvidence(review,'position-access')||!requireEvidence(review,'persistent-references'))return hold('position-and-reference-review-required');
  if(active(life.precinctActivity)&&!requireEvidence(review,'active-outdoor-activity'))return hold('outdoor-activity-review-required');
  if(active(life.rest)&&!requireEvidence(review,'active-rest'))return hold('rest-place-review-required');
  if(active(life.shift)&&!requireEvidence(review,'active-shift'))return hold('workplace-review-required');
  let target=beforeAnchor,recovery=null;
  if(options.reverseOf){
   const receipt=options.reverseOf;
   if(receipt.schema!==1||receipt.playerId!==row.id||!validId(receipt.transitionId)||!sameIdentity(receipt.to,review.from)||!sameIdentity(receipt.from,review.to))return hold('rollback-receipt-mismatch');
   if(!inBounds(target.position,review.to.bounds)){
    const choice=options.recoveryChoice;
    if(!choice||choice.kind==='hold')return {...hold('expanded-position-requires-player-choice'),choices:['hold','return-recorded-anchor']};
    if(choice.kind!=='return-recorded-anchor'||choice.stateSha256!==savedMapStateDigest(row)||choice.anchorTransitionId!==receipt.transitionId||!validId(choice.receiptId))return hold('recovery-choice-mismatch');
    if(['precinctActivity','rest','shift','transit','flight'].some(k=>active(life[k])))return hold('finish-or-explicitly-stop-activity-before-recovery');
    const old=receipt.beforeAnchor;
    if(!object(old)||!Array.isArray(old.position)||old.position.length!==2||!old.position.every(Number.isFinite)||!inBounds(old.position,review.to.bounds)||!Number.isFinite(old.elevation)||old.elevation<0||old.elevation>18||typeof old.placeId!=='string'||!old.placeId||old.placeId.length>192)return hold('recorded-anchor-invalid');
    target={...beforeAnchor,position:old.position.slice(),elevation:old.elevation,placeId:old.placeId};
    recovery=clone(choice);
   }else if(options.recoveryChoice&&options.recoveryChoice.kind!=='hold')return hold('recovery-choice-not-required');
  }else if(options.recoveryChoice||!inBounds(target.position,review.to.bounds))return hold('position-not-retained-forward-transition');
  if(review.targetAnchorSha256!==transitionDigest(target))return hold('target-access-review-mismatch');
  const trips=retainedTrips(life,review);if(trips.status!=='ready')return trips;
  const next={...trips.life,mapRelease:identity(review.to)};
  if(recovery)next.elevation=target.elevation;
  if(!savedMapCompatible(next,review.to)||canonical(preservedLife(next))!==canonical(preservedLife(life)))return hold('non-map-progress-would-change');
  const replacement={...row,pos_lng:target.position[0],pos_lat:target.position[1],place_id:target.placeId,life_json:JSON.stringify(next),last_move_at:options.now,revision:row.revision+1};
  const body={schema:1,status:'ready',transitionId:options.transitionId,playerId:row.id,from:clone(review.from),to:clone(review.to),expected:row,replacement,review:clone(review),reviewSha256:options.acceptedReviewSha256,at:options.now,reverseOf:options.reverseOf?clone(options.reverseOf):null,recoveryChoice:recovery};
  return {...body,planSha256:transitionDigest(body)};
 }catch(error){if(error.code==='MAP_TRANSITION_INVALID'||error.code==='MAP_SAVE_MIGRATION_REQUIRED')return hold(error.message);throw error;}
}

export function initializeMapTransitionJournal(db){
 db.exec(`CREATE TABLE IF NOT EXISTS worldfolk_map_transitions(
  id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, plan_sha256 TEXT NOT NULL,
  receipt_json TEXT NOT NULL, receipt_sha256 TEXT NOT NULL,
  applied_revision INTEGER NOT NULL, reversed_transition_id TEXT UNIQUE,
  created_at INTEGER NOT NULL
 )`);
}
export function decodeMapTransitionReceipt(record){
 if(!record)return null;
 const receipt=JSON.parse(record.receipt_json);
 if(transitionDigest(receipt)!==record.receipt_sha256||receipt.transitionId!==record.id||receipt.playerId!==record.player_id)fail('Transition journal integrity mismatch');
 return receipt;
}
export function readMapTransitionReceipt(db,id){
 if(!validId(id))fail('Invalid transition ID');
 return decodeMapTransitionReceipt(db.prepare('SELECT id,player_id,receipt_json,receipt_sha256 FROM worldfolk_map_transitions WHERE id=?').get(id));
}
export function planSavedMapRollback(db,id,review,options){
 const receipt=readMapTransitionReceipt(db,id);if(!receipt)return hold('transition-not-found');
 if(db.prepare('SELECT id FROM worldfolk_map_transitions WHERE reversed_transition_id=?').get(id))return hold('transition-already-reversed');
 const row=db.prepare(`SELECT ${SELECT} FROM players WHERE id=?`).get(receipt.playerId);
 if(!row)return hold('player-not-found');
 return planSavedMapTransition(row,review,{...options,reverseOf:receipt});
}

export function validateSavedMapPlan(plan){
 if(!object(plan)||plan.status!=='ready')fail('A reviewed ready plan is required');
 const {planSha256,...body}=plan;
 if(!HASH.test(planSha256)||transitionDigest(body)!==planSha256)fail('Transition plan integrity mismatch');
 // Revalidate the complete plan, not just its self-reported ready flag/hash.
 const checked=planSavedMapTransition(plan.expected,plan.review,{transitionId:plan.transitionId,now:plan.at,acceptedReviewSha256:plan.reviewSha256,reverseOf:plan.reverseOf,recoveryChoice:plan.recoveryChoice});
 if(!('planSha256' in checked)||checked.status!=='ready'||checked.planSha256!==planSha256)fail('Transition plan validation failed');
 return checked;
}
export function mapTransitionReceipt(plan){
 return {schema:1,transitionId:plan.transitionId,playerId:plan.playerId,from:identity(plan.from),to:identity(plan.to),beforeAnchor:anchor(plan.expected),afterAnchor:anchor(plan.replacement),beforeStateSha256:savedMapStateDigest(plan.expected),afterStateSha256:savedMapStateDigest(plan.replacement),reviewSha256:plan.reviewSha256,appliedRevision:plan.replacement.revision,at:plan.at,reverses:plan.reverseOf?.transitionId||null,recoveryChoice:plan.recoveryChoice};
}
export function applySavedMapTransition(db,input){
 const plan=validateSavedMapPlan(input),planSha256=plan.planSha256;
 let begun=false;
 try{
  db.exec('BEGIN IMMEDIATE');begun=true;
  const previous=db.prepare('SELECT id,player_id,plan_sha256,receipt_json,receipt_sha256 FROM worldfolk_map_transitions WHERE id=?').get(plan.transitionId);
  if(previous){
   if(previous.player_id!==plan.playerId||previous.plan_sha256!==planSha256)fail('Transition ID already belongs to a different plan');
   const receipt=decodeMapTransitionReceipt(previous);db.exec('COMMIT');begun=false;return {status:'already-applied',receipt};
  }
  const current=db.prepare(`SELECT ${SELECT} FROM players WHERE id=?`).get(plan.playerId);
  if(!current||savedMapStateDigest(current)!==savedMapStateDigest(plan.expected)){db.exec('ROLLBACK');begun=false;return {status:'conflict'};}
  if(plan.reverseOf){
   const stored=readMapTransitionReceipt(db,plan.reverseOf.transitionId);
   if(!stored||transitionDigest(stored)!==transitionDigest(plan.reverseOf))fail('Rollback must use the stored transition receipt');
  }
  const receipt=mapTransitionReceipt(plan);
  db.prepare('INSERT INTO worldfolk_map_transitions(id,player_id,plan_sha256,receipt_json,receipt_sha256,applied_revision,reversed_transition_id,created_at) VALUES(?,?,?,?,?,?,?,?)').run(plan.transitionId,plan.playerId,planSha256,JSON.stringify(receipt),transitionDigest(receipt),receipt.appliedRevision,receipt.reverses,plan.at);
  const p=plan.replacement,e=plan.expected;
  const result=db.prepare(`UPDATE players SET pos_lng=?,pos_lat=?,place_id=?,life_json=?,last_move_at=?,revision=?
   WHERE id=? AND revision=? AND life_json=? AND pos_lng IS ? AND pos_lat IS ? AND heading=? AND driving=? AND place_id=? AND last_move_at=? AND last_action_at=?`).run(p.pos_lng,p.pos_lat,p.place_id,p.life_json,p.last_move_at,p.revision,e.id,e.revision,e.life_json,e.pos_lng,e.pos_lat,e.heading,e.driving,e.place_id,e.last_move_at,e.last_action_at);
  if(result.changes!==1)fail('Conditional transition write failed');
  db.exec('COMMIT');begun=false;return {status:'applied',receipt};
 }catch(error){if(begun)db.exec('ROLLBACK');throw error;}
}
