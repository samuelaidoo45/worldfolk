import assert from 'node:assert/strict';
import {geometryHash} from './civic-frontage-survey.mjs';
import {BLOCK_COMPONENTS,nativeReferenceBinding} from './block-manifest.mjs';

// Build-time accounting of an already authored ensemble, never a frame-loop job.
// Explicit scope prevents historical context from accepting unrelated properties.
export function bindStarletsEnsemble({binding,buildings,references,owners}) {
 const ids=[23967999,1762890724,1762890726,1762890730];
 const families=['starlets-blue-office','starlets-gatehouse','starlets-kiosk','starlets-low-shop'];
 assert.equal(binding.schemaVersion,1);assert.equal(binding.ownerId,'independence-west-south');
 assert.equal(binding.referenceId,'starlets-west-office-2024');
 for(const key of ['currentAppearanceAccepted','wholePropertyAccepted','publicAdmissionGranted'])assert.equal(binding[key],false,'No acceptance or admission promotion');
 assert.deepEqual(binding.records.map(r=>r.sourceId),ids,'Whole reviewed ensemble required');
 const reference=references.find(r=>r.id===binding.referenceId);
 assert.ok(reference,'Registered historical source required');
 assert.equal(reference.source_url,binding.sourceUrl);assert.equal(reference.captured_month,binding.captureMonth);
 assert.equal(binding.captureMonth,'2024-08');
 const permitted=[['structure','facade','boundary','ground','activity'],['structure','roof','facade'],['structure','facade'],['structure','roof','facade']];
 const records=binding.records.map((r,i)=>{
  const b=buildings.find(b=>b.id===r.sourceId);
  assert.equal(b?.family,families[i]);assert.equal(r.family,b.family);
  assert.deepEqual(owners[r.sourceId],[binding.ownerId],'Do not transfer or duplicate ownership');
  assert.equal(geometryHash({type:'Polygon',coordinates:b.rings}),r.geometrySha256,'Complete native rings and courtyard required');
  assert.deepEqual(r.components.map(c=>c.kind),BLOCK_COMPONENTS.building);
  for(const c of r.components){
   assert.ok(['built-estimate','review-open'].includes(c.status));
   if(c.status==='built-estimate')assert.ok(permitted[i].includes(c.kind),'Unreviewed component promotion');
   assert.deepEqual(c.referenceIds,[binding.referenceId]);assert.ok(typeof c.note==='string'&&c.note.length>40);
   if(['access','persistence'].includes(c.kind))assert.equal(c.status,'review-open','A model is not a connected player visit');
  }
  return{sourceId:r.sourceId,ownerId:binding.ownerId,geometrySha256:r.geometrySha256,currentAppearanceAccepted:false,wholePropertyAccepted:false,components:structuredClone(r.components)};
 });
 const native_binding={status:'bound',note:'Only explicitly reviewed historical components of these four native plates. Does not certify current occupancy, admission, hidden elevations or connected persistence.',records:records.map(r=>({type:'building',sourceId:r.sourceId,components:r.components.filter(c=>c.status==='built-estimate').map(c=>c.kind)}))};
 nativeReferenceBinding({...reference,native_binding});
 return{records,references:references.map(r=>r.id===reference.id?{...r,native_binding}:r)};
}
