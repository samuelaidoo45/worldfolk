import test from 'node:test';import assert from 'node:assert/strict';
import {captureDimensions,auditCaptureFrame,auditGroundControl,auditGroundEdge} from '../scripts/city/panorama-ground.mjs';
const origin=[-.1986,5.5508],scale=111320*Math.cos((origin[1]-8/111320)*Math.PI/180),geo=([e,n])=>[origin[0]+e/scale,origin[1]+n/111320];
const cameras=[[12,-8,300],[10,9,230],[-12,-1,85]].map(([e,n,headingDegrees],i)=>({id:String(i),pano:'distinct-'+i,position:geo([e,n]),headingDegrees,viewport:[1728,i===2?902:958],verticalFovDegreesEstimated:90,pitchDegrees:0}));
function project(c,p,h=-2.4){const a=c.headingDegrees*Math.PI/180,dx=(p[0]-c.position[0])*scale,dn=(p[1]-c.position[1])*111320,forward=dx*Math.sin(a)+dn*Math.cos(a),right=dx*Math.cos(a)-dn*Math.sin(a),f=c.viewport[1]/2;return[c.viewport[0]/2+f*right/forward,c.viewport[1]/2-f*h/forward];}
const point=geo([0,0]),pixels=cameras.map(c=>project(c,point));
const png=(w,h)=>{const b=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(13,8);b.write('IHDR',12);b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return b;};
const jpeg=(w,h)=>{const b=Buffer.alloc(32);b[0]=255;b[1]=216;b[2]=255;b[3]=192;b.writeUInt16BE(17,4);b[6]=8;b.writeUInt16BE(h,7);b.writeUInt16BE(w,9);return b;};
test('bounded image headers identify native dimensions and resized or truncated captures never bind a different pixel frame',()=>{
 assert.deepEqual(captureDimensions(jpeg(1728,902)),{format:'jpeg',width:1728,height:902});assert.deepEqual(captureDimensions(png(640,480)),{format:'png',width:640,height:480});
 const camera={viewport:[1728,958],pixelFrame:{imageWidth:1728,imageHeight:958,beforeViewport:[1728,958],afterViewport:[1728,958]}};
 assert.equal(auditCaptureFrame(camera,jpeg(1728,958)).frameMatches,true);assert.equal(auditCaptureFrame(camera,jpeg(1728,958)).opticsCalibrated,false);
 for(const h of[323,902])assert.throws(()=>auditCaptureFrame(camera,jpeg(1728,h)),/mismatch/);
 assert.throws(()=>auditCaptureFrame({...camera,pixelFrame:{...camera.pixelFrame,afterViewport:[1728,323]}},jpeg(1728,958)),/mismatch/);
 assert.throws(()=>captureDimensions(jpeg(1728,958).subarray(0,12)),/image/);assert.throws(()=>captureDimensions(png(20000,100)),/frame/);assert.throws(()=>captureDimensions(Buffer.alloc(8*1024*1024+1)),/unbounded/);
});
test('independent mixed-size ground frames recover a known conditional point and height without assigning world terrain or current acceptance',()=>{
 const r=auditGroundControl(cameras,pixels);assert.ok(Math.hypot((r.position[0]-point[0])*scale,(r.position[1]-point[1])*111320)<1e-7);assert.ok(r.maxHorizontalResidualMetres<1e-7);assert.equal(r.independentThirdRay,true);
 for(const c of r.perCamera)assert.ok(Math.abs(c.relativeHeightMetres+2.4)<1e-7);assert.equal(r.status,'relative-consistency-only');assert.equal(r.groundHeightAssigned,null);assert.equal(r.absoluteAccuracyMetres,null);assert.equal(r.runtimeActivationAllowed,false);assert.equal(r.currentConditionAccepted,false);
});
test('duplicate cameras, pitched/unbounded samples and points above the horizon cannot masquerade as ground controls',()=>{
 assert.throws(()=>auditGroundControl([cameras[0],cameras[0]],[pixels[0],pixels[0]]),/duplicate|weak/);
 assert.throws(()=>auditGroundControl(cameras,pixels.map((p,i)=>i===0?[p[0],10000]:p)),/bounded/);
 assert.throws(()=>auditGroundControl(cameras,pixels.map(p=>[p[0],10])),/horizon/);
 assert.throws(()=>auditGroundControl(cameras.map((c,i)=>i===0?{...c,pitchDegrees:20}:c),pixels),/upright|pitch/);
 assert.throws(()=>auditGroundControl(Array(17).fill(cameras[0]),Array(17).fill(pixels[0])),/2–16/);
});
test('vertical inconsistency stays explicit and never changes the horizontal fit or invents a ground height',()=>{
 const r=auditGroundControl(cameras,pixels.map((p,i)=>[p[0],p[1]+(i===1?80:0)]));assert.equal(r.status,'relative-height-datum-review-required');assert.ok(r.relativeHeightSpreadMetres>.25);assert.equal(r.groundHeightAssigned,null);assert.equal(r.runtimeActivationAllowed,false);assert.deepEqual(r.position,auditGroundControl(cameras,pixels).position);
});
test('edge views are retained individually; disagreement never becomes an averaged paving or soil polygon',()=>{
 const control=auditGroundControl(cameras,pixels),span=[geo([-4,-2]),geo([-4,4])],edgePixels=cameras.map(c=>[project(c,geo([-2,-2]),-2.33),project(c,geo([-2,4]),-2.33)]),args={cameras,pixels:edgePixels,control,span,estimatedHeightAboveControlMetres:.07};
 const r=auditGroundEdge(args);for(const row of r.perCamera)for(const v of row.offsetsMetres)assert.ok(Math.abs(v-2)<1e-7);assert.equal(r.averagedPolygonCreated,false);assert.equal(r.runtimeActivationAllowed,false);
 const changed=edgePixels.map((l,i)=>l.map(p=>[p[0],p[1]+(i===1?20:0)])),bad=auditGroundEdge({...args,pixels:changed});assert.equal(bad.perCamera.length,3);assert.ok(bad.maxCrossViewSpreadMetres>.35);assert.equal(bad.status,'unregistered-cross-view-disagreement');assert.equal(bad.averagedPolygonCreated,false);
 assert.throws(()=>auditGroundEdge({...args,pixels:edgePixels.map(l=>[l[0],l[0]])}),/degenerate|weak/);
});
