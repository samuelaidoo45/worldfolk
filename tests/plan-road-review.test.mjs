import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {registerPlanFrame,planPixelPosition,planPositionPixel,reviewPlanRoad} from '../scripts/city/plan-road-review.mjs';
const controls=()=>[{pixel:[100,100],position:[0,0]},{pixel:[900,100],position:[80/111320,0]},{pixel:[100,900],position:[0,-80/111320]},{pixel:[900,900],position:[80/111320,-80/111320]}];
const options=()=>({imageSize:[1000,1000],controls:controls()});
function roadOptions(){const frame=registerPlanFrame(options());return{frame,nativeLine:[[500,100],[500,900]].map(p=>planPixelPosition(frame,p)),edgePixels:[[[470,200],[470,800]],[[530,200],[530,800]]],segmentIndex:0,stations:[.25,.5,.75],pixelSelectionUncertainty:2,retainedWidthMetres:11};}

test('withheld plan checks and coordinate round trips preserve a bounded display transform, without accepting survey accuracy',()=>{
 const frame=registerPlanFrame(options());assert.ok(frame.maxWithheldResidualMetres<1e-10);
 const p=[374,612];const back=planPositionPixel(frame,planPixelPosition(frame,p));assert.ok(Math.hypot(...p.map((v,i)=>v-back[i]))<1e-8);
 assert.equal(frame.independentSurvey,false);assert.equal(frame.absoluteAccuracyMetres,null);assert.equal(frame.runtimeActivationAllowed,false);
});
test('registration rejects mismatched withheld coordinates, weak controls, oblique plans and invalid bounds',()=>{
 let o=options();o.controls[3].position[0]+=.001;assert.throws(()=>registerPlanFrame(o),/withheld/);
 o=options();o.controls[2].pixel=[500,100];assert.throws(()=>registerPlanFrame(o),/collinear/);
 o=options();o.controls[2].position[0]=50/111320;assert.throws(()=>registerPlanFrame(o),/oblique/);
 assert.throws(()=>registerPlanFrame({...options(),controls:controls().slice(0,3)}),/withheld/);
 o=options();o.controls[3].pixel=[1001,900];assert.throws(()=>registerPlanFrame(o),/coordinate/);
 assert.throws(()=>registerPlanFrame({...options(),maximumResidualMetres:Infinity}),/allowance/);
});
test('road review samples both edges normal to a retained complete native line and carries pixel uncertainty separately',()=>{
 const o=roadOptions(),before=JSON.stringify(o),r=reviewPlanRoad(o);assert.equal(JSON.stringify(o),before);
 assert.deepEqual(r.completeNativeLine,o.nativeLine);for(const s of r.samples){assert.ok(Math.abs(s.selectedEdgeSpanMetres-6)<1e-8);assert.ok(s.pixelSelectionOnlyIntervalMetres[0]>5.59&&s.pixelSelectionOnlyIntervalMetres[0]<5.6);assert.ok(s.widthSelectionAllowanceMetres>.4);assert.equal(s.defaultWiderThanSelectionAllowance,true);}
 for(const field of['sourceCentrelineMoved','sourceRoadNarrowed','pavingPolygonCreated','currentConditionAccepted','runtimeActivationAllowed'])assert.equal(r[field],false);
 assert.equal(r.uncertaintyIncludesGeoreferencing,false);assert.equal(r.recommendedRoadWidthMetres,null);assert.equal(r.groundHeightAssigned,null);
});
test('incomplete, same-side, multiply intersected, out-of-frame and extrapolated road edges cannot silently set a width',()=>{
 let o=roadOptions();o.edgePixels[1]=[[460,200],[460,800]];assert.throws(()=>reviewPlanRoad(o),/straddle/);
 o=roadOptions();o.stations=[.01,.5];assert.throws(()=>reviewPlanRoad(o),/exactly once/);
 o=roadOptions();o.edgePixels[0]=[[470,200],[470,800],[460,200]];assert.throws(()=>reviewPlanRoad(o),/exactly once/);
 o=roadOptions();o.edgePixels[0][0]=[-1,200];assert.throws(()=>reviewPlanRoad(o),/bounded/);
 assert.throws(()=>reviewPlanRoad({...roadOptions(),stations:[.6,.4]}),/ordered/);
 assert.throws(()=>reviewPlanRoad({...roadOptions(),pixelSelectionUncertainty:0}),/uncertainties/);
 o=roadOptions();o.stations=[.48,.5];o.edgePixels=[[[100,460],[900,500]],[[100,500],[900,540]]];assert.throws(()=>reviewPlanRoad(o),/oblique/);
});
test('Liberia plan review preserves full native geometry and separate unknown/older source dates; southern measurements do not accept the northern approach',()=>{
 const source=JSON.parse(fs.readFileSync('docs/realism/liberia-road-plan-source.json')),report=JSON.parse(fs.readFileSync('docs/realism/liberia-approach-review.json')),r=report.roadPlanReview;
 for(const[p,h]of Object.entries(report.inputSha256))assert.equal(createHash('sha256').update(fs.readFileSync(p)).digest('hex'),h,p);
 assert.equal(source.captureDate,null);assert.equal(source.publicationDate,null);assert.equal(source.uploadDate,null);assert.equal(source.streetContext.captureMonth,'2024-09');assert.deepEqual(source.streetContext.availableCaptureMonthsObserved,['2024-09','2016-01']);
 assert.deepEqual(registerPlanFrame({imageSize:source.viewport,controls:source.coordinateControls}),r.registration);
 const native=JSON.parse(fs.readFileSync(source.nativeSource)).ways.find(w=>w.osmId===source.sourceId);assert.deepEqual(r.comparison.completeNativeLine,native.coordinates);assert.equal(native.coordinates.length,13);assert.equal(native.tags.width,undefined);
 assert.ok(r.registration.maxWithheldResidualMetres<.09);for(const s of r.comparison.samples){assert.ok(s.selectedEdgeSpanMetres>5.7&&s.selectedEdgeSpanMetres<6.1);assert.equal(s.retainedWidthMetres,11);}
 for(const key of['fullWallApproachResolved','northernRoundedMedianRegistered','independentAcquisitionEstablished','currentConditionAccepted','runtimeActivationAllowed'])assert.equal(r[key],false);
});
