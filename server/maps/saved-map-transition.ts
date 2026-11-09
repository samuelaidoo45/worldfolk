// Internal D1 adapter, deliberately not registered as a game/HTTP endpoint.
// An independent maintainer-controlled review must already exist. A plan/hash
// supplied by a browser is never approval. No schema setup or provider access.
import {SAVED_MAP_COLUMNS,decodeMapTransitionReceipt,mapTransitionReceipt,planSavedMapTransition,
  savedMapStateDigest,transitionDigest,validateSavedMapPlan} from '../../scripts/city/saved-map-transition.mjs';

type Store = Pick<D1DatabaseSession,'prepare'|'batch'>;
type Database = Store & {withSession?:(constraint:string)=>Store};
type ReceiptRow = {id:string;player_id:string;review_id:string;claim_id:string;plan_sha256:string;
  receipt_json:string;receipt_sha256:string;applied_revision:number};
type ReviewRow = {id:string;player_id:string;review_sha256:string;state_sha256:string;
  from_map_id:string;from_source_sha256:string;to_map_id:string;to_source_sha256:string;
  reverses_transition_id:string|null;recovery_choice_sha256:string|null;status:string;
  approved_by:string|null;approved_at:number;expires_at:number};

const ID=/^[A-Za-z0-9_-]{1,96}$/;
const SELECT=SAVED_MAP_COLUMNS.join(',');
const MATCH=SAVED_MAP_COLUMNS.map(column=>`p.${column} IS ?`).join(' AND ');
const RECEIPT_SELECT='id,player_id,review_id,claim_id,plan_sha256,receipt_json,receipt_sha256,applied_revision';
const DB_NOW="CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)";
const held=(reason:string)=>({status:'held',reason});
const values=(row:Record<string,unknown>)=>SAVED_MAP_COLUMNS.map(column=>row[column]);
function fail(message:string,code='MAP_TRANSITION_INVALID'):never{throw Object.assign(new Error(message),{code});}
function primary(db:Database):Store{return db.withSession?db.withSession('first-primary'):db;}
function receipt(record:ReceiptRow){
  const value=decodeMapTransitionReceipt(record);
  if(!value||value.reviewId!==record.review_id||value.appliedRevision!==record.applied_revision)fail('Map transition receipt integrity mismatch');
  return value;
}
function priorResult(record:ReceiptRow,plan:ReturnType<typeof validateSavedMapPlan>,reviewId:string,claimId?:string){
  if(record.player_id!==plan.playerId||record.plan_sha256!==plan.planSha256||record.review_id!==reviewId)fail('Transition ID already belongs to another plan or review');
  return {status:record.claim_id===claimId?'applied':'already-applied',receipt:receipt(record)};
}

function approved(row:ReviewRow|null,plan:ReturnType<typeof validateSavedMapPlan>,now:number){
  if(!row||row.status!=='approved'||!row.approved_by||!ID.test(row.approved_by)
    ||!Number.isSafeInteger(row.approved_at)||!Number.isSafeInteger(row.expires_at)
    ||row.approved_at<0||row.approved_at>now||row.expires_at<=now)return false;
  return row.player_id===plan.playerId&&row.review_sha256===plan.reviewSha256
    &&row.state_sha256===savedMapStateDigest(plan.expected)
    &&row.from_map_id===plan.from.id&&row.from_source_sha256===plan.from.sourceSha256
    &&row.to_map_id===plan.to.id&&row.to_source_sha256===plan.to.sourceSha256
    &&row.reverses_transition_id===(plan.reverseOf?.transitionId||null)
    &&row.recovery_choice_sha256===(plan.recoveryChoice?transitionDigest(plan.recoveryChoice):null);
}

/** Apply an independently approved plan. The library never creates approvals.
 * Keep plans/private save JSON out of public responses/logs. Caller authorization
 * and evidence acceptance belong to the future maintainer/recovery workflow. */
export async function applyD1SavedMapTransition(db:Database,input:unknown,reviewId:string){
  if(typeof reviewId!=='string'||!ID.test(reviewId))fail('Invalid independent review ID');
  // Replanning returns a private deep snapshot, isolating asynchronous reads
  // from mutation of the caller's original ready-plan object.
  const plan=validateSavedMapPlan(input),store=primary(db);
  const previous=await store.prepare(`SELECT ${RECEIPT_SELECT} FROM map_transition_receipts WHERE id=?`).bind(plan.transitionId).first<ReceiptRow>();
  if(previous)return priorResult(previous,plan,reviewId);
  const now=Date.now();
  if(plan.at>now||now-plan.at>300000)return held('rebuild-plan-with-current-clock');
  const review=await store.prepare('SELECT * FROM map_transition_reviews WHERE id=?').bind(reviewId).first<ReviewRow>();
  if(!approved(review,plan,now))return held('independent-review-required-or-expired');
  const approval=review!,claimId=crypto.randomUUID();
  const record={...mapTransitionReceipt(plan),reviewId,approvedBy:approval.approved_by};
  const original=plan.reverseOf;
  const reversalGuard=original?`AND EXISTS(SELECT 1 FROM map_transition_receipts o WHERE o.id=? AND o.player_id=? AND o.receipt_sha256=?)
    AND NOT EXISTS(SELECT 1 FROM map_transition_receipts i WHERE i.reversed_transition_id=?)`:'';
  const insert=store.prepare(`INSERT INTO map_transition_receipts
    (id,player_id,review_id,claim_id,plan_sha256,receipt_json,receipt_sha256,applied_revision,reversed_transition_id,created_at)
    SELECT ?,?,?,?,?,?,?,?,?,? FROM players p JOIN map_transition_reviews r ON r.player_id=p.id
    WHERE r.id=? AND r.status='approved' AND r.review_sha256=? AND r.state_sha256=?
      AND r.from_map_id=? AND r.from_source_sha256=? AND r.to_map_id=? AND r.to_source_sha256=?
      AND r.reverses_transition_id IS ? AND r.recovery_choice_sha256 IS ?
      AND r.approved_by IS ? AND r.approved_at IS ? AND r.expires_at IS ?
      AND r.approved_at<=${DB_NOW} AND r.expires_at>${DB_NOW}
      AND ${MATCH} ${reversalGuard}
    ON CONFLICT DO NOTHING`).bind(plan.transitionId,plan.playerId,reviewId,claimId,plan.planSha256,
      JSON.stringify(record),transitionDigest(record),plan.replacement.revision,original?.transitionId||null,plan.at,
      reviewId,plan.reviewSha256,savedMapStateDigest(plan.expected),plan.from.id,plan.from.sourceSha256,plan.to.id,plan.to.sourceSha256,
      original?.transitionId||null,plan.recoveryChoice?transitionDigest(plan.recoveryChoice):null,
      approval.approved_by,approval.approved_at,approval.expires_at,...values(plan.expected),
      ...(original?[original.transitionId,plan.playerId,transitionDigest(original),original.transitionId]:[]));
  const target=plan.replacement;
  const update=store.prepare(`UPDATE players AS p SET pos_lng=?,pos_lat=?,place_id=?,life_json=?,last_move_at=?,revision=?
    WHERE ${MATCH} AND EXISTS(SELECT 1 FROM map_transition_receipts j WHERE j.id=? AND j.claim_id=?)`)
    .bind(target.pos_lng,target.pos_lat,target.place_id,target.life_json,target.last_move_at,target.revision,
      ...values(plan.expected),plan.transitionId,claimId);
  // A skipped/trigger-ignored player update is not a successful transaction.
  // Setting NOT NULL applied_revision to NULL deliberately aborts the batch if
  // this attempt claimed a receipt but the complete post-state is absent.
  const assertApplied=store.prepare(`UPDATE map_transition_receipts SET applied_revision=CASE
    WHEN EXISTS(SELECT 1 FROM players p WHERE ${MATCH}) THEN ? ELSE NULL END WHERE id=? AND claim_id=?`)
    .bind(...values(target),target.revision,plan.transitionId,claimId);
  let result:D1Result<ReceiptRow>[];
  try{
    result=await store.batch<ReceiptRow>([insert,update,assertApplied,
      store.prepare(`SELECT ${RECEIPT_SELECT} FROM map_transition_receipts WHERE id=?`).bind(plan.transitionId)]);
  }catch{fail('Map transition transaction failed','MAP_TRANSITION_FAILED');}
  if(result.length!==4||result.some(row=>!row.success))fail('Map transition transaction failed','MAP_TRANSITION_FAILED');
  const applied=result[3].results[0];
  if(!applied)return {status:'conflict'};
  return priorResult(applied,plan,reviewId,claimId);
}

/** Read-only inverse planning preserves the latest current life. Approval for
 * the exact inverse/recovery choice is still independently required at apply. */
export async function planD1SavedMapRollback(db:Database,id:string,review:unknown,options:Record<string,unknown>){
  if(typeof id!=='string'||!ID.test(id))fail('Invalid transition ID');
  const store=primary(db),original=await store.prepare(`SELECT ${RECEIPT_SELECT} FROM map_transition_receipts WHERE id=?`).bind(id).first<ReceiptRow>();
  if(!original)return held('transition-not-found');
  const stored=receipt(original);
  if(await store.prepare('SELECT id FROM map_transition_receipts WHERE reversed_transition_id=?').bind(id).first())return held('transition-already-reversed');
  const player=await store.prepare(`SELECT ${SELECT} FROM players WHERE id=?`).bind(stored.playerId).first();
  if(!player)return held('player-not-found');
  return planSavedMapTransition(player,review,{...options,reverseOf:stored});
}
