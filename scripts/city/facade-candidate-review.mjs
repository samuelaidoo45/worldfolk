import assert from 'node:assert/strict';
import {fitPanoramaControl} from './panorama-sightlines.mjs';
import {geometryHash} from './civic-frontage-survey.mjs';
import {projectOnSegment} from '../../public/game/motion.js';

// Diagnostic only. Repeated windows and low residuals cannot grant a facade binding.
export function reviewNativeFacadeCandidate({source,cameras,site}){
 assert.equal(source.nativeBuildingContextId,site.sourceId);
 assert.equal(geometryHash({type:'Polygon',coordinates:site.rings}),source.nativeGeometrySha256);
 assert.equal(source.maximumRelativeResidualMetres,.2);
 for(const key of ['runtimeActivated','facadeConstructed','dimensionsMeasured','currentAppearanceAccepted','wholePropertyAccepted','sourceGeometryShifted'])assert.equal(source[key],false,'Diagnostic cannot activate construction');
 const edge=site.rings[0].slice(source.nativeFaceIndex,source.nativeFaceIndex+2);assert.equal(edge.length,2);
 const controls=source.controls.map(control=>{
  try{
   const fit=fitPanoramaControl(cameras,control.pixelsX,{maximumResidualMetres:source.maximumRelativeResidualMetres});
   const native=projectOnSegment(fit.position,...edge);
   return{...control,status:'held-no-native-facade-binding',relativeFit:fit,nativePlaneOffsetMetres:native.distance,nativeFraction:native.t,accepted:false,reason:control.reason+' Relative consistency is not absolute position/identity; retain the original native plane and do not project/translate the observation to force a window.'};
  }catch(error){
   if(!/Inconsistent control|weakly conditioned sightlines/.test(error.message))throw error;
   return{...control,status:'rejected-'+(error.message.includes('Inconsistent')?'inconsistent-rays':'weak-ray-geometry'),accepted:false,diagnostic:error.message};
  }
 });
 return{schemaVersion:1,id:source.id,reviewed:source.reviewed,status:'all-candidate-window-bindings-held-or-rejected',nativeBuildingContextId:site.sourceId,nativeGeometrySha256:source.nativeGeometrySha256,controls,sourceIds:[],nativeOwnersAdded:false,runtimeActivated:false,facadeConstructed:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,geometryCreated:false};
}
