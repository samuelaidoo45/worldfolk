import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {withProductionLease} from '../city/block-runner.mjs';
import {auditCaptureFrame,auditGroundControl} from '../city/panorama-ground.mjs';
import {auditCarriagewayEdges} from '../city/panorama-carriageway.mjs';
import {CIVIC_ROADS} from '../../public/game/independence-neighbourhood-map.js';
const root=new URL('../../',import.meta.url),sourceFile='docs/realism/valco-road-edge-source.json',output='docs/realism/valco-road-edge-review.json';
const sha=b=>createHash('sha256').update(b).digest('hex');
async function prepare(){
 const inputs={},pin=async(file,hash)=>{const b=await readFile(new URL(file,root));inputs[file]=sha(b);if(hash)assert.equal(inputs[file],hash,file);return b;};
 const source=JSON.parse(await pin(sourceFile));
 for(const file of['scripts/realism/build-valco-road-edge.mjs','scripts/city/panorama-carriageway.mjs','scripts/city/panorama-finite-ground.mjs','scripts/city/panorama-ground.mjs','scripts/city/panorama-sightlines.mjs','public/game/independence-neighbourhood-map.js','docs/realism/city-source-policy.json','docs/realism/valco-parking-blocks-source.json','docs/realism/valco-parking-blocks-review.json','package-lock.json'])await pin(file);
 for(const c of source.captures){const bytes=await pin(c.file,c.sha256);auditCaptureFrame(c,bytes);const frame=JSON.parse(await pin(c.frameFile,c.frameSha256));assert.deepEqual(frame.before.viewport,c.viewport);assert.deepEqual(frame.after.viewport,c.viewport);assert.equal(frame.url,c.url);assert.equal(frame.before.canvas.length,1);assert.deepEqual(frame.before.canvas[0].rect,[0,0,...c.viewport]);assert.equal(c.captureMonth,'2024-08');assert.equal(c.publicationDate,null);assert.equal(c.uploadDate,null);}
 for(const file of source.inspectionDisplays)await pin(file);
 await pin(source.rejectedCapture.file,source.rejectedCapture.sha256);
 const pole=JSON.parse(await pin(source.controlSource));for(const c of pole.captures)await pin(c.file,c.sha256);
 const control=auditGroundControl(pole.captures,pole.shaftPixels);
 // Rotated views are not independent new origins. Reuse only that origin's
 // conditional relative pole height; no height or north correction is fitted.
 const byOrigin=new Map(pole.captures.map((c,i)=>[c.id,control.perCamera[i]]));
 const relative={...control,perCamera:source.captures.map(c=>({...byOrigin.get(c.controlOriginId),cameraId:c.id}))};
 const road=CIVIC_ROADS.find(r=>r.id===source.roadId);assert.ok(road);const a=road.coordinates[source.nativeSegmentIndex],b=road.coordinates[source.nativeSegmentIndex+1];assert.deepEqual([a,b],source.nativeSegment);
 const span=source.requestedLongitudes.map(lon=>{const t=(lon-a[0])/(b[0]-a[0]);assert.ok(t>=0&&t<=1);return[lon,a[1]+(b[1]-a[1])*t];});
 const paired=auditCarriagewayEdges({cameras:source.captures,control:relative,span,positive:source.shopSide,negative:source.medianSide,planeOffsetsMetres:source.planeOffsetsMetres,maximumCrossViewSpreadMetres:source.maximumCrossViewSpreadMetres});
 assert.equal(paired.runtimeActivationAllowed,false);assert.equal(paired.status,'registration-or-datum-review-required','A changed registration result requires explicit source/construction review');
 return{schemaVersion:1,sourceFile,inputs,reviewed:source.reviewed,roadId:road.id,nativeSegmentPreserved:[a,b],requestedSpan:span,controlRelativeOnly:relative,paired,sourceCaptureMonth:'2024-08',publicationDate:null,uploadDate:null,acceptedWidthMetres:null,roadNetworkChanged:false,roadSurfaceChanged:false,collidersAdded:0,sourcePixelsShipped:false,currentConditionAccepted:false,wholeForecourtAccepted:false,runtimeChanged:false,nextAction:source.nextAction};
}
async function write(){const r=await prepare();await writeFile(new URL(output,root),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({road:r.roadId,status:r.paired.status,scenarios:r.paired.scenarios.map(s=>({offset:s.planeOffsetMetres,status:s.status,overlap:s.overlapLengthMetres,widthIntervals:s.widthIntervalsMetres})),runtimeChanged:false}));}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.includes('--verify')){assert.deepEqual(JSON.parse(await readFile(new URL(output,root))),await prepare());console.log('Paired finite road-edge source/datum audit reproduced; no runtime change');}
 else if(process.argv.includes('--production-stage')){const lease=JSON.parse(await readFile(new URL('.cache/city-production/run.lock',root)));assert.equal(lease.pid,process.ppid);assert.match(lease.command,/^city:block build /);await write();}
 else await withProductionLease(root.pathname,'prepare-valco-paired-road-edge',write);
}
