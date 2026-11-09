import {assertPartialAuthoredAccounting} from './helpers/civic-frontage-accounting.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {reviewAerialPlan} from '../scripts/city/aerial-plan-review.mjs';
import {projectCachedTilePoint} from '../scripts/city/imagery-citation.mjs';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
const source = JSON.parse(fs.readFileSync('docs/realism/starlets-service-source.json'));
const report = JSON.parse(fs.readFileSync('docs/realism/starlets-service-native-review.json'));
const args = {nativeGeometry: report.completeNativeGeometry,
  roofPixels: source.aerial.selectedRoofPixels, frame: source.aerial.frame,
  imageSize: source.aerial.imageSize,
  attributes: source.aerial.attributes, reviewedOn: source.reviewed};

test('the native/roof review reproduces all source pins and keeps the entire old contour and height provenance', () => {
  for (const [p,h] of Object.entries(report.inputSha256)) {
    assert.equal(createHash('sha256').update(fs.readFileSync(p)).digest('hex'), h, p);
  }
  const native = JSON.parse(gunzipSync(fs.readFileSync(source.nativeFile)))
    .features.find(f => f.id === source.sourceId);
  assert.deepEqual(report.completeNativeGeometry, native.geometry);
  assert.equal(native.geometry.coordinates[0].length, 11);
  assert.deepEqual(report.comparison.sourceImageSize,[512,256]);
  assert.equal(report.comparison.nativeFullyInsideFrame,true);
  assert.deepEqual(reviewAerialPlan(args), report.comparison);
  assert.equal(source.osmId * 2, source.sourceId);
  assert.equal(report.heightMeasured, false);
  assert.equal(report.rawWayTags.version, 2);
  assert.equal(report.rawWayTags.tags.height, undefined);
  assert.equal(report.rawWayTags.tags['building:levels'], undefined);
});
test('dated and undated views remain distinct and mismatched roof context cannot become a native owner or completed construction', () => {
  assert.equal(report.comparison.citation.capturedOn, '2025-04-11');
  assert.equal(report.comparison.citation.publishedOn, null);
  assert.equal(report.comparison.citation.uploadedOn, null);
  assert.equal(report.comparison.citation.recentConfirmedCapture, false);
  assert.equal(source.otherSources[0].captureMonth, '2024-08');
  assert.deepEqual(source.otherSources[0].availableCaptureMonthsObserved, ['2024-08','2016-02']);
  assert.equal(source.otherSources[1].captureDate, null);
  assert.equal(source.otherSources[2].captureMonth, '2016-01');
  assert.ok(report.comparison.selectedRoofOutsideNativeFraction > .4);
  assert.ok(report.comparison.nativeOutsideSelectionFraction > .07);
  assert.equal(report.comparison.absolutePlanAccuracyMetres, null);
  for (const key of ['activationAllowed','planCorrespondenceAccepted','currentAppearanceAccepted']) {
    assert.equal(report.assessment[key], false);
  }
  assert.equal(report.runtimeChanged, false); assert.equal(report.constructed, false);
  assert.equal(report.nativeOwnershipAdded, false); assert.equal(report.countsAsCompletedProperty, false);
  assert.equal(CITY_LANDMARKS.some(s => s.sourceIds?.includes(source.sourceId)), false);
  assert.equal(report.publicAdmissionGranted, false);
  const ledger=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json'));
  const hold=ledger.candidateSourceReviewHolds.find(h=>h.type==='building'&&h.sourceId===source.sourceId);
  assert.equal(hold.countsAsCompletedProperty,false);
  assert.equal(hold.nativeOwnershipAdded,false);
  assertPartialAuthoredAccounting(ledger);
  assert.equal(ledger.counts.existingPilotLinks,31);
});
test('even a perfect, freshly dated pixel overlap cannot certify a revised footprint, activation or present appearance', () => {
  const exact = report.completeNativeGeometry.coordinates[0].map(p => projectCachedTilePoint(p,args.frame));
  const recent = {...args.attributes, SRC_DATE: 20261103, SRC_DATE2: Date.UTC(2026,10,3)};
  const before = JSON.stringify(args.nativeGeometry);
  const result = reviewAerialPlan({...args, roofPixels: exact, attributes: recent});
  assert.ok(result.selectedRoofOutsideNativeArea < 1e-8);
  assert.ok(result.nativeOutsideSelectionArea < 1e-8);
  assert.equal(result.citation.recentConfirmedCapture, true);
  assert.equal(result.activationAllowed, false);
  assert.equal(result.currentAppearanceAccepted, false);
  assert.equal(result.footprintRevisionAuthorized, false);
  assert.equal(result.nativeGeometryChanged, false);
  assert.equal(JSON.stringify(args.nativeGeometry), before);
});
test('complete native holes survive image-space comparison and invalid or unbounded selections are rejected', () => {
  const outer = [[-.198,5.5506],[-.1979,5.5506],[-.1979,5.5507],[-.198,5.5507],[-.198,5.5506]];
  const hole = [[-.19797,5.55063],[-.19797,5.55067],[-.19793,5.55067],[-.19793,5.55063],[-.19797,5.55063]];
  const nativeGeometry = {type:'Polygon',coordinates:[outer,hole]};
  const result = reviewAerialPlan({...args,nativeGeometry,roofPixels:outer.map(p=>projectCachedTilePoint(p,args.frame))});
  assert.equal(result.nativePixels.length,2);
  assert.ok(Math.abs(result.selectedRoofOutsideNativeFraction-.16)<1e-6);
  assert.throws(()=>reviewAerialPlan({...args,roofPixels:[[0,0],[1,1],[2,2],[0,0]]}),/Nondegenerate/);
  assert.throws(()=>reviewAerialPlan({...args,roofPixels:[[0,0],[700,0],[1,1],[0,0]]}),/Bounded/);
  assert.throws(()=>reviewAerialPlan({...args,imageSize:null}),/dimensions/);
  const outside = {type:'Polygon',coordinates:[outer.map(([x,y])=>[x-.002,y])]};
  const full = reviewAerialPlan({...args,nativeGeometry:outside});
  assert.equal(full.nativeFullyInsideFrame,false);
  assert.equal(full.nativePixels[0].length,outside.coordinates[0].length);
  assert.equal(full.activationAllowed,false);
  assert.throws(()=>reviewAerialPlan({...args,nativeGeometry:{type:'Polygon',coordinates:[outer.slice(0,-1)]}}),/closed/);
});
