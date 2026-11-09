import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {withProductionLease} from '../city/block-runner.mjs';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {intersectPanoramaSilhouettes} from '../city/panorama-intervals.mjs';
import {CIVIC_BUILDINGS,CIVIC_ROADS} from '../../public/game/independence-neighbourhood-map.js';
import {offsetMetres,projectOnSegment} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {CIVIC_STREET_STYLE} from '../../public/game/civic-street-style.js';
const root=new URL('../../',import.meta.url),sourceFile='docs/realism/valco-parking-blocks-source.json';
const output='docs/realism/valco-parking-blocks-review.json',packetFile='.cache/city-valco-parking-blocks/prepared.json';
const sha=b=>createHash('sha256').update(b).digest('hex');
export function parkingBlockGeometry(dimensions,colour,recessColour){
 const d=dimensions,keys=['baseWidth','baseDepth','topWidth','topDepth','height','recessWidth','recessDepth'];
 assert.ok(keys.every(k=>Number.isFinite(d[k])&&d[k]>0&&d[k]<1.5));assert.ok(d.topWidth<d.baseWidth&&d.topDepth<d.baseDepth&&d.recessWidth<Math.min(d.topWidth,d.topDepth)&&d.recessDepth<d.height);
 const ring=(w,z,y)=>[[-w/2,y,-z/2],[w/2,y,-z/2],[w/2,y,z/2],[-w/2,y,z/2]];
 const base=ring(d.baseWidth,d.baseDepth,0),top=ring(d.topWidth,d.topDepth,d.height),hole=ring(d.recessWidth,d.recessWidth,d.height),floor=ring(d.recessWidth,d.recessWidth,d.height-d.recessDepth);
 const create=near=>{const result={positions:[],indices:[],colors:[],uv:[]};
 const quad=(points,colour)=>{const start=result.positions.length/3,c=new T.Color(colour).toArray();for(const p of points){result.positions.push(...p);result.colors.push(...c);result.uv.push(...CIVIC_STREET_STYLE.solid);}result.indices.push(start,start+1,start+2,start,start+2,start+3);};
 for(let i=0;i<4;i++){const j=(i+1)%4;quad([base[i],top[i],top[j],base[j]],colour);if(near){quad([top[i],hole[i],hole[j],top[j]],colour);quad([hole[i],floor[i],floor[j],hole[j]],colour);}}
 quad(near?[floor[0],floor[3],floor[2],floor[1]]:[top[0],top[3],top[2],top[1]],near?recessColour:colour);return result;};
 return{near:create(true),medium:create(false),base};
}
async function prepare(){
 const inputs={},pin=async(file,expected)=>{const b=await readFile(new URL(file,root));inputs[file]=sha(b);if(expected)assert.equal(inputs[file],expected,file);return b;};
 const source=JSON.parse(await pin(sourceFile));for(const file of ['scripts/realism/build-valco-parking-blocks.mjs','scripts/city/panorama-intervals.mjs','scripts/city/panorama-ground.mjs','public/game/independence-neighbourhood-map.js','public/game/road-elevation.js','public/game/road-geometry.js','public/game/street-safety.js','public/game/civic-street-style.js','public/game/motion.js','package-lock.json'])await pin(file);
 for(const c of source.captures){const bytes=await pin(c.file,c.sha256),frame=captureDimensions(bytes);assert.deepEqual([frame.width,frame.height],c.viewport);assert.equal(c.captureMonth,'2024-08');assert.equal(c.publicationDate,null);assert.equal(c.uploadDate,null);}
 for(const [i,name] of ['east','west','middle'].entries()){await pin(source.referenceStudy[name+'Display']);await pin('.cache/city-valco-parking-blocks-review/'+name+'.jpg',source.captures[i].sha256);}
 assert.equal(source.runtimeActivated,false);assert.equal(source.currentConditionAccepted,false);assert.equal(source.ground.gameplayFloorMetres,0);
 assert.equal(source.policy.maximumAreaMetres2,source.selected.dimensionsEstimated.baseWidth*source.selected.dimensionsEstimated.baseDepth);
 const support=intersectPanoramaSilhouettes(source.captures,source.captures.map(c=>c.selectedBlockRectangle),source.policy),position=support.diagnosticCentroid;
 const road=CIVIC_ROADS.find(r=>r.id===source.selected.roadId);assert.ok(road);const segments=road.coordinates.slice(1).map((b,i)=>({a:road.coordinates[i],b,...projectOnSegment(position,road.coordinates[i],b)})).sort((a,b)=>a.distance-b.distance),segment=segments[0],sx=111320*Math.cos(position[1]*Math.PI/180),delta=[(segment.b[0]-segment.a[0])*sx,(segment.b[1]-segment.a[1])*111320],length=Math.hypot(...delta),axis=delta.map(v=>v/length);
 const local=parkingBlockGeometry(source.selected.dimensionsEstimated,source.selected.colour,source.selected.recessColour),geo=([x,y,z])=>{const p=offsetMetres(position,x*axis[0]+z*axis[1],x*axis[1]-z*axis[0]);return[p[0],y,p[1]];};
 const convert=g=>({...g,positions:Array.from({length:g.positions.length/3},(_,i)=>geo(g.positions.slice(i*3,i*3+3))).flat()});
 const base=local.base.map(p=>{const g=geo(p);return[g[0],g[2]];});base.push([...base[0]]);
 const collider={id:source.selected.id,rings:[base],minHeight:0,height:source.selected.dimensionsEstimated.height,noDoor:true};
 const nativeConflicts=CIVIC_BUILDINGS.filter(b=>pc.intersection(collider.rings,b.rings).length).map(b=>b.id);assert.deepEqual(nativeConflicts,[]);
 const width=profiledRoadWidth(road.id,roadWidth(road.class)),roadPolygon=[roadStrip(segment.a,segment.b,width)],overlap=pc.intersection(collider.rings,roadPolygon);
 const minimumEdgeClearance=Math.min(...base.map(p=>projectOnSegment(p,segment.a,segment.b).distance-width/2));
 const supportDistances=support.rings[0].map(p=>projectOnSegment(p,segment.a,segment.b).distance),needed=width/2+source.selected.dimensionsEstimated.baseDepth/2+source.ground.roadMarginMetres;
 assert.ok(overlap.length&&minimumEdgeClearance<0,'Source/native presentation disagreement must remain explicit until reconciled');assert.ok(Math.max(...supportDistances)<needed,'Do not move the object within conditional support to evade the road conflict');
 const packet={id:source.selected.id,position,positionEstimated:true,geometry:convert(local.near),mediumGeometry:convert(local.medium),collider,axisEastNorth:axis,runtimeActivated:false,currentConditionAccepted:false};
 const encoded=JSON.stringify(packet)+'\n';
 const review={schemaVersion:1,sourceFile,inputs,reviewed:source.reviewed,support,verticalRangeInterpretation:'Rectangles span the visible body; helper height ranges are not common root heights, measured object height or road datum.',selectedPosition:position,selectedPositionEstimated:true,absoluteAccuracyMetres:null,totalPhysicalBlockCount:null,selectedPreparedBlocks:1,otherCorrespondencesAccepted:false,nearVertices:local.near.positions.length/3,mediumVertices:local.medium.positions.length/3,nativeConflicts,roadConflict:{id:road.id,retainedWidthMetres:width,widthIsSurveyed:false,nativeCentrelineDistanceMetres:segment.distance,minimumFootprintClearanceMetres:minimumEdgeClearance,requiredRoadMarginMetres:source.ground.roadMarginMetres,maximumConditionalSupportCentreDistanceMetres:Math.max(...supportDistances),requiredCentreDistanceMetres:needed,anyConditionalPoseClearsRetainedRoad:false,footprintOverlapsCarriageway:true,reason:'Reconcile camera registration, native alignment and reference-bounded road/pavement extent. This alone does not prove which datum/width is wrong; do not narrow a road or move a solid merely to pass the mask.'},output:packetFile,outputSha256:sha(encoded),activationAllowed:false,activationHold:'The historical estimated footprint conflicts with retained game carriageway; shared road/ground rules must agree before a solid is introduced.',currentConditionAccepted:false,sourcePixelsShipped:false,runtimeChanged:false};
 return{encoded,review};
}
async function write(){const result=await prepare();await mkdir(new URL('.cache/city-valco-parking-blocks/',root),{recursive:true});await writeFile(new URL(packetFile,root),result.encoded);await writeFile(new URL(output,root),JSON.stringify(result.review,null,2)+'\n');console.log(JSON.stringify({supportArea:result.review.support.areaMetres2,supportDiameter:result.review.support.diameterMetres,nearVertices:result.review.nearVertices,mediumVertices:result.review.mediumVertices,roadConflict:result.review.roadConflict,active:false}));}
// Importing the geometry helper is safe for isolated tests; CLI work is explicit.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.argv.includes('--verify')){const r=await prepare();assert.deepEqual(JSON.parse(await readFile(new URL(output,root))),r.review);assert.equal(await readFile(new URL(packetFile,root),'utf8'),r.encoded);console.log('Concrete block preparation and source/road hold reproduced; no runtime change');}
 else if(process.argv.includes('--production-stage')){const lease=JSON.parse(await readFile(new URL('.cache/city-production/run.lock',root)));assert.equal(lease.pid,process.ppid);assert.match(lease.command,/^city:block build /);await write();}
 else await withProductionLease(root.pathname,'prepare-valco-parking-blocks',write);
}
