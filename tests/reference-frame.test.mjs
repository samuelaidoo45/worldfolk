import test from 'node:test';
import assert from 'node:assert/strict';
import {calibrateReferenceFrame,auditReferenceFrame,referenceFrameSvg,legacyAreaIdentity} from '../scripts/city/reference-frame.mjs';
const frame=()=>({id:'ordinary-overhead',url:'https://example.org/public-map',projection:'north-up-local-linear',viewport:[800,600],alignmentUncertaintyPixels:8,
 controls:[{pixel:[100,100],position:[-.2,5.55]},{pixel:[700,500],position:[-.194,5.546]}]});
const reference=()=>({id:'ordinary-overhead',source_url:'https://example.org/public-map',license:'Research only; no runtime pixels',captured_on:null,published_on:'2026-10-28',uploaded_on:'2026-10-28'});
const ring=(fit,x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]].map(fit.unproject);
const fixture=()=>{const f=frame(),fit=calibrateReferenceFrame(f);return{frame:f,reference:reference(),reviewedOn:'2026-10-28',targets:[{id:22,nativeIdentity:{osmType:'way',osmId:11},rings:[ring(fit,200,200,400,400),ring(fit,250,250,350,350)]}]};};

test('explicit north-up fit retains geographic precision and does not certify a two-control fit',()=>{
 const f=frame(),fit=calibrateReferenceFrame(f),p=[-.1975,5.54875],pixel=fit.project(p),roundtrip=fit.unproject(pixel);
 assert.ok(Math.abs(pixel[0]-350)<1e-7);assert.ok(Math.abs(pixel[1]-225)<1e-7);
 assert.ok(roundtrip.every((v,k)=>Math.abs(v-p[k])<1e-12));assert.equal(fit.maxResidualPixels,0);assert.equal(fit.independentCheckAvailable,false);assert.equal(fit.uncertaintyPixelsEstimated,8);
 const third=fit.unproject([400,300]);f.controls.push({pixel:[403,299],position:third});const redundant=calibrateReferenceFrame(f);assert.equal(redundant.independentCheckAvailable,true);assert.ok(redundant.maxResidualPixels>0);
});

test('exact native holes and identities survive diagnostic clipping; in-frame overlap never accepts a building',()=>{
 const input=fixture(),before=structuredClone(input),r=auditReferenceFrame(input),t=r.targets[0];assert.deepEqual(input,before);
 assert.equal(t.publishedSourceId,22);assert.deepEqual(t.nativeIdentity,{osmType:'way',osmId:11});assert.equal(t.nativeHoles,1);assert.equal(t.pixelRings.length,2);
 assert.ok(Math.abs(t.projectedAreaPixels-30000)<1e-6);assert.ok(Math.abs(t.inFrameFraction-1)<1e-9);assert.equal(t.status,'requires-visual-correspondence');assert.equal(t.wholeFeatureAccepted,false);assert.equal(t.currentAppearanceAccepted,false);
 assert.equal(r.reference.recentConfirmedCapture,null,'recent publication/upload is not photo capture');assert.equal(t.nativeGeometrySha256.length,64);
});

test('partial and absent native contours remain explicit and never snap into a neighbouring visible roof',()=>{
 const input=fixture(),fit=calibrateReferenceFrame(input.frame);input.targets=[{id:2,rings:[ring(fit,-100,100,100,300)]},{id:4,rings:[ring(fit,900,100,1000,200)]}];
 const [a,b]=auditReferenceFrame(input).targets;assert.equal(a.status,'partly-outside-frame');assert.ok(Math.abs(a.inFrameFraction-.5)<1e-8);assert.equal(a.outsideControlSpan,true);
 assert.equal(b.status,'outside-frame');assert.equal(b.inFrameFraction,0);assert.equal(b.pixelRings[0][0][0],900);assert.deepEqual(b.clippedPixelRings,[]);
});

test('capture dates are separate from publication, upload and review, with strict source matching',()=>{
 for(const [capture,recent]of [['2026-10-01',true],['2024-09-01',false]]){const input=fixture();input.reference.captured_on=capture;assert.equal(auditReferenceFrame(input).reference.recentConfirmedCapture,recent);}
 for(const capture of ['2026-02-30','2027-01-01']){const input=fixture();input.reference.captured_on=capture;assert.throws(()=>auditReferenceFrame(input),/capture/);}
 for(const month of ['2026-13','2027-01']){const bad=fixture();bad.reference.captured_month=month;assert.throws(()=>auditReferenceFrame(bad),/capture month/);}
 const input=fixture();input.reference.id='other-property';assert.throws(()=>auditReferenceFrame(input),/agree/);
 input.reference=reference();input.frame.url='javascript:alert(1)';input.reference.source_url=input.frame.url;assert.throws(()=>auditReferenceFrame(input),/public source/);
});

test('degenerate, rotated, contradictory or unbounded calibrations fail before a report is emitted',()=>{
 for(const change of [{projection:'street-view'},{viewport:[0,720]},{alignmentUncertaintyPixels:NaN},{controls:[frame().controls[0]]}])assert.throws(()=>calibrateReferenceFrame({...frame(),...change}));
 const same=frame();same.controls[1].position[0]=same.controls[0].position[0];assert.throws(()=>calibrateReferenceFrame(same),/degenerate/);
 const southUp=frame();southUp.controls[1].position[1]=5.554;assert.throws(()=>calibrateReferenceFrame(southUp),/north-up/);
 const contradictory=frame();contradictory.controls.push({pixel:[400,100],position:[-.197,5.548]});assert.throws(()=>calibrateReferenceFrame(contradictory),/residual/);
});

test('invalid/duplicate native records cannot be mistaken for a valid component binding',()=>{
 const input=fixture();input.targets.push(structuredClone(input.targets[0]));assert.throws(()=>auditReferenceFrame(input),/duplicate/);
 input.targets=[fixture().targets[0]];input.targets[0].rings[0].pop();assert.throws(()=>auditReferenceFrame(input),/closed/);
 const empty=fixture();empty.targets=[];assert.throws(()=>auditReferenceFrame(empty),/native targets/);
});

test('diagnostic SVG is original vector geometry, retains holes and escapes source labels',()=>{
 const report=auditReferenceFrame(fixture());report.reference.id='<script>bad</script>';const svg=referenceFrameSvg(report);
 assert.ok(svg.includes('fill-rule="evenodd"'));assert.ok(svg.includes('&lt;script&gt;'));assert.ok(!svg.includes('<script>'));assert.ok(!svg.includes('<image'));assert.ok(svg.includes('no source pixels'));
});

test('explicit UI/canopy review exclusions distinguish geometric overlap from usable reference pixels',()=>{
 const input=fixture(),r=input.frame;
 r.reviewExclusions=[{reason:'Toolbar masks this target',ring:[[190,190],[410,190],[410,410],[190,410],[190,190]]}];
 const t=auditReferenceFrame(input).targets[0];assert.ok(Math.abs(t.inFrameFraction-1)<1e-9);assert.equal(t.reviewableFraction,0);assert.equal(t.status,'review-excluded');assert.deepEqual(t.intersectingReviewExclusions,['Toolbar masks this target']);assert.equal(t.pixelRings.length,2);
 const bad=fixture();bad.frame.reviewExclusions=[{reason:'Out of bounds',ring:[[0,0],[900,0],[900,10],[0,10],[0,0]]}];assert.throws(()=>auditReferenceFrame(bad),/exclusion/);
});


test('explicit legacy area identity keeps way and relation namespaces distinct',()=>{
 assert.deepEqual(legacyAreaIdentity(22),{osmType:'way',osmId:11});assert.deepEqual(legacyAreaIdentity(23),{osmType:'relation',osmId:11});
 for(const id of [0,1,-2,2.5,NaN,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>legacyAreaIdentity(id),/legacy/);
});
