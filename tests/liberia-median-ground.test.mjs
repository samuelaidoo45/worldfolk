import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {reviewMedianGround,reviewMedianFrame} from '../scripts/realism/build-liberia-median-ground.mjs';
const source=JSON.parse(fs.readFileSync('docs/realism/liberia-median-ground-source.json'));
const report=JSON.parse(fs.readFileSync('docs/realism/liberia-median-ground-review.json'));
const copy=()=>structuredClone(source);
test('native frames retain four origins; zoom/detail repeats are never extra camera evidence',()=>{
  const result=reviewMedianGround(source);assert.equal(result.uniqueCameraOrigins,4);assert.equal(result.repeatInspectionFrames,3);assert.ok(report.frames.every(f=>f.frameMatches));assert.deepEqual(source.captureHistory.observedMonths,['2024-09','2016-02']);
  const frame=source.cameras[3],bytes=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);bytes.writeUInt32BE(13,8);bytes.write('IHDR',12);bytes.writeUInt32BE(frame.viewport[0],16);bytes.writeUInt32BE(frame.viewport[1],20);
  const metadata={before:{url:frame.url,width:frame.viewport[0],height:frame.viewport[1]},after:{url:frame.url,width:frame.viewport[0],height:frame.viewport[1]}};assert.equal(reviewMedianFrame(frame,bytes,metadata).frameMatches,true);
  for(const [when,field]of [['before','height'],['after','width'],['before','width'],['after','height']]){const changed=structuredClone(metadata);changed[when][field]++;assert.throws(()=>reviewMedianFrame(frame,bytes,changed),new RegExp('pose/frame changed'));}
  const changed=structuredClone(metadata);changed.before.url+='&changed=1';assert.throws(()=>reviewMedianFrame(frame,bytes,changed),new RegExp('pose/frame changed'));
  const wrong=copy();wrong.cameras[3].pano=wrong.cameras[2].pano;assert.throws(()=>reviewMedianGround(wrong),/distinct camera/);
});
test('guided rays cannot become independently verified ground even with a tiny horizontal residual',()=>{
  const h=reviewMedianGround(source).hypotheses.find(h=>h.guidedSelection);assert.ok(h.fit.maxHorizontalResidualMetres<.01);assert.equal(h.geometricallyIndependentOrigins,true);assert.equal(h.independentBlindCorrespondenceVerified,false);assert.equal(h.identityConfirmed,false);assert.equal(h.acceptedGroundControl,false);assert.equal(h.polygonVertexCreated,false);assert.ok(h.fit.relativeHeightSpreadMetres>.25);assert.equal(h.fit.status,'relative-height-datum-review-required');
});
test('initial mistaken cap corners and the paving-interior match stay rejected rather than replaced',()=>{
 const rows=reviewMedianGround(source).hypotheses;assert.equal(rows.find(r=>r.id==='initial-upper-cap').rejection,'horizontal-correspondence-rejected');assert.equal(rows.find(r=>r.id==='initial-east-curve').rejection,'horizontal-correspondence-rejected');const interior=rows.find(r=>r.id==='rejected-paving-interior');assert.equal(interior.semanticIdentityRejected,true);assert.deepEqual(interior.pixels[1],[845,737]);assert.equal(interior.acceptedGroundControl,false);assert.ok(rows.every(r=>!r.acceptedGroundControl));
});
test('lowered crossing evidence rejects a uniform raised slab or invented ramp datum',()=>{
 const original=reviewMedianGround(source);assert.equal(original.closedMedianPolygon,null);assert.equal(original.uniformRaisedSlabCreated,false);assert.equal(original.sharedWalkDriveSurfaceImplemented,false);
 for(const [key,value]of [['uniformRaisedSlabSupported',true],['groundDatum',0],['physicalRampHeightsMetres',[.12]],['closedKerbContour',[[0,0],[1,0],[1,1]]]]){const wrong=copy();wrong.observedTopology[key]=value;assert.throws(()=>reviewMedianGround(wrong),/uniform slab, contour or datum/);}
});
test('invalid frame selection, forgotten guidance or relaxed tolerances cannot produce a review',()=>{
 let wrong=copy();wrong.proposals[0].pixels[0]=[1729,600];assert.throws(()=>reviewMedianGround(wrong),/native frame/);
 wrong=copy();delete wrong.proposals.find(p=>p.guidedCameraIds).guidedCameraIds;assert.throws(()=>reviewMedianGround(wrong),/guided selection/);
 wrong=copy();wrong.maximumHeightSpreadMetres=.5;assert.throws(()=>reviewMedianGround(wrong),/unchanged/);
 wrong=copy();wrong.proposals[0].identityConfirmed=true;assert.throws(()=>reviewMedianGround(wrong),/unresolved identities/);
});
test('historical capture records, current source pins and gameplay hold remain explicit',()=>{
 const result=reviewMedianGround(source);assert.equal(result.currentAppearanceAccepted,false);assert.equal(result.runtimeActivationAllowed,false);assert.equal(result.nativeOwnershipAssigned,false);assert.equal(result.trafficStopLineClassified,false);
 for(const [path,hash]of Object.entries(report.inputSha256))if(!path.startsWith('.cache/'))assert.equal(createHash('sha256').update(fs.readFileSync(path)).digest('hex'),hash,path);
 for(const key of ['runtimeActivationAllowed','medianPolygonCreated','currentAppearanceAccepted','nativeOwnershipAssigned']){const wrong=copy();wrong[key]=true;assert.throws(()=>reviewMedianGround(wrong),/unreviewed activation/);}
 const wrong=copy();wrong.cameras[0].captureDate='2026-11-03';assert.throws(()=>reviewMedianGround(wrong),/provenance/);
});
