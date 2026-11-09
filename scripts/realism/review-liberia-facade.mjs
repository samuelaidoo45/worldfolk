import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {withProductionLease} from '../city/block-runner.mjs';
import {auditCaptureFrame,captureDimensions} from '../city/panorama-ground.mjs';
import {reviewNativeFacadeCandidate} from '../city/facade-candidate-review.mjs';
import {WEST_NORTH_SITES} from '../../public/game/trade-west-north-data.js';
const root=fileURLToPath(new URL('../../',import.meta.url));process.chdir(root);
const command=process.argv[2];if(!['build','verify'].includes(command)||process.argv.length!==3)throw Error('Use node scripts/realism/review-liberia-facade.mjs build|verify');
await withProductionLease(root,'liberia-facade-candidate-'+command,()=>{
 const sourceFile='docs/realism/liberia-facade-candidate-source.json',output='docs/realism/liberia-facade-candidate-review.json';
 const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex'),source=JSON.parse(fs.readFileSync(sourceFile));
 const parents=source.parents.map(p=>{assert.equal(sha(p.path),p.sha256);return JSON.parse(fs.readFileSync(p.path));});
 const frames=[],cameras=source.cameraSelection.map(c=>{const camera=parents[c.parent].cameras.find(p=>p.id===c.id);assert.ok(camera);assert.equal(sha(c.imageFile),camera.imageSha256);if(camera.pixelFrame)frames.push({cameraId:c.id,...auditCaptureFrame(camera,fs.readFileSync(c.imageFile))});else{const dimensions=captureDimensions(fs.readFileSync(c.imageFile));assert.deepEqual([dimensions.width,dimensions.height],camera.viewport);frames.push({cameraId:c.id,imageDimensions:[dimensions.width,dimensions.height],viewport:camera.viewport,headerMatchesRecordedViewport:true,frameMatches:null,beforeAfterViewportProvenanceMissing:true,opticsCalibrated:false});}return camera;});
 const inputs=[sourceFile,...source.parents.map(p=>p.path),...source.cameraSelection.map(c=>c.imageFile),'public/game/trade-west-north-data.js','scripts/city/facade-candidate-review.mjs','scripts/city/panorama-sightlines.mjs','scripts/city/panorama-ground.mjs','scripts/realism/review-liberia-facade.mjs'];
 const inputSha256=Object.fromEntries(inputs.map(p=>[p,sha(p)]));
 const report={...reviewNativeFacadeCandidate({source,cameras,site:WEST_NORTH_SITES.find(s=>s.sourceId===source.nativeBuildingContextId)}),frames,allCaptureFrameProvenanceComplete:frames.every(f=>f.frameMatches===true),inputSha256};
 for(const [p,h]of Object.entries(inputSha256))assert.equal(sha(p),h,'Input changed during review: '+p);
 const text=JSON.stringify(report,null,2)+'\n';
 if(command==='verify')assert.equal(fs.readFileSync(output,'utf8'),text,'Facade candidate review is stale');else{fs.writeFileSync(output+'.tmp',text);fs.renameSync(output+'.tmp',output);}
 console.log(JSON.stringify({command,status:report.status,controls:report.controls.map(c=>({id:c.id,status:c.status,planeOffset:c.nativePlaneOffsetMetres})),runtimeActivated:false,geometryCreated:false}));
});
