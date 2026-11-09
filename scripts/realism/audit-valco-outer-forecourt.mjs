import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {withProductionLease} from '../city/block-runner.mjs';
import {auditCaptureFrame,auditGroundControl,captureDimensions} from '../city/panorama-ground.mjs';
const root=new URL('../../',import.meta.url),sourceFile='docs/realism/valco-outer-forecourt-source.json',output='docs/realism/valco-outer-forecourt-review.json';
const sha=b=>createHash('sha256').update(b).digest('hex');
async function audit(){
  const inputs={},pin=async(file,expected)=>{const b=await readFile(new URL(file,root));inputs[file]=sha(b);if(expected)assert.equal(inputs[file],expected,file);return b;};
  const source=JSON.parse(await pin(sourceFile));
  for(const f of ['scripts/realism/audit-valco-outer-forecourt.mjs','scripts/city/panorama-ground.mjs','scripts/city/panorama-sightlines.mjs','scripts/city/panorama-resection.mjs'])await pin(f);
  for(const c of source.captures){const bytes=await pin(c.file,c.sha256),size=captureDimensions(bytes);assert.deepEqual([size.width,size.height],c.viewport);}
  await pin(source.dateReview.witness);
  const middle=source.captures[2],frame=auditCaptureFrame(middle,await readFile(new URL(middle.file,root)));
  const options={maximumResidualMetres:source.observations.maximumHorizontalResidualMetres,maximumHeightSpreadMetres:source.observations.maximumHeightSpreadMetres};
  const twoRay=auditGroundControl(source.captures.slice(0,2),source.observations.treeBasePixels.slice(0,2),options);
  let rejection=null;try{auditGroundControl(source.captures,source.observations.treeBasePixels,options);}catch(error){rejection=String(error.message);}
  assert.match(rejection||'',/Inconsistent control/,'Independent origin must not be silently omitted or tolerance raised');
  assert.equal(twoRay.independentThirdRay,false);assert.equal(source.runtimeActivationAllowed,false);assert.equal(source.currentConditionAccepted,false);
  return{schemaVersion:1,sourceFile,inputs,reviewed:source.reviewed,middleFrame:frame,twoRayHypothesis:twoRay,independentThirdOrigin:{accepted:false,rejection,picks:source.observations.treeBasePixels,maximumResidualMetres:options.maximumResidualMetres,note:source.observations.treeBaseAmbiguity},kerb:source.kerb,pwdTree:source.pwdTree,currentConditionAccepted:false,runtimeActivationAllowed:false,averagedPolygonCreated:false,sourcePixelsShipped:false};
}
if(process.argv.includes('--verify')){assert.deepEqual(JSON.parse(await readFile(new URL(output,root))),await audit());console.log('Outer forecourt: rejected correspondence reproduced; no runtime activation');}
else {
 const write=async()=>{const review=await audit();await writeFile(new URL(output,root),JSON.stringify(review,null,2)+'\n');console.log(review.independentThirdOrigin);};
 if(process.argv.includes('--production-stage')){const lease=JSON.parse(await readFile(new URL('.cache/city-production/run.lock',root)));assert.equal(lease.pid,process.ppid);assert.match(lease.command,/^city:block build /);await write();}
 else await withProductionLease(root.pathname,'audit-valco-outer-forecourt',write);
}

