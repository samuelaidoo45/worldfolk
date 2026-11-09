import {distanceMetres} from './motion.js';

// MapLibre's canonical tile IDs support zoom <= 25, including the background
// pass. Keep the eye fixed when a close chase pose would exceed that limit.
export const GAME_CAMERA_MAX_ZOOM=25;

export function chaseMapCamera(map,pose,{elevation=0,bounce=0,pitchOffset=0}={}){
 const eyeAltitude=pose.altitude+elevation+bounce*.16;
 let target=pose.to,targetAltitude=pose.targetAltitude+elevation;
 let camera=map.calculateCameraOptionsFromTo(pose.from,eyeAltitude,target,targetAltitude);
 const pitch=Math.max(45,Math.min(84.9999,camera.pitch+pitchOffset));
 if(Math.abs(pitch-camera.pitch)>.00001){
  // Change the look target, never the collision-tested eye. Changing pitch on
  // jumpTo rotates around the map centre and silently relocates the eye.
  const horizontal=distanceMetres(pose.from,pose.to);
  targetAltitude=eyeAltitude-horizontal/Math.tan(pitch*Math.PI/180);
  camera=map.calculateCameraOptionsFromTo(pose.from,eyeAltitude,target,targetAltitude);
 }
 if(camera.zoom>GAME_CAMERA_MAX_ZOOM-.01){
  // Extend the same sight line: this changes the map's look-at centre, not the
  // eye, framing or field of view. Post-clamping zoom instead moves the eye.
  const scale=2**(camera.zoom-GAME_CAMERA_MAX_ZOOM+.01);
  target=pose.from.map((v,i)=>v+(target[i]-v)*scale);
  targetAltitude=eyeAltitude+(targetAltitude-eyeAltitude)*scale;
  camera=map.calculateCameraOptionsFromTo(pose.from,eyeAltitude,target,targetAltitude);
 }
 return camera;
}
