import assert from 'node:assert/strict';
import {geometryHash} from '../../scripts/city/civic-frontage-survey.mjs';
// Four already-owned Starlets plates were reconciled after the fourteen earlier
// partial bindings. None of these eighteen records is an accepted property.
const expected=[10518689,23967999,314034328,413669876,413669996,1202583874,1202583888,1202583894,1275502116,1275502132,1275502146,1275502148,1275502150,1275502152,1275502154,1762890724,1762890726,1762890730].sort((a,b)=>a-b);
export function assertPartialAuthoredAccounting(report){
 const rows=report.records.filter(r=>r.layer==='building'&&r.separateAuthoredWork);
 assert.deepEqual(rows.map(r=>r.sourceId).sort((a,b)=>a-b),expected);
 assert.equal(report.counts.separateAuthoredEstimateProperties,expected.length);
 assert.equal(report.counts.existingPilotLinks,31);
 for(const row of rows){
  assert.equal(row.currentAppearanceAccepted,false);assert.equal(row.wholePropertyAccepted,false);assert.equal(row.publicAdmissionGranted,false);
  assert.equal(row.separateAuthoredWork.wholePropertyAccepted,false);
  assert.ok(row.ownerIds.includes(row.separateAuthoredWork.ownerId));
  assert.ok(row.fragments.some(f=>geometryHash(f.geometry)===row.separateAuthoredWork.geometrySha256),'complete native contour/holes are retained');
 }
 for(const id of [23967999,1762890724,1762890726,1762890730])assert.deepEqual(rows.find(r=>r.sourceId===id).ownerIds,['independence-west-south'],'reconciliation is not new ownership');
}
