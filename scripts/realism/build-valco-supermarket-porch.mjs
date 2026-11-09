import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {withProductionLease} from '../city/block-runner.mjs';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {registerPanoramaPose,projectPanoramaX} from '../city/panorama-resection.mjs';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {preparePorchCandidate,clipRoofForPorch} from './porch-candidate.mjs';
import {preparePorchSolid,evaluateCanopySupports,prepareHippedCanopy} from './porch-solid.mjs';
import {closePorchRoof,indexPorchRoof} from './porch-roof.mjs';
const root=new URL('../../',import.meta.url),inputs={},hash=b=>createHash('sha256').update(b).digest('hex');
async function pinned(file,expected) {const b=await readFile(new URL(file,root)),sha=hash(b);if(expected)assert.equal(sha,expected,file);inputs[file]=sha;return b;}
const sourceFile='docs/realism/valco-supermarket-porch-source.json';
async function prepare() {
 const s=JSON.parse(await pinned(sourceFile));
 for(const f of ['scripts/realism/build-valco-supermarket-porch.mjs','scripts/realism/porch-candidate.mjs','scripts/realism/porch-roof.mjs','scripts/realism/porch-solid.mjs','scripts/realism/roof-envelope.mjs','public/game/three.module.js','scripts/city/panorama-resection.mjs','scripts/city/panorama-sightlines.mjs','scripts/city/panorama-ground.mjs','package-lock.json']) await pinned(f);
 const capture=s.capture,size=captureDimensions(await pinned(capture.file,capture.sha256));
 assert.deepEqual([size.width,size.height],capture.viewport,'Saved pixel frame must match optics');
 assert.deepEqual(capture.pixelFrame.beforeViewport,capture.viewport);assert.deepEqual(capture.pixelFrame.afterViewport,capture.viewport);
 assert.equal(capture.pixelFrame.imageWidth,size.width);assert.equal(capture.pixelFrame.imageHeight,size.height);
 assert.equal(capture.captureMonth,'2018-11');assert.equal(capture.publicationDate,null);assert.equal(capture.uploadDate,null);
 const mainReview=JSON.parse(await pinned(s.mainPreparation)),main=JSON.parse(await pinned(s.mainCache,mainReview.sha256));
 assert.deepEqual(main.nativeRecords.map(r=>r.id),s.sourceIds);
 const mainSource=JSON.parse(await pinned(mainReview.sourceFile));
 const natives=JSON.parse(gunzipSync(await pinned(mainSource.nativeFile))).features;
 assert.deepEqual(s.registration.controls[0].position,main.eastFrontageReview.southControl.position);
 assert.deepEqual(s.registration.controls[1].position,main.eastFrontageReview.northControl.position);
 assert.deepEqual(s.registration.controls[2].position,natives.find(r=>r.id===1762890730).geometry.coordinates[0][2]);
 assert.deepEqual(s.registration.validationControls[0].position,natives.find(r=>r.id===1762890726).geometry.coordinates[0][0]);
 const parents=await Promise.all(s.corroborationSources.map(async f=>JSON.parse(await pinned(f))));
 const east=parents[0].captures.find(c=>c.id==='east-south');
 const views=parents.slice(1).flatMap(p=>p.captures).filter(c=>['north-southwest','mouth-road-centered'].includes(c.id));
 for(const c of [east,...views]) {const d=captureDimensions(await pinned(c.file,c.sha256));assert.deepEqual([d.width,d.height],c.viewport);}
 const registration=registerPanoramaPose(capture,s.registration.controls,s.registration),camera=registration.camera;
 // Selection sensitivity changes only the three selected x coordinates. It does
 // not include survey, lens, native-contour or cross-date change uncertainty.
 const sensitivity=[];
 for(const a of [-s.registration.pixelSelectionUncertainty,0,s.registration.pixelSelectionUncertainty]) for(const b of [-s.registration.pixelSelectionUncertainty,0,s.registration.pixelSelectionUncertainty]) for(const c of [-s.registration.pixelSelectionUncertainty,0,s.registration.pixelSelectionUncertainty]) {
  const offsets=[a,b,c];
  try {const r=registerPanoramaPose(capture,s.registration.controls.map((p,i)=>({...p,pixelX:p.pixelX+offsets[i]})),s.registration);sensitivity.push({offsets,position:r.camera.position,heading:r.camera.headingDegrees});}
  catch {sensitivity.push({offsets,rejected:true});}
 }
 const fit=(x,y)=>fitPanoramaControl([camera,east],[x,y]);
 const edge=s.entrance.edgePixels2018.map((x,i)=>fit(x,s.entrance.edgePixels2024[i]));
 const supports=s.entrance.supportPixels2018.map((x,i)=>{const r=fit(x,s.entrance.supportPixels2024[i]);return {...r,correspondenceAccepted:false,heldOutPredictions:views.map(c=>({cameraId:c.id,pixelX:projectPanoramaX(c,r.position),observedPixelX:null}))};});
 const third=views.find(c=>c.id===s.historicalConstruction.thirdSupportCamera);
 const registeredSupports=s.entrance.supportPixels2018.map((x,i)=>({...fitPanoramaControl([camera,east,third],[x,s.entrance.supportPixels2024[i],s.historicalConstruction.thirdSupportPixels[i]]),id:'valco-main-porch-post-'+i,correspondenceStatus:'selected-historical-three-view-estimate'}));
 const [p0,p1,p2]=registeredSupports.map(s=>s.position),ex=(p2[0]-p1[0])*111320*Math.cos(p1[1]*Math.PI/180),en=(p2[1]-p1[1])*111320,length=Math.hypot(ex,en),spacing=s.historicalConstruction.fourthSupport.spacingMetres;
 const fourth={id:'valco-main-porch-post-3',position:[p2[0]+ex/length*spacing/(111320*Math.cos(p1[1]*Math.PI/180)),p2[1]+en/length*spacing/111320],estimated:true,absoluteAccuracyMetres:null,independentThirdRay:false,correspondenceStatus:'estimated-four-support-rhythm; independent-counterpart-unresolved'};
 const hypotheses=[false,true].map(edgeIsEave=>preparePorchCandidate(edge.map(p=>p.position),main.bodyRings,s.entrance.dimensionsEstimated,{edgeIsEave}));
 for(const h of hypotheses) {h.upperRoofCandidate=clipRoofForPorch(main.roof.surfaceTriangles,h.candidateCut);h.closedRoofCandidate=closePorchRoof(h,main.roof,main.wallHeightEstimated);h.indexedRoofCandidate=indexPorchRoof(h.closedRoofCandidate);h.porchSolidCandidate=preparePorchSolid(h);h.supportRoofDiagnostic=evaluateCanopySupports(h,supports);h.hippedCanopy=prepareHippedCanopy(h,s.historicalConstruction.canopyHipRunMetresEstimated);h.indexedHippedCanopy=indexPorchRoof(h.hippedCanopy);}
 const prepared={status:'prepared-alternatives-not-gameplay-enabled',sourceIds:s.sourceIds,nativeWayIds:s.nativeWayIds,nativeRecords:main.nativeRecords,registration,pixelSelectionSensitivity:sensitivity,edge,supportCandidates:supports,registeredSupports:[...registeredSupports,fourth],selectedHypothesis:s.historicalConstruction.selectedHypothesis,hypotheses,
  gates:{runtimeActivated:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,publicAdmissionGranted:false,edgePlaneResolved:false,supportCorrespondenceAccepted:false,sharedFloorCollisionVerified:false,budgetVerified:false},
  holds:['Resolve eave versus wall-attachment interpretation before choosing a room cut.','Check proposed support counterparts in independent2016 views; predictions are not observations.','Review the prepared cut-edge roof caps in the chosen room envelope; avoid floating roof or buried porch.','Integrate visible six-rise stairs with client/server floor and collision rules and prove old-save recovery.','Retain hard scene/transfer budgets; current package has only16 spare vertices and893 compressed bytes.','Current2026 condition, exact dimensions, private admission, full perimeter and broader Osu construction remain unaccepted.']};
 const bytes=Buffer.from(JSON.stringify(prepared)+'\n');
 const review={sourceFile,reviewed:s.reviewed,status:prepared.status,inputs,cache:'.cache/city-valco-main-porch/prepared.json',sha256:hash(bytes),
  captureFrame:{viewport:capture.viewport,actualImage:[size.width,size.height],prior958HighPrivateFitRejected:true},
  registration:{position:camera.position,headingDegrees:camera.headingDegrees,positionCorrectionMetres:registration.positionCorrectionMetres,headingCorrectionDegrees:registration.headingCorrectionDegrees,convergedSeeds:registration.convergedSeeds,heldOut:registration.heldOut,absoluteAccuracyMetres:null,opticsCalibrated:false},
  sensitivity:{attempted:sensitivity.length,accepted:sensitivity.filter(r=>!r.rejected).length,includesOnlyPixelSelection:true},
  alternatives:hypotheses.map(h=>({id:h.id,widthMetresEstimated:h.widthMetresEstimated,...h.review,roofRemovedProjectedArea:h.upperRoofCandidate.removedProjectedArea,remainingRoofPatches:h.upperRoofCandidate.patches.length,cutEdgeCapsPrepared:h.closedRoofCandidate.cutEdgeCapsPrepared,closedRoofTriangles:h.closedRoofCandidate.surfaceTriangles.length+h.closedRoofCandidate.capTriangles.length,indexedRoofVertices:h.indexedRoofCandidate.vertices,stairSolidVertices:h.porchSolidCandidate.stairs.vertices,stairSolidTriangles:h.porchSolidCandidate.stairs.triangles,canopySolidVertices:h.porchSolidCandidate.canopy.vertices,canopySolidTriangles:h.porchSolidCandidate.canopy.triangles,supportRoofDiagnostic:h.supportRoofDiagnostic})),gates:prepared.gates,holds:prepared.holds};
 return {bytes,review};
}
if(process.argv.includes('--verify')) {
 const {bytes,review}=await prepare();
 assert.equal(hash(await readFile(new URL(review.cache,root))),hash(bytes));
 assert.deepEqual(JSON.parse(await readFile(new URL('docs/realism/valco-supermarket-porch-preparation.json',root))),review);
 console.log(JSON.stringify({verified:true,status:review.status,alternatives:review.alternatives.length,inputs:Object.keys(inputs).length}));
} else { const write=async()=>{
 const {bytes,review}=await prepare();
 await writeFile(new URL(review.cache,root),bytes);
 await writeFile(new URL('docs/realism/valco-supermarket-porch-preparation.json',root),JSON.stringify(review,null,2)+'\n');
 console.log(JSON.stringify(review.registration));console.log(JSON.stringify(review.alternatives));
}; if(process.argv.includes('--production-stage')){const lease=JSON.parse(await readFile(new URL('.cache/city-production/run.lock',root)));assert.equal(lease.pid,process.ppid);assert.match(lease.command,/^city:block build /);await write();}else await withProductionLease(root.pathname,'prepare supermarket porch alternatives',write);}

