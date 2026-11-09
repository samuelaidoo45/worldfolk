import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {assessConstructionEvidence} from '../scripts/city/evidence.mjs';
const policy = JSON.parse(fs.readFileSync(new URL('../docs/realism/city-source-policy.json', import.meta.url)));
const batch = () => ({map: {checksumVerified: true, sha256: 'a'.repeat(64), dataThrough: '2026-10-22T20:21:33Z'}, nativeSourceIds: [123], preserveContours: true, references: [{id: 'street', sourceUrl: 'https://www.google.com/maps/', credit: 'Photographer', visuallyReviewed: true, capturedOn: '2026-09-01'}], components: [{id: 'front', type: 'building', exact: true, referenceIds: ['street']}]});
test('current map and reviewed capture only permit review; they never auto-accept a replica', () => {
  const result = assessConstructionEvidence(batch(), policy, '2026-10-23');
  assert.equal(result.eligibleForAcceptanceReview, true); assert.equal(result.accepted, false);
});
test('recent uploads cannot make old or unknown captures current', () => {
  for (const capturedOn of [null, '2022-08-01', '2026-12-01']) {
    const b = batch(); b.references[0].capturedOn = capturedOn; b.references[0].uploadedOn = '2026-10-23';
    assert.ok(assessConstructionEvidence(b, policy, '2026-10-23').errors.includes('front:current-visual-evidence-missing'));
  }
  const b = batch(); b.references[0].laterWorksUnresolved = true;
  assert.equal(assessConstructionEvidence(b, policy, '2026-10-23').eligibleForAcceptanceReview, false);
});
test('generic grass zones and automatic roadside pavements cannot pass as observed surfaces', () => {
  const b = batch(); b.components = [{id:'park',type:'surface',exact:false,referenceIds:['street']},{id:'sidewalk',type:'pavement',exact:true,referenceIds:['street']}];
  const result = assessConstructionEvidence(b, policy, '2026-10-23');
  assert.ok(result.errors.includes('park:surface-provenance-missing')); assert.ok(result.errors.includes('park:estimated-not-accepted')); assert.ok(result.errors.includes('sidewalk:pavement-extent-unverified'));
  b.components[0].exact = true; b.components[0].observedPolygon = 'surface-survey-1'; b.components[1].mappedFootway = 1234;
  assert.equal(assessConstructionEvidence(b, policy, '2026-10-23').eligibleForAcceptanceReview, true);
});
test('stale or unverified map sources fail the construction currency gate', () => {
  const b = batch(); b.map.dataThrough = '2026-10-01'; b.map.checksumVerified = false;
  const result = assessConstructionEvidence(b, policy, '2026-10-23');
  assert.ok(result.errors.includes('map-source-not-current')); assert.ok(result.errors.includes('map-source-checksum-unverified'));
});
