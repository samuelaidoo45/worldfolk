import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {withProductionLease} from '../city/block-runner.mjs';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
const root = new URL('../../',import.meta.url), sourceFile='docs/realism/valco-main-tree-source.json';
const output='public/game/valco-main-tree-data.js', reviewFile='docs/realism/valco-main-tree-review.json';
const sha=b=>createHash('sha256').update(b).digest('hex');
async function prepare(){
 const inputs={},pin=async file=>{const b=await readFile(new URL(file,root));inputs[file]=sha(b);return b;};
 const source=JSON.parse(await pin(sourceFile)),review=JSON.parse(await pin(source.preparedReview));
 const packetBytes=await pin(review.originalTreePreparation.packet);assert.equal(sha(packetBytes),review.originalTreePreparation.packetSha256);
 for(const file of ['scripts/realism/build-valco-main-tree.mjs','public/game/independence-neighbourhood-map.js','docs/realism/osu-civic-roadside-survey.json'])await pin(file);
 assert.equal(source.runtimeActivated,true);assert.equal(source.currentConditionAccepted,false);assert.equal(source.privateAccessAdded,false);assert.equal(source.gameplayFloorMetres,0);
 assert.equal(review.priorPointFitStillRejected,true);assert.equal(review.bounds.acceptedTreePosition,null);
 for(const id of source.neutralContextFacadeIds){const b=CIVIC_BUILDINGS.find(b=>b.id===id);assert.equal(b.family,'mapped-context');assert.equal(b.facadesNeutral,true);assert.equal(b.preparedRoof,true);assert.match(b.appearanceEvidence,/hidden elevations unverified/);}
 const packet=JSON.parse(packetBytes),{preparedOnly,runtimeActivationAllowed,...tree}=packet.tree;
 assert.equal(preparedOnly,true);assert.equal(runtimeActivationAllowed,false);
 const value={...tree,id:'valco-main-forecourt-tree',zone:'west-south',positionEstimated:true,positionBasis:source.positionBasis,conditionalSupport:review.bounds.rings,absoluteAccuracyMetres:null,currentConditionAccepted:false,wholePropertyAccepted:false,privateAccessAdded:false,runtimeActivated:true};
 const points=[...value.geometry.positions,...value.groups.wood.positions,...value.mediumGroups.leaf.positions];
 const xs=points.filter((_,i)=>i%3===0),ys=points.filter((_,i)=>i%3===2);
 value.bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
 value.colliders=value.colliders.map(c=>({...c,id:c.id.replace(packet.tree.id,value.id)}));
 for(const c of value.colliders)for(const b of CIVIC_BUILDINGS)if(c.minHeight<b.wallHeight)assert.deepEqual(pc.intersection(c.rings,b.rings),[],'Wood intersects native body '+b.id);
 const data='// Original historical estimated supermarket tree; root/branches/crown are not a current survey.\nexport const VALCO_MAIN_TREE='+JSON.stringify(value)+';\n';
 return{data,review:{schemaVersion:1,sourceFile,inputs,reviewed:source.reviewed,output,outputSha256:sha(data),id:value.id,position:value.position,positionEstimated:true,absoluteAccuracyMetres:null,priorPointFitStillRejected:true,nearPreparedVertices:review.originalTreePreparation.nearVertices,mediumPreparedVertices:review.originalTreePreparation.mediumVertices,woodColliders:value.colliders.length,neutralContextFacadeIds:source.neutralContextFacadeIds,currentConditionAccepted:false,wholePropertyAccepted:false,runtimeActivated:true,workHoldMaterialUnchanged:true}};
}
async function write(){const result=await prepare();await writeFile(new URL(output,root),result.data);await writeFile(new URL(reviewFile,root),JSON.stringify(result.review,null,2)+'\n');console.log(JSON.stringify(result.review));}
if(process.argv.includes('--verify')){const result=await prepare();assert.equal(await readFile(new URL(output,root),'utf8'),result.data);assert.deepEqual(JSON.parse(await readFile(new URL(reviewFile,root))),result.review);console.log('Historical estimated supermarket tree and finite wood reproduced');}
else if(process.argv.includes('--production-stage')){const lease=JSON.parse(await readFile(new URL('.cache/city-production/run.lock',root)));assert.equal(lease.pid,process.ppid);assert.match(lease.command,/^city:block build /);await write();}
else await withProductionLease(root.pathname,'build-valco-main-tree',write);
