import test from 'node:test';
import assert from 'node:assert/strict';
import {migrationPlan,removedBounds} from '../scripts/city/plan-map-migration.mjs';
import {ACTIVE_MAP_RELEASE} from '../public/game/map-release.js';

test('coverage subtraction retains disjoint strips, complete exclusion and unchanged bounds',()=>{
 assert.deepEqual(removedBounds([0,0,10,10],[-1,-1,11,11]),[]);
 assert.deepEqual(removedBounds([0,0,10,10],[0,2,10,11]),[[0,0,10,2]]);
 assert.deepEqual(removedBounds([0,0,10,10],[20,20,30,30]),[[0,0,10,10]]);
 const strips=removedBounds([0,0,10,10],[2,3,8,7]);assert.equal(strips.reduce((n,[w,s,e,t])=>n+(e-w)*(t-s),0),76);
 assert.throws(()=>removedBounds([0,0,NaN,1],[0,0,1,1]),/Invalid/);
});
test('audited source identity never substitutes for a saved-life/rollback migration',()=>{
 const active={sourceSha256:ACTIVE_MAP_RELEASE.sourceSha256,bounds:ACTIVE_MAP_RELEASE.bounds},hash='a'.repeat(64),inputSha256={'source.json':'source','layers.json':'layers','graph.json':'graph'};
 const candidate={bundleId:'accra-fixture-v2',sourceSha256:hash,inputSha256,bounds:[-.5,5.45,.7,6.1],regionBounds:[-.48,5.47,.68,6.08]};
 const witness={sourceSha256:hash,inputSha256},ownership={candidateSource:{sha256:hash},sources:[{featureId:42,sites:['cover'],status:'missing-candidate-building'}]};
 const before=JSON.stringify({active,candidate,witness,ownership});
 const result=migrationPlan(active,candidate,witness,ownership);
 assert.equal(result.mapActivationAccepted,false);assert.deepEqual(result.legacyDisplayStripsExcludedByCandidate,[[-.4,5.4,.12,5.45]]);
 assert.ok(result.expandedDisplayStripsUnsupportedAfterRollback.length);assert.match(result.blockers.join(' '),/never randomly respawn/);
 assert.match(result.authoredSourceDispositions[0].decision,/Retain existing/);assert.equal(JSON.stringify({active,candidate,witness,ownership}),before);
 assert.throws(()=>migrationPlan(active,{...candidate,inputSha256:{...inputSha256,'graph.json':'another'}},witness,ownership),/different candidate/);
 assert.throws(()=>migrationPlan(active,{...candidate,sourceSha256:'f'.repeat(64)},witness,ownership),/mismatch/);
 assert.throws(()=>migrationPlan({...active,bounds:[0,0,1,1]},candidate,witness,ownership),/compiled release/);
});
