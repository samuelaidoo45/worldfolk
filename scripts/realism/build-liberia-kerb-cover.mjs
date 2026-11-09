import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {auditCaptureFrame,auditGroundControl} from '../city/panorama-ground.mjs';
import {projectOnSegment,distanceMetres} from '../../public/game/motion.js';
import {LIBERIA_ROAD_SECTION} from '../../public/game/liberia-road-section-data.js';
import {localRoadSection,offsetRoadCentre} from '../../public/game/local-road-section.js';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
// A point correspondence is not a perimeter, grade, flow connection or licence
// to construct a hazard. Near-zero two-ray residuals do not prove identity.
export function reviewKerbCover(source,parent){
 if(source.id!=='osu-liberia-tree-kerb-cover-study'||source.constructed||source.runtimeActivationAllowed||source.currentAppearanceAccepted||source.nativeCoverId!==null||source.nativeDrainId!==null||source.sourceIds.length||source.maximumResidualMetres!==.2||source.maximumHeightSpreadMetres!==.25)throw Error('Unreviewed kerb-cover scope');
 const options={maximumResidualMetres:source.maximumResidualMetres,maximumHeightSpreadMetres:source.maximumHeightSpreadMetres};
 const root=auditGroundControl(parent.cameras,parent.cameras.map(c=>c.rootPixel),options);
 if(JSON.stringify(root)!==JSON.stringify(parent.control))throw Error('Parent tree control changed');
 const control=auditGroundControl(parent.cameras,source.selectedPixels,options),selected=parent.cameras.filter((_,i)=>source.selectedPixels[i]!==null);
 const relativeHeights=control.perCamera.map(c=>({cameraId:c.cameraId,heightDifferenceFromRootHypothesisMetres:c.relativeHeightMetres-root.perCamera.find(r=>r.cameraId===c.cameraId).relativeHeightMetres}));
 const suggestions=parent.cameras.flatMap((c,i)=>{if(source.selectedPixels[i]!==null)return[];const a=c.headingDegrees*Math.PI/180,east=(control.position[0]-c.position[0])*111320*Math.cos(parent.cameras[0].position[1]*Math.PI/180),north=(control.position[1]-c.position[1])*111320,forward=east*Math.sin(a)+north*Math.cos(a),right=east*Math.cos(a)-north*Math.sin(a),f=c.viewport[1]/2/Math.tan(c.verticalFovDegreesEstimated*Math.PI/360);return[{cameraId:c.id,conditionalHorizontalPixel:forward>0?c.viewport[0]/2+f*right/forward:null,observedPixel:null,usedAsIndependentObservation:false}];});
 const rejected=source.rejectedCorrespondences.map(r=>{try{auditGroundControl(parent.cameras,r.pixels,options);throw Error('Previously inconsistent counterpart no longer rejected');}catch(e){if(!/Inconsistent control/.test(e.message))throw e;return{id:r.id,status:'rejected-inconsistent-control',reason:r.reason};}});
 const native=LIBERIA_ROAD_SECTION,q=projectOnSegment(control.position,...native.nativeSegment),section=localRoadSection(native.road.id,control.position),centre=section?offsetRoadCentre(q.position,...native.nativeSegment,section.offset):null;
 return{schemaVersion:1,reviewed:source.reviewDate,status:control.independentThirdRay?'point-correspondence-only-perimeter-and-grade-open':'two-view-candidate-independent-counterpart-required',object:source.object,selectedCameraIds:selected.map(c=>c.id),control,relativeRootHeightDiagnostics:relativeHeights,unobservedViewSuggestions:suggestions,rejectedCorrespondences:rejected,nativeRoadContext:{sourceId:native.road.id,nativeFraction:q.t,nominalDistanceOutsideSelectedCarriagewayMetres:centre?distanceMetres(control.position,centre)-section.width/2:null,diagnosticOnly:true,roadMovedOrNarrowed:false},cornersRegistered:0,physicalLevelMeasured:false,geometryCreated:false,pavingPolygonCreated:false,grassInferred:false,drainNetworkConnectionKnown:false,nativeCoverId:null,nativeDrainId:null,sourceIds:[],constructed:false,runtimeActivationAllowed:false,currentAppearanceAccepted:false,wholeVergeAccepted:false,demActivated:false,limitations:['Only a provisional centre, not a surveyed cover or road edge.','Two rays intersect exactly by construction; third-view identity is not established.','Suggested horizontal pixels are computed search diagnostics, never independently observed points.','Root-relative camera-height differences do not set a real cover depth, pavement grade or shared floor.','September2024 captures and uncalibrated optics do not certify current condition or absolute accuracy.']};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const sourceFile='docs/realism/liberia-kerb-cover-source.json',source=JSON.parse(fs.readFileSync(sourceFile)),parent=JSON.parse(fs.readFileSync(source.parentSource));
 if(sha(fs.readFileSync(source.parentSource))!==source.parentSourceSha256)throw Error('Parent source bytes changed');
 const images=parent.cameras.map(c=>'.cache/city-liberia-road-section/tree-'+c.id+'.jpg'),frames=parent.cameras.map((c,i)=>{const bytes=fs.readFileSync(images[i]);if(sha(bytes)!==c.imageSha256)throw Error('Research bytes changed');return{cameraId:c.id,...auditCaptureFrame(c,bytes)};});
 const report=reviewKerbCover(source,parent),inputs=[sourceFile,source.parentSource,'scripts/realism/build-liberia-kerb-cover.mjs','scripts/city/panorama-ground.mjs','scripts/city/panorama-sightlines.mjs','public/game/liberia-road-section-data.js','public/game/local-road-section.js',...images];
 report.frames=frames;report.inputSha256=Object.fromEntries(inputs.map(p=>[p,sha(fs.readFileSync(p))]));
 fs.writeFileSync('docs/realism/liberia-kerb-cover-review.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,selectedCameraIds:report.selectedCameraIds,position:report.control.position,independentThirdRay:report.control.independentThirdRay,geometryCreated:false}));
}
