import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {auditCaptureFrame,auditGroundControl,captureDimensions} from '../city/panorama-ground.mjs';

export function reviewMedianFrame(frame,bytes,metadata) {
  for(const key of ['before','after']){const observed=metadata[key];if(!observed||observed.url!==frame.url||observed.width!==frame.viewport[0]||observed.height!==frame.viewport[1])throw Error('Median capture pose/frame changed');}
  const region=frame.inspectionRegion;
  if(region&&(!Array.isArray(region)||region.length!==4||region.some(v=>!Number.isFinite(v)||v<0)||region[0]+region[2]>frame.viewport[0]||region[1]+region[3]>frame.viewport[1]))throw Error('Median inspection region outside capture');
  return auditCaptureFrame(frame,bytes);
}

// Survey hypotheses stay separate from an authored, walkable median package.
export function reviewMedianGround(source) {
  const fail=message=>{throw Error('Median ground review: '+message);};
  if(source.maximumResidualMetres!==.2||source.maximumHeightSpreadMetres!==.25)fail('unchanged correspondence gates required');
  if(source.runtimeActivationAllowed||source.medianPolygonCreated||source.currentAppearanceAccepted||source.nativeOwnershipAssigned)fail('unreviewed activation or acceptance');
  const topology=source.observedTopology;
  if(!topology?.loweredCrossingVisible||!topology.westernKerbHeightChangesVisible||topology.uniformRaisedSlabSupported||topology.closedKerbContour!==null||topology.groundDatum!==null||topology.physicalRampLengthsMetres!==null||topology.physicalRampHeightsMetres!==null)fail('incomplete cap/ramp observations cannot assign a uniform slab, contour or datum');
  const cameras=source.cameras;
  if(!Array.isArray(cameras)||cameras.length!==4||new Set(cameras.map(c=>c.pano)).size!==4||new Set(cameras.map(c=>c.id)).size!==4)fail('four distinct camera origins required; zooms are not extra cameras');
  if(cameras.some(c=>c.captureMonth!=='2024-09'||c.captureDate!==null||c.publicationDate!==null||c.uploadDate!==null))fail('capture/publication/upload provenance changed');
  if(!Array.isArray(source.proposals)||source.proposals.length<1||source.proposals.length>32||new Set(source.proposals.map(p=>p.id)).size!==source.proposals.length)fail('bounded unique hypotheses required');
  const hypotheses=source.proposals.map(proposal=>{
    if(!proposal.id||proposal.identityConfirmed!==false||!proposal.selectionMode||!proposal.reason||!Array.isArray(proposal.pixels)||proposal.pixels.length!==cameras.length||proposal.pixels.filter(Boolean).length<3)fail('explicit unresolved identities and at least three observations required');
    for(const [i,pixel] of proposal.pixels.entries())if(pixel!==null&&(!Array.isArray(pixel)||pixel.length!==2||pixel.some((v,k)=>!Number.isFinite(v)||v<0||v>cameras[i].viewport[k])))fail('pixel outside its own native frame');
    const guided=proposal.selectionMode==='two-ray-guided-followup-not-blind';
    if(guided&&(!Array.isArray(proposal.guidedCameraIds)||!proposal.guidedCameraIds.length||proposal.guidedCameraIds.some(id=>!cameras.some(c=>c.id===id))))fail('guided selection provenance missing');
    let fit=null,rejection=null;
    try {fit=auditGroundControl(cameras,proposal.pixels,{maximumResidualMetres:source.maximumResidualMetres,maximumHeightSpreadMetres:source.maximumHeightSpreadMetres});}
    catch(error){if(!error.message.startsWith('Inconsistent control;'))throw error;rejection='horizontal-correspondence-rejected';}
    return {id:proposal.id,pixels:proposal.pixels,selectionMode:proposal.selectionMode,identityConfirmed:false,guidedSelection:guided,independentBlindCorrespondenceVerified:false,geometricallyIndependentOrigins:fit?.independentThirdRay??false,fit,rejection,levelGatePassed:fit?.status==='relative-consistency-only',semanticIdentityRejected:proposal.selectionMode==='initial-visual-rejected-after-close-inspection',reason:proposal.reason,acceptedGroundControl:false,groundHeightAssigned:null,polygonVertexCreated:false};
  });
  return {status:'four-origin-kerb-study-height-identity-and-closed-contour-open',hypotheses,observedTopology:topology,uniqueCameraOrigins:4,repeatInspectionFrames:source.inspectionFrames.length,closedMedianPolygon:null,uniformRaisedSlabCreated:false,sharedWalkDriveSurfaceImplemented:false,trafficStopLineClassified:false,sourceTranslatedOrAveraged:false,nativeOwnershipAssigned:false,runtimeActivationAllowed:false,currentAppearanceAccepted:false};
}

if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
  const sourceFile='docs/realism/liberia-median-ground-source.json',source=JSON.parse(fs.readFileSync(sourceFile)),sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  if(sha(source.parentSource)!==source.parentSourceSha256)throw Error('Median parent source changed');
  const frames=[];
  for(const frame of [...source.cameras,...source.inspectionFrames]){
    if(sha(frame.imageFile)!==frame.imageSha256||frame.frameMetadataSha256&&sha(frame.frameMetadataFile)!==frame.frameMetadataSha256)throw Error('Median source frame changed');
    const meta=JSON.parse(fs.readFileSync(frame.frameMetadataFile));
    frames.push({id:frame.id,pano:frame.pano,controlCamera:frame.controlCamera!==false,...reviewMedianFrame(frame,fs.readFileSync(frame.imageFile),meta)});
  }
  if(sha(source.captureHistory.imageFile)!==source.captureHistory.imageSha256)throw Error('Capture history proof changed');
  const historyFrame=captureDimensions(fs.readFileSync(source.captureHistory.imageFile));
  const result=reviewMedianGround(source),inputs=[sourceFile,source.parentSource,'scripts/realism/build-liberia-median-ground.mjs','scripts/city/panorama-ground.mjs','scripts/city/panorama-sightlines.mjs',...source.cameras.concat(source.inspectionFrames).flatMap(f=>[f.imageFile,f.frameMetadataFile]),source.captureHistory.imageFile];
  fs.writeFileSync('docs/realism/liberia-median-ground-review.json',JSON.stringify({schemaVersion:1,reviewed:source.reviewed,frames,historyFrame,...result,inputSha256:Object.fromEntries(inputs.map(p=>[p,sha(p)]))},null,2)+'\n');
  console.log(JSON.stringify({uniqueCameraOrigins:result.uniqueCameraOrigins,hypotheses:result.hypotheses.map(h=>({id:h.id,status:h.fit?.status??h.rejection,heightSpread:h.fit?.relativeHeightSpreadMetres,blindCorrespondence:h.independentBlindCorrespondenceVerified})),runtimeActivationAllowed:false}));
}
