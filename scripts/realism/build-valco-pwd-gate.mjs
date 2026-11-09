import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {bearingTo,distanceMetres} from '../../public/game/motion.js';

const root=new URL('../../',import.meta.url),sourceFile='docs/realism/valco-pwd-gate-source.json',
 linkFile='docs/realism/valco-pwd-link-source.json',inputs={};
async function readPinned(file,expected){
 const bytes=await readFile(new URL(file,root)),digest=createHash('sha256').update(bytes).digest('hex');
 if(expected)assert.equal(digest,expected,file);
 inputs[file]=digest;
 return bytes;
}
const source=JSON.parse(await readPinned(sourceFile)),link=JSON.parse(await readPinned(linkFile));
const frames=new Map();
for(const frame of [...source.captures,...link.captures.filter(f=>source.linkedFrames.includes(f.id))]){
 const {width,height}=captureDimensions(await readPinned(frame.file,frame.sha256));
 assert.deepEqual(frame.viewport,[width,height],frame.id+' frame dimensions');
 frames.set(frame.id,frame);
}
const controls=Object.fromEntries(Object.entries(source.controls).map(([id,picks])=>{
 const fit=fitPanoramaControl(picks.map(([key])=>frames.get(key)),picks.map(([,x])=>x),{maximumResidualMetres:.35});
 return [id,fit];
}));
const gate=(south,north)=>{
 const a=controls[south].position,b=controls[north].position;
 return {position:a.map((x,i)=>(x+b[i])/2),heading:(bearingTo(a,b)+90)%360,width:distanceMetres(a,b)};
};
const inbound=gate('inSouth','inNorth'),outbound=gate('outSouth','outNorth');
const gap=distanceMetres(controls.inNorth.position,controls.outSouth.position);
assert.ok([inbound,outbound].every(g=>g.width>6&&g.width<7.6));
assert.ok(gap>9&&gap<13);
const audit={sourceFile,inputs,controls,inbound,outbound,gap,boardPosition:controls.board.position,
 currentConditionAccepted:false,privateAccessVerified:false,treePlacementStatus:'held-pending-native-building-and-canopy-reconciliation'};
await writeFile(new URL('docs/realism/valco-pwd-gate-review.json',root),JSON.stringify(audit,null,2)+'\n');
console.log(JSON.stringify({inbound,outbound,gap,maximumFitResidualMetres:Math.max(...Object.values(controls).map(f=>f.maxResidualMetres))}));
