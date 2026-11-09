import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {prepareNativeHipRoof} from '../scripts/realism/native-hip-roof.mjs';
import {prepareRoofEnvelope} from '../scripts/realism/roof-envelope.mjs';
const json=file=>JSON.parse(fs.readFileSync(file));
const review=json('docs/realism/valco-supermarket-main-preparation.json'),source=json(review.sourceFile),data=json(review.cache);
const origin=data.bodyRings[0][0],sx=111320*Math.cos(origin[1]*Math.PI/180),sy=111320;
const local=p=>[(p[0]-origin[0])*sx,(p[2]-origin[1])*sy];
function height(tri,p){
 const[A,B,C]=tri.map(local),D=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
 if(Math.abs(D)<1e-8)return null;
 const a=((B[1]-C[1])*(p[0]-C[0])+(C[0]-B[0])*(p[1]-C[1]))/D,b=((C[1]-A[1])*(p[0]-C[0])+(A[0]-C[0])*(p[1]-C[1]))/D,c=1-a-b;
 return Math.min(a,b,c)>1e-6?a*tri[0][1]+b*tri[1][1]+c*tri[2][1]:null;
}
const parts=[data.nativeRecords[0].rings,data.mainWing].map((rings,i)=>prepareNativeHipRoof({id:i,rings,wallHeight:source.wallHeightEstimated,roofRise:source.roofRiseEstimated,roofColor:source.roofColour}));
test('supermarket preparation is reproducible from dated pinned inputs without a generated-review dependency cycle',()=>{
 for(const[file,sha]of Object.entries(review.inputs))assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),sha,file);
 assert.equal(createHash('sha256').update(fs.readFileSync(review.cache)).digest('hex'),review.sha256);
 assert.ok(source.parentFiles.every(f=>!f.endsWith('-review.json')));
 assert.deepEqual(prepareRoofEnvelope(parts,data.bodyRings,source.wallHeightEstimated),data.roof);
 assert.equal(review.imagery[0].capturedOn,'2025-04-11');assert.equal(review.imagery[0].sourceAccuracyMetres,8.47);assert.equal(review.imagery[0].currentConditionAccepted,false);
 assert.ok(source.overhead.url.startsWith('https://'));assert.equal(source.overhead.publicationDate,null);assert.equal(source.overhead.uploadDate,null);
});
test('native fragments remain distinct; historical roof supplement avoids other native properties',()=>{
 assert.deepEqual(data.nativeRecords.map(b=>b.id),[1762890730,1762890722]);
 assert.deepEqual(data.nativeRecords.map(b=>b.nativeWayId),[881445365,881445361]);
 assert.ok(data.nativeRecords.every(b=>b.sourceHeightMetres===4.5));
 for(const b of data.nativeRecords)assert.deepEqual(pc.difference(b.rings,data.bodyRings),[]);
 const supplement=pc.difference(data.bodyRings,...data.nativeRecords.map(b=>b.rings));assert.deepEqual(data.supplement,supplement);
 assert.ok(review.supplementAreaMetres2>150&&review.supplementAreaMetres2<180);
 assert.deepEqual(review.otherNativeConflicts,[]);assert.equal(review.nativeGeometryIdentical,true);
 assert.ok(review.frontOffsetMetres<.15);assert.equal(review.frontControl.absoluteAccuracyMetres,null);assert.equal(review.frontControl.independentThirdRay,false);
 assert.equal(review.southControl.independentThirdRay,true);assert.ok(review.southToTracedEaveMetres<.2);assert.equal(review.southControl.absoluteAccuracyMetres,null);
});
test('connected prepared supermarket roof has no duplicate lower surfaces or missing projected area',()=>{
 let samples=0;
 const ps=data.bodyRings.flat().map(p=>local([p[0],0,p[1]])),xs=ps.map(p=>p[0]),zs=ps.map(p=>p[1]);
 for(let x=Math.min(...xs)+.173;x<Math.max(...xs);x+=.337)for(let z=Math.min(...zs)+.219;z<Math.max(...zs);z+=.419){
  const sourceHeights=parts.flatMap(p=>p.surfaceTriangles.map(t=>height(t,[x,z]))).filter(h=>h!==null),actual=data.roof.surfaceTriangles.map(t=>height(t,[x,z])).filter(h=>h!==null);
  if(!sourceHeights.length){assert.equal(actual.length,0);continue;}
  assert.equal(actual.length,1,'Exactly one visible roof at '+[x,z]);assert.ok(Math.abs(actual[0]-Math.max(...sourceHeights))<.00002);samples++;
 }
 assert.ok(samples>1500);
 const area=data.roof.surfaceTriangles.reduce((n,t)=>{const[A,B,C]=t.map(local);return n+Math.abs((B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]))/2;},0);
 assert.ok(Math.abs(area-review.bodyAreaMetres2)<.0002);assert.ok(data.roof.surfaceTriangles.length<80);assert.ok(data.roof.capTriangles.length<60);
 assert.ok(Math.abs(review.roof.peakHeightEstimated-4.45)<.00001);
});
test('offline preparation never certifies live collision, access, current condition or full property completion',()=>{
 assert.equal(review.status,'prepared-not-gameplay-enabled');assert.equal(data.status,review.status);
 for(const gate of['currentAppearanceAccepted','wholePropertyAccepted']){assert.equal(review[gate],false);assert.equal(data[gate],false);}
 assert.equal(review.runtimeChanged,false);assert.equal(review.accessCollisionSaveReviewPassed,false);assert.equal(data.publicAdmissionGranted,false);
 assert.ok(source.gaps.some(g=>/Current2026/.test(g)));assert.ok(source.gaps.some(g=>/stairs/.test(g)));
});
