import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativeReferenceBinding} from '../scripts/city/block-manifest.mjs';
import {auditFiniteGroundEdge} from '../scripts/city/panorama-finite-ground.mjs';
const origin = [-.197, 5.551], sx = 111320 * Math.cos(origin[1] * Math.PI / 180);
const geo = ([e,n]) => [origin[0] + e / sx, origin[1] + n / 111320];
const cameras = [-6, 6, 0].map((x,i) => ({id:String(i),pano:'origin'+i,position:geo([x,-10]),headingDegrees:0,pitchDegrees:0,viewport:[1728,958],verticalFovDegreesEstimated:90}));
const project = (c,[e,n]) => [864 + 479 * (e - (c.position[0] - origin[0]) * sx) / (n + 10), 479 + 479 * 2.4 / (n + 10)];
const control = {perCamera:cameras.map(c => ({cameraId:c.id,relativeHeightMetres:-2.4}))};
const base = {cameras,control,span:[geo([-3,0]),geo([3,0])],estimatedHeightAboveControlMetres:0};
const edge = ranges => cameras.map((c,i) => ranges[i].map(x => project(c,[x,0])));
const all = [[-4,4],[-4,4],[-4,4]];
test('shared finite edges reproduce a conditional six-metre span without accepting terrain or current imagery', () => {
  const r = auditFiniteGroundEdge({...base,pixels:edge(all)});
  assert.ok(Math.abs(r.overlapLengthMetres-6)<1e-5);
  assert.equal(r.status,'relative-consistency-only');
  assert.ok(r.maxCrossViewSpreadMetres<1e-5);
  for (const key of ['extrapolated','runtimeActivationAllowed','currentConditionAccepted','actualPavingHeightMeasured','averagedPolygonCreated']) assert.equal(r[key],false);
});
test('collinear but disjoint visible segments cannot manufacture a bridging edge', () => {
  const r = auditFiniteGroundEdge({...base,pixels:edge([[-4,-1],[1,4],[-4,4]])});
  assert.equal(r.status,'no-shared-finite-span');assert.equal(r.overlapLengthMetres,0);assert.equal(r.span,null);assert.deepEqual(r.perCamera,[]);
});
test('partial overlap trims both ends to observed support instead of extrapolating requested bounds', () => {
  const r = auditFiniteGroundEdge({...base,pixels:edge([[-4,1],[-1,4],[-2,2]])});
  assert.ok(Math.abs(r.overlapLengthMetres-2)<1e-5);
  assert.ok(Math.abs((r.span[0][0]-geo([-1,0])[0])*sx)<1e-5);
  assert.ok(Math.abs((r.span[1][0]-geo([1,0])[0])*sx)<1e-5);
});
test('reversed pixel endpoints retain the same finite intersection', () => {
  const p = edge(all), forward = auditFiniteGroundEdge({...base,pixels:p});
  const reversed = auditFiniteGroundEdge({...base,pixels:p.map(row=>[...row].reverse())});
  assert.deepEqual(reversed.span,forward.span);
  assert.deepEqual(reversed.perCamera,forward.perCamera);
  assert.deepEqual(reversed.observations.map(row=>row.intervalMetres),forward.observations.map(row=>row.intervalMetres));
});
test('a rotated view at the same origin cannot pretend to be a second independent camera', () => {
  assert.throws(()=>auditFiniteGroundEdge({...base,cameras:[cameras[0],{...cameras[0],id:'rotated',headingDegrees:20}],pixels:edge(all).slice(0,2)}),/duplicate/);
  assert.throws(()=>auditFiniteGroundEdge({...base,cameras:[cameras[0],{...cameras[1],pano:cameras[0].pano}],pixels:edge(all).slice(0,2)}),/duplicate/);
});
test('unbounded, horizon and degenerate observations fail closed', () => {
  assert.throws(()=>auditFiniteGroundEdge({...base,pixels:edge(all).map(p=>[p[0],p[0]])}),/degenerate/);
  assert.throws(()=>auditFiniteGroundEdge({...base,pixels:edge(all).map(row=>row.map(p=>[p[0],479]))}),/horizon|weak/);
  assert.throws(()=>auditFiniteGroundEdge({...base,pixels:edge(all).map(row=>row.map(p=>[p[0],480]))}),/200m|unbounded/);
});
test('historical three-origin roadside review pins distinct grate controls and rejects repeated-grate confusion', () => {
  const r = JSON.parse(readFileSync(new URL('../docs/realism/valco-finite-kerb-review.json',import.meta.url)));
  const registry = JSON.parse(readFileSync(new URL('../docs/realism/reference-images.json',import.meta.url)));
  const binding = nativeReferenceBinding(registry.references.find(row=>row.id==='valco-finite-kerb-registration'));
  assert.equal(binding.records[0].sourceId,514454853);
  assert.deepEqual(binding.records[0].components,['drain','ground','pavement']);
  assert.equal(r.controls.length,2);
  for(const c of r.controls){assert.equal(c.independentThirdRay,true);assert.ok(c.maxHorizontalResidualMetres<.2);assert.equal(c.absoluteAccuracyMetres,null);assert.equal(c.runtimeActivationAllowed,false);}
  assert.ok(r.finite.overlapLengthMetres>5 && r.finite.overlapLengthMetres<6);
  assert.ok(r.finite.maxCrossViewSpreadMetres<.35);
  assert.equal(r.rejectedMatch.accepted,false);assert.ok(r.rejectedMatch.relativeHeightAbovePoleMetres.every(v=>v < -1));
  assert.equal(r.cameraGroundDatumVerified,false);assert.equal(r.sourcePixelsShipped,false);assert.equal(r.runtimeActivationAllowed,false);
});
