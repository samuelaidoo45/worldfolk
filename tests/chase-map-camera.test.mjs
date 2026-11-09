import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {chaseCamera} from '../public/game/chase-camera.js';
import {chaseMapCamera,GAME_CAMERA_MAX_ZOOM} from '../public/game/chase-map-camera.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {distanceMetres} from '../public/game/motion.js';

// Exercise the installed MapLibre 5.6 transform, without a browser/GPU, rather
// than asserting on mocked jumpTo arguments. Its version matches our vendor.
const result=await build({stdin:{contents:`export {Camera} from 'maplibre-gl/src/ui/camera.ts';export {MercatorTransform} from 'maplibre-gl/src/geo/projection/mercator_transform.ts';export {LngLat} from 'maplibre-gl/src/geo/lng_lat.ts';export {CanonicalTileID} from 'maplibre-gl/src/source/tile_id.ts';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',write:false,logLevel:'silent'});
const {Camera,MercatorTransform,LngLat,CanonicalTileID}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
function fixture(width,height,fov=58,maxZoom=GAME_CAMERA_MAX_ZOOM){
 const transform=new MercatorTransform(10,maxZoom,0,85,false);transform.resize(width,height);transform.setFov(fov);
 const map={calculateCameraOptionsFromTo:(...args)=>Camera.prototype.calculateCameraOptionsFromTo.call({transform},...args)};
 function apply(options){
  // Background rendering also constructs a canonical ID at the view zoom.
  new CanonicalTileID(Math.floor(options.zoom),0,0);
  transform.setCenter(new LngLat(options.center.lng,options.center.lat));transform.setElevation(options.elevation);
  transform.setBearing(options.bearing);transform.setPitch(options.pitch);transform.setZoom(options.zoom);
  const eye=transform.getCameraLngLat();return {position:[eye.lng,eye.lat],altitude:transform.getCameraAltitude()};
 }
 return {map,apply};
}
const position=[-.19257310,5.55054325];
test('stadium fence cannot push the rendered eye behind its collision-limited pose',()=>{
 const physics=createBuildingPhysics({queryRenderedFeatures:()=>[],querySourceFeatures:()=>[],getSource:()=>true,project:()=>({x:0,y:0}),isSourceLoaded:()=>true});physics.refresh(position,true);
 const pose=chaseCamera({position,heading:300,physics});assert.ok(pose.distance<1.5);
 assert.equal(physics.collision(pose.from,.3,pose.altitude),null);
 const old=fixture(1728,958,58,24),original=old.map.calculateCameraOptionsFromTo(pose.from,pose.altitude,pose.to,pose.targetAltitude);
 const displaced=old.apply({...original,zoom:Math.min(24,original.zoom)});
 assert.ok(distanceMetres(displaced.position,pose.from)>1);
 assert.ok(physics.collision(displaced.position,.3,displaced.altitude),'reproduces the old wall intersection');
 for(const [w,h] of [[1728,958],[390,844],[844,390],[3840,2160]]){
  const f=fixture(w,h),actual=f.apply(chaseMapCamera(f.map,pose));
  assert.ok(distanceMetres(actual.position,pose.from)<.001);
  assert.ok(Math.abs(actual.altitude-pose.altitude)<.001);
  assert.equal(physics.collision(actual.position,.3,actual.altitude),null);
 }
});
test('all chase modes and look pitch retain the same eye, including close walls and elevated roads',()=>{
 for(const mode of ['street','third','first','overview'])for(const driving of [false,true])for(const heading of [0,90,265,330])for(const pitchOffset of [-18,0,3]){
  const pose=chaseCamera({position,heading,driving,street:mode==='street',cabin:mode==='first',scenic:mode==='overview',physics:{collision:p=>distanceMetres(position,p)>1.6}});
  const f=fixture(1728,958,mode==='first'?64:58),options={elevation:8,bounce:.2,pitchOffset};
  const camera=chaseMapCamera(f.map,pose,options),actual=f.apply(camera);
  assert.ok(camera.zoom<GAME_CAMERA_MAX_ZOOM);
  assert.ok(distanceMetres(actual.position,pose.from)<.001,`${mode} horizontal eye`);
  assert.ok(Math.abs(actual.altitude-(pose.altitude+8+.2*.16))<.001,`${mode} eye height`);
  assert.ok(camera.pitch<=85&&camera.pitch>=44.99);
 }
});
