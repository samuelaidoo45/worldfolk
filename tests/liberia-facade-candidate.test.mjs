import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {reviewNativeFacadeCandidate} from '../scripts/city/facade-candidate-review.mjs';
import {WEST_NORTH_SITES} from '../public/game/trade-west-north-data.js';
const read=p=>JSON.parse(fs.readFileSync(p));
function fixture(){const source=read('docs/realism/liberia-facade-candidate-source.json'),parents=source.parents.map(p=>read(p.path));return{source,cameras:source.cameraSelection.map(c=>parents[c.parent].cameras.find(p=>p.id===c.id)),site:WEST_NORTH_SITES.find(s=>s.sourceId===source.nativeBuildingContextId)};}
test('low relative residual does not accept an obscured window or move a native facade',()=>{
 const input=fixture(),before=structuredClone(input),report=reviewNativeFacadeCandidate(input),first=report.controls[0];
 assert.deepEqual(input,before);assert.ok(first.relativeFit.maxResidualMetres<.2);assert.ok(first.nativePlaneOffsetMetres>.7);assert.equal(first.observedSharpInEverySelectedView,false);assert.equal(first.accepted,false);assert.equal(report.geometryCreated,false);assert.deepEqual(report.sourceIds,[]);
 assert.deepEqual(report.controls.slice(1).map(c=>c.status),['rejected-inconsistent-rays','rejected-weak-ray-geometry','rejected-weak-ray-geometry']);
});
test('candidate review cannot change native geometry, raise the residual allowance or activate construction',()=>{
 for(const change of [x=>x.source.maximumRelativeResidualMetres=.3,x=>x.source.nativeGeometrySha256='wrong',...['runtimeActivated','facadeConstructed','dimensionsMeasured','currentAppearanceAccepted','wholePropertyAccepted','sourceGeometryShifted'].map(k=>x=>x.source[k]=true)]){const input=structuredClone(fixture());change(input);assert.throws(()=>reviewNativeFacadeCandidate(input));}
});
test('durable source review pins original images and retains the missing third-frame provenance',()=>{
 const report=read('docs/realism/liberia-facade-candidate-review.json');
 for(const [p,h]of Object.entries(report.inputSha256))assert.equal(createHash('sha256').update(fs.readFileSync(p)).digest('hex'),h,p);
 assert.equal(report.allCaptureFrameProvenanceComplete,false);assert.equal(report.frames.find(f=>f.cameraId==='c').beforeAfterViewportProvenanceMissing,true);assert.equal(report.frames.find(f=>f.cameraId==='c').frameMatches,null);
 assert.equal(report.facadeConstructed,false);assert.equal(report.currentAppearanceAccepted,false);assert.equal(report.nativeOwnersAdded,false);
});
