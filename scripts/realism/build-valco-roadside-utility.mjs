import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {withProductionLease} from '../city/block-runner.mjs';
import {auditGroundControl,captureDimensions} from '../city/panorama-ground.mjs';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_BUILDINGS,CIVIC_ROADS} from '../../public/game/independence-neighbourhood-map.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
const root=new URL('../../',import.meta.url),sourceFile='docs/realism/valco-roadside-utility-source.json',output='public/game/valco-roadside-utility-data.js',reviewFile='docs/realism/valco-roadside-utility-review.json',sha=b=>createHash('sha256').update(b).digest('hex');
async function prepare(){
 const inputs={},pin=async(f,h)=>{const b=await readFile(new URL(f,root));inputs[f]=sha(b);if(h)assert.equal(inputs[f],h,f);return b;},s=JSON.parse(await pin(sourceFile));
 for(const f of ['scripts/realism/build-valco-roadside-utility.mjs','scripts/city/panorama-ground.mjs','scripts/city/panorama-sightlines.mjs','public/game/independence-neighbourhood-map.js','public/game/motion.js','public/game/road-geometry.js','public/game/street-safety.js','public/game/road-elevation.js','public/game/local-road-section.js','public/game/liberia-road-section-data.js'])await pin(f);
 for(const c of s.captures){const d=captureDimensions(await pin(c.file,c.sha256));assert.deepEqual([d.width,d.height],c.viewport);}
 const control=auditGroundControl(s.captures,s.shaftPixels,{maximumResidualMetres:s.maximumResidualMetres,maximumHeightSpreadMetres:s.maximumHeightSpreadMetres});assert.equal(control.independentThirdRay,true);assert.equal(control.status,'relative-consistency-only');
 const d=s.dimensionsEstimated;assert.equal(d.sides,6);assert.ok(d.radius>0&&d.radius<.2&&d.height>=10&&d.height<=12);assert.ok(d.boardWidth<1.5&&d.boardHeight<1.5&&d.boardBase>2.2);assert.equal(s.ground.gameplayFloorMetres,0);assert.equal(s.currentAppearanceAccepted,false);
 const p=control.position,ring=Array.from({length:7},(_,i)=>offsetMetres(p,Math.cos(i*Math.PI/3)*d.radius,Math.sin(i*Math.PI/3)*d.radius));
 const boardCentre=offsetMetres(p,0,d.boardOutset),boardRing=[[-d.boardWidth/2,-d.boardDepth/2],[d.boardWidth/2,-d.boardDepth/2],[d.boardWidth/2,d.boardDepth/2],[-d.boardWidth/2,d.boardDepth/2],[-d.boardWidth/2,-d.boardDepth/2]].map(([x,y])=>offsetMetres(boardCentre,x,y));
 const colliders=[{id:s.id+':shaft',rings:[ring],height:d.height,noDoor:true},{id:s.id+':board',rings:[boardRing],minHeight:d.boardBase,height:d.boardBase+d.boardHeight,noDoor:true}];
 for(const c of colliders){for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(c.rings,b.rings),[],'Utility overlaps native '+b.id);for(const road of CIVIC_ROADS){if(['path','pedestrian','steps','cycleway'].includes(road.class))continue;const width=profiledRoadWidth(road.id,roadWidth(road.class));for(let i=1;i<road.coordinates.length;i++)assert.deepEqual(pc.intersection(c.rings,[roadStrip(road.coordinates[i-1],road.coordinates[i],width+.6)]),[],'Utility overlaps road '+road.id);}}
 const positions=[...ring.slice(0,-1).map(p=>[p[0],0,p[1]]),...ring.slice(0,-1).map(p=>[p[0],d.height,p[1]])],indices=[];for(let i=0;i<6;i++){const j=(i+1)%6;indices.push(i,j,j+6,i,j+6,i+6);}for(let i=1;i<5;i++)indices.push(6,6+i,6+i+1);
 const boardPositions=[[-d.boardWidth/2,d.boardBase],[d.boardWidth/2,d.boardBase],[d.boardWidth/2,d.boardBase+d.boardHeight],[-d.boardWidth/2,d.boardBase+d.boardHeight]].map(([x,y])=>{const p=offsetMetres(boardCentre,x,0);return[p[0],y,p[1]];});
 const boardHeights=s.boardCentrePixels.flatMap((pixel,i)=>{if(!pixel)return[];const c=s.captures[i],f=c.viewport[1]/2/Math.tan(c.verticalFovDegreesEstimated*Math.PI/360);return[{cameraId:c.id,estimatedCentreHeightMetres:(s.shaftPixels[i][1]-pixel[1])/f*control.perCamera[i].forwardMetres}];});
 const data={id:s.id,source:sourceFile,position:p,positions,indices,boardPositions,boardIndices:[0,2,1,0,3,2],colliders,shaftColour:s.appearance.shaftColour,boardColour:s.appearance.boardColour,boardText:s.appearance.originalBoardText,gameplayFloorMetres:0,estimated:true,currentAppearanceAccepted:false,wholeInfrastructureAccepted:false,privateAccessAdded:false};
 const bytes=Buffer.from('// Historical estimated roadside shaft and original sign; no active service or current-condition claim.\nexport const VALCO_ROADSIDE_UTILITY='+JSON.stringify(data)+';\n');
 return{bytes,review:{reviewed:s.reviewed,sourceFile,inputs,output,outputSha256:sha(bytes),control,boardHeights,dimensionsEstimated:d,preparedVertices:16,nearVertices:20,mediumVertices:16,boardThicknessFromCollider:true,groundFloorMetres:0,overheadConnectionsConstructed:false,currentAppearanceAccepted:false,wholeInfrastructureAccepted:false,privateAccessAdded:false,sourcePixelsShipped:false}};
}
if(process.argv.includes('--verify')){const{bytes,review}=await prepare();assert.equal(sha(await readFile(new URL(output,root))),sha(bytes));assert.deepEqual(JSON.parse(await readFile(new URL(reviewFile,root))),review);console.log('Roadside utility source, geometry and exclusions reproduced');}
else{const write=async()=>{const{bytes,review}=await prepare();await writeFile(new URL(output,root),bytes);await writeFile(new URL(reviewFile,root),JSON.stringify(review,null,2)+'\n');console.log({position:review.control.position,residual:review.control.maxHorizontalResidualMetres,vertices:review.nearVertices});};if(process.argv.includes('--production-stage')){const lease=JSON.parse(await readFile(new URL('.cache/city-production/run.lock',root)));assert.equal(lease.pid,process.ppid);assert.match(lease.command,/^city:block build /);await write();}else await withProductionLease(root.pathname,'prepare-valco-roadside-utility',write);}
