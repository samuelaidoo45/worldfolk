import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {distanceMetres,projectOnSegment} from '../../public/game/motion.js';
const root=new URL('../../',import.meta.url),inputs={};
async function pinned(file,expected){const bytes=await readFile(new URL(file,root)),sha=createHash('sha256').update(bytes).digest('hex');if(expected)assert.equal(sha,expected,file);inputs[file]=sha;return bytes;}
const sourceFile='docs/realism/valco-supermarket-entrance-source.json',s=JSON.parse(await pinned(sourceFile));
await pinned(s.parentSource);
for(const c of s.captures){const size=captureDimensions(await pinned(c.file,c.sha256));assert.deepEqual([size.width,size.height],c.viewport);assert.equal(c.captureMonth,'2024-08');}
const natives=await Promise.all([s.nativeFile,s.candidateFile].map(async f=>JSON.parse(gunzipSync(await pinned(f))).features));
const owned=natives.map(rows=>rows.find(b=>b.id===s.sourceId));assert.ok(owned.every(Boolean));assert.deepEqual(owned[0].geometry,owned[1].geometry);assert.equal(owned[1].properties.osm_id,s.nativeWayId);assert.equal(owned[0].properties.height,s.sourceHeightMetres);
const rings=owned[0].geometry.coordinates,[A,B]=[rings[0][s.frontFace],rings[0][s.frontFace+1]],sx=111320*Math.cos(A[1]*Math.PI/180),len=distanceMetres(A,B),axis=[(B[0]-A[0])*sx/len,(B[1]-A[1])*111320/len],normal=[-axis[1],axis[0]];
const at=(u,v)=>[A[0]+(axis[0]*u+normal[0]*v)/sx,A[1]+(axis[1]*u+normal[1]*v)/111320];
const rect=(left,right,back,front)=>{const r=[[left,back],[right,back],[right,front],[left,front]].map(([u,v])=>at(u,v));return [...r,r[0]];};
const fit=fitPanoramaControl(s.cornerPicks.map(([id])=>s.captures.find(c=>c.id===id)),s.cornerPicks.map(([,x])=>x)),cornerOffset=projectOnSegment(fit.position,A,B);assert.ok(cornerOffset.distance<1.5);assert.equal(fit.absoluteAccuracyMetres,null);
const centre=len*s.steps.centreFraction,left=centre-s.steps.width/2,right=centre+s.steps.width/2,landing=s.steps.landingDepth,run=s.steps.treadDepth,gap=s.steps.clearance;
const steps=[{id:'valco-annex-step-1',back:landing+run,front:landing+2*run,elevation:s.steps.rise},{id:'valco-annex-step-2',back:landing,front:landing+run,elevation:2*s.steps.rise},{id:'valco-annex-landing',back:gap,front:landing,elevation:3*s.steps.rise}].map(step=>({...step,position:at(centre,(step.back+step.front)/2),rings:[rect(left,right,step.back,step.front)]}));
const posts=[s.posts.inset,len-s.posts.inset].map((u,i)=>({id:'valco-annex-post-'+i,rings:[rect(u-s.posts.width/2,u+s.posts.width/2,s.awning.projection-s.posts.width/2,s.awning.projection+s.posts.width/2)],height:s.awning.frontHeight,noDoor:true}));
const roof={id:'valco-annex-awning',rings:[rect(-s.awning.sideOverhang,len+s.awning.sideOverhang,0,s.awning.projection)],minHeight:s.awning.frontHeight-s.awning.thickness,height:s.awning.backHeight,noDoor:true};
const conflicts=[];for(const step of steps)for(const b of natives[0]){if(b.geometry.type!=='Polygon')continue;if(pc.intersection(step.rings,b.geometry.coordinates).length)conflicts.push({step:step.id,id:b.id});}
assert.deepEqual(conflicts,[],'Steps must stay outside all retained native solids, including the phone shop and booth');
const data={sourceId:s.sourceId,nativeWayId:s.nativeWayId,rings,frontFace:s.frontFace,wallHeightEstimated:s.wallHeightEstimated,axis,normal,edgeLengthMetres:len,edge:[A,B],awning:s.awning,posts,steps,roof,openings:s.openings,stepColour:s.steps.colour,postColour:s.posts.colour,sourceHeightMetres:s.sourceHeightMetres,currentAppearanceAccepted:false,wholePropertyAccepted:false,publicAdmissionGranted:false};
const review={sourceFile,reviewed:s.reviewed,inputs,nativeRingsIdentical:true,cornerFit:fit,cornerOffsetMetres:cornerOffset.distance,stepsOutsideAllNativeSolids:true,groundDefinition:'Existing game ground0; three photo-estimated rises share rendered surfaces and client/server navigation. No DEM activation or surveyed height claim.',sourceHeightMetres:s.sourceHeightMetres,modelHeightEstimated:s.wallHeightEstimated,publicAdmissionGranted:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,gaps:s.gaps};
await writeFile(new URL('public/game/valco-supermarket-entrance-data.js',root),'// Historical entrance estimate. Shared render, floor and collision dimensions.\nexport const VALCO_SUPERMARKET_ENTRANCE = '+JSON.stringify(data)+';\n');
await writeFile(new URL('docs/realism/valco-supermarket-entrance-review.json',root),JSON.stringify(review,null,2)+'\n');console.log(JSON.stringify({sourceId:s.sourceId,cornerOffsetMetres:cornerOffset.distance,steps:steps.map(step=>step.elevation),nativeConflicts:conflicts.length}));
