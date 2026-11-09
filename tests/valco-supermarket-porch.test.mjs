import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {preparePorchCandidate,clipRoofForPorch} from '../scripts/realism/porch-candidate.mjs';
const read=f=>JSON.parse(readFileSync(new URL('../'+f,import.meta.url))),s=read('docs/realism/valco-supermarket-porch-source.json'),review=read('docs/realism/valco-supermarket-porch-preparation.json'),p=read(review.cache),edge=p.edge.map(x=>x.position),main=read(s.mainCache);
const origin=edge[0],sx=111320*Math.cos(origin[1]*Math.PI/180),local=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*111320],ringArea=r=>Math.abs(r.slice(1).reduce((a,p,i)=>a+r[i][0]*p[1]-p[0]*r[i][1],0)/2),area=polys=>polys.reduce((a,poly)=>a+ringArea(poly[0])-poly.slice(1).reduce((n,r)=>n+ringArea(r),0),0),toLocal=polys=>polys.map(poly=>poly.map(r=>r.map(local)));
test('two alternative room cuts conserve the native envelope and do not overwrite runtime or authorize access',()=>{
 const before=structuredClone(main),body=[main.bodyRings.map(r=>r.map(local))];
 for(const candidate of p.hypotheses) {
  const rooms=toLocal(candidate.roomBodiesEstimated),removed=toLocal(candidate.removedBody);
  assert.ok(Math.abs(area(rooms)+area(removed)-area(body))<1e-5);
  assert.ok(area(pc.intersection(rooms,removed))<1e-6);
  assert.ok(candidate.review.removedBodyArea>35);assert.ok(candidate.review.existingBodyUnderTerraces>35);
  assert.equal(candidate.runtimeActivated,false);assert.equal(candidate.publicAdmissionGranted,false);assert.equal(candidate.review.roofClippingRequired,true);
 }
 assert.deepEqual(main,before);assert.deepEqual(p.nativeRecords,main.nativeRecords);assert.equal(p.gates.edgePlaneResolved,false);
 assert.ok(p.hypotheses[1].review.removedBodyArea-p.hypotheses[0].review.removedBodyArea>20);
});
test('six contiguous flared terraces descend to the existing ground with no invented live floor',()=>{
 for(const c of p.hypotheses) {
  assert.equal(c.terraces.length,6);assert.ok(Math.abs(c.terraces[0].height-.9)<1e-8);
  const bands=c.terraces.map(t=>[t.ring.map(local)]);
  for(let i=0;i<bands.length;i++) {
   assert.equal(c.terraces[i].floorId,null);assert.equal(c.terraces[i].authoritativeFloorRegistered,false);
   const next=i===bands.length-1?0:c.terraces[i+1].height;
   assert.ok(Math.abs(c.terraces[i].height-next-.15)<1e-8);
   if(i) {assert.ok(Math.abs(c.terraces[i-1].ring[2][0]-c.terraces[i].ring[1][0])<1e-12);assert.ok(Math.abs(c.terraces[i-1].ring[3][1]-c.terraces[i].ring[0][1])<1e-12);}
   for(let j=i+1;j<bands.length;j++) assert.ok(area(pc.intersection(bands[i],bands[j]))<1e-5);
  }
  assert.ok(Math.abs(bands.reduce((n,r)=>n+area([r]),0)-c.review.terraceArea)<1e-5);
  assert.ok(c.canopySurfaceTriangles.flat().every(v=>v[1]>c.terraces[0].height+1.8));
 }
});
test('source bytes and review reproduce; support predictions remain unobserved and cannot silently become accepted controls',()=>{
 for(const [file,sha] of Object.entries(review.inputs)) assert.equal(createHash('sha256').update(readFileSync(new URL('../'+file,import.meta.url))).digest('hex'),sha,file);
 assert.equal(createHash('sha256').update(readFileSync(new URL('../'+review.cache,import.meta.url))).digest('hex'),review.sha256);
 assert.equal(p.supportCandidates.length,3);assert.equal(s.entrance.fourthSupportResolved,false);assert.equal(p.gates.supportCorrespondenceAccepted,false);
 for(const c of p.supportCandidates) {assert.equal(c.correspondenceAccepted,false);assert.equal(c.independentThirdRay,false);assert.ok(c.heldOutPredictions.every(v=>v.observedPixelX===null));}
 assert.equal(p.pixelSelectionSensitivity.length,27);assert.ok(p.pixelSelectionSensitivity.some(r=>!r.rejected));
});
test('candidate preparation rejects reversed edges, open bodies and unsafe stair dimensions',()=>{
 assert.throws(()=>preparePorchCandidate([...edge].reverse(),main.bodyRings,s.entrance.dimensionsEstimated),/northeast/);
 assert.throws(()=>preparePorchCandidate(edge,[main.bodyRings[0].slice(1)],s.entrance.dimensionsEstimated),/closed/);
 for(const change of [{rises:0},{rise:.5},{stairRun:Infinity},{canopyFrontHeight:.8}]) assert.throws(()=>preparePorchCandidate(edge,main.bodyRings,{...s.entrance.dimensionsEstimated,...change}),/dimensions/);
});

test('a sloped roof cut preserves affine heights and interior holes, without pretending new caps are ready',()=>{
 const at=(x,y)=>[origin[0]+x/sx,origin[1]+y/111320],roof=[[...at(0,0).slice(0,1),2,at(0,0)[1]],[...at(10,0).slice(0,1),4,at(10,0)[1]],[...at(0,10).slice(0,1),3,at(0,10)[1]]];
 const cut=[[[at(2,2),at(4,2),at(4,4),at(2,4),at(2,2)]]],before=structuredClone({roof,cut}),r=clipRoofForPorch([roof],cut);
 assert.ok(Math.abs(r.originalProjectedArea-50)<1e-5);assert.ok(Math.abs(r.remainingProjectedArea-46)<1e-5);assert.ok(Math.abs(r.removedProjectedArea-4)<1e-5);
 assert.equal(r.patches[0].rings.length,2);assert.equal(r.cutEdgeCapsPrepared,false);assert.equal(r.runtimeActivated,false);
 for(const patch of r.patches) for(const ring of patch.rings) for(const v of ring) {const [x,y]=local([v[0],v[2]]);assert.ok(Math.abs(v[1]-(2+.2*x+.1*y))<1e-6);}
 assert.deepEqual({roof,cut},before);
 assert.throws(()=>clipRoofForPorch([[roof[0],roof[0],roof[1]]],cut),/Degenerate/);
 for(const c of p.hypotheses) assert.ok(Math.abs(c.upperRoofCandidate.removedProjectedArea-c.review.removedBodyArea)<.001);
});
