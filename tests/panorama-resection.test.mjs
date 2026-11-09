import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerPanoramaPose,projectPanoramaX} from '../scripts/city/panorama-resection.mjs';
const origin=[-.2,5.55],sx=111320*Math.cos(origin[1]*Math.PI/180),at=(x,y)=>[origin[0]+x/sx,origin[1]+y/111320];
const provider={position:origin,headingDegrees:190,verticalFovDegreesEstimated:75,pitchDegrees:0,viewport:[1728,902]};
const actual={...provider,position:at(1.5,-1),headingDegrees:190.6};
const control=(id,x,y)=>{const position=at(x,y);return {id,position,pixelX:projectPanoramaX(actual,position)};};
const controls=[control('a',6,-20),control('b',-8,-15),control('c',-10,-35)],validationControls=[control('held',4,-28)];
test('independent synthetic resection recovers position and yaw without calibrating optics or accepting current construction',()=>{
 const before=structuredClone({provider,controls,validationControls}),r=registerPanoramaPose(provider,controls,{validationControls});
 assert.ok(Math.hypot((r.camera.position[0]-actual.position[0])*sx,(r.camera.position[1]-actual.position[1])*111320)<1e-5);
 assert.ok(Math.abs(r.camera.headingDegrees-actual.headingDegrees)<1e-5);
 assert.ok(r.convergedSeeds>=3);assert.ok(Math.abs(r.heldOut[0].projectedPixelX-r.heldOut[0].observedPixelX)<1e-5);
 assert.equal(r.absoluteAccuracyMetres,null);assert.equal(r.opticsCalibrated,false);assert.equal(r.currentAppearanceAccepted,false);
 assert.deepEqual({provider,controls,validationControls},before);
});
test('incorrect held-out identity and excessive provider corrections cannot authorize an exact three-point fit',()=>{
 assert.throws(()=>registerPanoramaPose(provider,controls,{validationControls:[{...validationControls[0],pixelX:validationControls[0].pixelX+50}]}),/Held-out/);
 assert.throws(()=>registerPanoramaPose(provider,controls,{validationControls,maximumPositionCorrectionMetres:.1}),/No bounded/);
 assert.throws(()=>registerPanoramaPose(provider,controls,{validationControls,maximumHeadingCorrectionDegrees:.1}),/No bounded/);
});
test('reject degenerate controls, invalid optics, missing witnesses and behind-camera points',()=>{
 assert.throws(()=>registerPanoramaPose(provider,[control('a',0,-10),control('b',0,-20),control('c',0,-30)],{validationControls}),/Degenerate/);
 for(const c of [{...provider,pitchDegrees:1},{...provider,viewport:[0,902]},{...provider,verticalFovDegreesEstimated:NaN}]) assert.throws(()=>registerPanoramaPose(c,controls,{validationControls}),/frame/);
 assert.throws(()=>registerPanoramaPose(provider,controls),/witness/);
 assert.throws(()=>registerPanoramaPose(provider,[controls[0],controls[0],controls[2]],{validationControls}),/duplicate/);
 assert.throws(()=>projectPanoramaX(provider,at(0,20)),/behind/);
 assert.throws(()=>registerPanoramaPose(provider,controls,{validationControls:[{...controls[0],id:'repeated-position'}]}),/repeats/);
});
test('real registration uses the saved902-high frame, a held-out annex and explicit historical-only gates',()=>{
 const read=f=>JSON.parse(readFileSync(new URL('../'+f,import.meta.url))),s=read('docs/realism/valco-supermarket-porch-source.json'),r=read('docs/realism/valco-supermarket-porch-preparation.json');
 const fit=registerPanoramaPose(s.capture,s.registration.controls,s.registration);
 assert.deepEqual(s.capture.viewport,[1728,902]);assert.deepEqual(s.capture.pixelFrame.beforeViewport,s.capture.pixelFrame.afterViewport);
 assert.ok(fit.positionCorrectionMetres>2&&fit.positionCorrectionMetres<3);assert.ok(Math.abs(fit.heldOut[0].projectedPixelX-fit.heldOut[0].observedPixelX)<1);
 assert.equal(r.captureFrame.prior958HighPrivateFitRejected,true);assert.deepEqual(fit.camera.position,r.registration.position);
 assert.equal(s.capture.captureMonth,'2018-11');assert.equal(s.capture.publicationDate,null);assert.equal(s.capture.uploadDate,null);assert.equal(s.currentAppearanceAccepted,false);
});
