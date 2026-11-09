import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {auditStreetSightline} from '../scripts/city/street-sightline.mjs';
const origin=[-.2,5.55],sx=111320*Math.cos(origin[1]*Math.PI/180),at=(x,y)=>[origin[0]+x/sx,origin[1]+y/111320];
const ring=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]].map(p=>at(...p));
const f=(id,rings,base=0,top=8)=>({id,rings,base,top,heightBasis:'explicit synthetic metres'});
const target=f(20,[ring(39,-3,43,3)]),camera={position:origin,height:2};
const ray=(extra={},features=[target])=>auditStreetSightline({camera,target:20,position:at(41,0),height:4,features,...extra});

test('native polygon interiors determine occlusion in distance order, including a camera inside an obstacle',()=>{
 const foreground=f(10,[ring(10,-2,12,2)]),input={camera,target:20,position:at(41,0),height:4,features:[target,foreground]},before=structuredClone(input),r=auditStreetSightline(input);
 assert.deepEqual(input,before);assert.equal(r.blockers.length,1);assert.equal(r.blockers[0].id,10);assert.ok(Math.abs(r.blockers[0].entryMetres-10)<1e-8);assert.ok(Math.abs(r.blockers[0].exitMetres-12)<1e-8);
 const inside=ray({},[target,f(8,[ring(-1,-1,1,1)])]);assert.equal(inside.blockers[0].entryMetres,0);
 const after=ray({},[target,f(30,[ring(42,-1,44,1)])]);assert.equal(after.blockers.length,0,'a later overlapping feature is not foreground');
});

test('courtyard holes and concave recesses stay open instead of blocking an entire bounding box',()=>{
 const courtyard=f(10,[ring(10,-5,30,5),ring(12,-4,28,4)]),r=ray({},[target,courtyard]);assert.equal(r.foreground.length,2);assert.ok(Math.abs(r.foreground[0].exitMetres-12)<1e-8);assert.ok(Math.abs(r.foreground[1].entryMetres-28)<1e-8);
 const c=f(11,[[[10,4],[30,4],[30,-4],[26,-4],[26,2],[14,2],[14,-4],[10,-4],[10,4]].map(p=>at(...p))]);
 const split=ray({},[target,c]);assert.equal(split.foreground.length,2);assert.ok(Math.abs(split.foreground[0].exitMetres-14)<1e-8);assert.ok(Math.abs(split.foreground[1].entryMetres-26)<1e-8);
 const beyond=f(12,[ring(12,1,28,4)]);assert.equal(ray({},[target,beyond]).foreground.length,0,'nearby footprint off the ray is not a blocker');
});

test('height assumptions and overhead clearances are explicit and no unblocked ray certifies appearance',()=>{
 const shed=f(10,[ring(10,-2,12,2)],0,3),high=ray({height:20},[target,shed]);assert.equal(high.foreground.length,1);assert.equal(high.blockers.length,0);assert.equal(high.foreground[0].heightBasis,'explicit synthetic metres');
 const overhead=f(11,[ring(10,-2,12,2)],5,8),low=ray({},[target,overhead]);assert.equal(low.blockers.length,0);
 const above=ray({height:25},[target,overhead]);assert.equal(above.blockers.length,1);
 for(const r of [high,low,above]){assert.equal(r.appearanceBound,false);assert.equal(r.currentConditionAccepted,false);assert.equal(r.wholeFeatureAccepted,false);assert.ok(r.unmodelled.some(x=>x.includes('Trees')));}
});

test('wrong identities, malformed geometry, holes, unbounded inputs and missing heights fail explicitly',()=>{
 for(const change of [{camera:{position:[181,5],height:2}},{camera:{position:origin,height:NaN}},{target:99},{position:at(0,10)},{height:Infinity},{features:[target,target]},{features:[]},{features:[{...target,top:NaN}]},{features:[{...target,heightBasis:''}]}])assert.throws(()=>ray(change));
 const holed=f(20,[ring(39,-3,43,3),ring(40,-1,42,1)]);assert.throws(()=>ray({},[holed]),/holes/);
 const open=structuredClone(target);open.rings[0].pop();assert.throws(()=>ray({},[open]),/closed/);
 assert.throws(()=>ray({position:at(600,0),features:[f(20,[ring(590,-3,610,3)])]}),/baseline/);
});

test('actual Finance report is pinned, preserves unresolved rear identity and separates the nearer native plate',()=>{
 const read=f=>JSON.parse(readFileSync(new URL('../'+f,import.meta.url))),report=read('docs/realism/finance-street-sightlines.json'),native=read('tests/fixtures/independence-neighbourhood-context.json');
 for(const [p,sha] of Object.entries(report.sourceSha256))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+p,import.meta.url))).digest('hex'),sha);
 assert.equal(report.reports.length,80);assert.equal(report.wholeBlockAccepted,false);
 const rear=report.reports.filter(r=>r.targetId===1275502160),front=report.reports.filter(r=>r.targetId===1017661994);
 assert.ok(rear.every(r=>r.blockers.length));assert.ok(front.every(r=>r.blockers.length===0));
 assert.deepEqual([...new Set(rear.flatMap(r=>r.foreground.map(x=>x.id)))].sort((a,b)=>a-b),[1017661994,1275502162]);
 for(const c of report.cameras){assert.equal(c.capturedMonth,'2016-01');assert.equal(c.capturedOn,null);assert.equal(c.publishedOn,null);assert.equal(c.uploadedOn,null);assert.ok(c.heightBasis.includes('assumed'));}
 for(const r of report.reports){const f=native.buildings.find(f=>f.id===r.targetId);assert.equal(r.targetGeometrySha256,createHash('sha256').update(JSON.stringify(f.geometry.coordinates)).digest('hex'));assert.equal(r.appearanceBound,false);}
});


// Independent synthetic camera/point constructions verify the numeric tool;
// successful fits explicitly remain separate from observed identity.
import {auditPhotoRayConsistency,pixelBearing} from '../scripts/city/photo-ray-consistency.mjs';
const fit={minFov:10,maxFov:100,stepFov:.1,maxSharedHeadingBias:10,maxResidualDegrees:.5};
function projectedView(id,position,heading,point,{fov=64,bias=3,pitch=0}={}){
 const radians=x=>x*Math.PI/180,delta=((Math.atan2((point[0]-position[0])*111320*Math.cos(radians(position[1])),(point[1]-position[1])*111320)*180/Math.PI-heading-bias+540)%360)-180;
 const focal=1280/(2*Math.tan(radians(fov/2)));
 return {id,position,viewport:[1280,720],requestedHeading:heading,requestedPitch:pitch,requestedFov:50,
  observedPixel:[640+focal*Math.cos(radians(pitch))*Math.tan(radians(delta)),360],pixelSelectionUncertainty:2};
}

test('two-view diagnostic recovers an independent synthetic common FOV/yaw without granting appearance acceptance',()=>{
 const point=at(4,-35),views=[projectedView('a',origin,174,point),projectedView('b',at(9,0),189,point)];
 const input={views,candidates:[{nativeId:1,id:'one',position:point}],fit},before=structuredClone(input),r=auditPhotoRayConsistency(input),best=r.results[0];
 assert.deepEqual(input,before);assert.ok(Math.abs(best.bestSharedFit.fovDegrees-64)<.11);
 assert.ok(Math.abs(best.bestSharedFit.sharedHeadingBiasDegrees-3)<.03);assert.ok(best.bestSharedFit.maxNormalizedPixelResidual<.02);
 assert.equal(best.consistentUnderSharedAssumptions,true);assert.equal(best.constructionAuthorized,false);assert.equal(r.appearanceBound,false);
 assert.equal(r.currentConditionAccepted,false);assert.equal(r.wholeFeatureAccepted,false);
});

test('pixel bearings handle pitch, compass wrap and finite marked pixels',()=>{
 const v={id:'a',position:origin,viewport:[1280,720],requestedHeading:359,requestedPitch:20,requestedFov:50,observedPixel:[640,360],pixelSelectionUncertainty:2};
 assert.equal(pixelBearing(v,50),-1);
 assert.ok(pixelBearing({...v,observedPixel:[700,360]},50)>-1);
 const elevated=pixelBearing({...v,observedPixel:[700,100]},50);assert.ok(elevated>pixelBearing({...v,observedPixel:[700,600]},50));
 for(const change of [{observedPixel:[1280,0]},{viewport:[0,720]},{requestedPitch:90},{position:[181,0]},{pixelSelectionUncertainty:0}])assert.throws(()=>pixelBearing({...v,...change},50));
});

test('unbounded grids, duplicate identities, invalid metadata and distant samples fail before fitting',()=>{
 const point=at(4,-35),views=[projectedView('a',origin,174,point),projectedView('b',at(9,0),189,point)],c={nativeId:1,id:'one',position:point};
 const check=extra=>auditPhotoRayConsistency({views,candidates:[c],fit,...extra});
 for(const extra of [{views:[views[0],views[0]]},{candidates:[c,c]},{candidates:[]},{candidates:[{...c,position:at(600,0)}]},
 {fit:{...fit,stepFov:.001}},{fit:{...fit,maxFov:101}},{fit:{...fit,maxSharedHeadingBias:90}}])assert.throws(()=>check(extra));
});

test('saved gable observations distinguish conditional near/far fits while independent pose errors keep both unresolved',()=>{
 const report=JSON.parse(readFileSync(new URL('../docs/realism/finance-street-sightlines.json',import.meta.url))),r=report.photoCorrespondence;
 assert.equal(r.nativeSamples,18);assert.equal(r.fitSamples,901);
 const rear=r.summary.find(c=>c.nativeId===1275502160),near=r.summary.find(c=>c.nativeId===1017661994);
 assert.equal(rear.consistentSamples,0);assert.ok(rear.bestSharedFit.maxNormalizedPixelResidual>1);
 assert.ok(near.consistentSamples>0);assert.ok(near.bestSharedFit.maxNormalizedPixelResidual<.01);
 assert.ok(rear.independentRequestedBiasSamples>0);assert.ok(near.independentRequestedBiasSamples>0);
 for(const v of r.views){assert.equal(v.observedFov,null);assert.equal(v.observedHeading,null);assert.equal(v.observedPitch,null);assert.equal(v.capturedMonth,'2016-01');}
 assert.equal(r.constructionAuthorized,false);assert.equal(r.appearanceBound,false);
 for(const result of r.results)assert.equal(result.constructionAuthorized,false);
});
