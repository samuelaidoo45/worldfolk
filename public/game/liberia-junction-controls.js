import {LIBERIA_JUNCTION as data} from './liberia-junction-controls-data.js';
import {ACTIVE_MAP_RELEASE} from './map-release.js';
import {distanceMetres} from './motion.js';
export const liberiaControlsCompatible=(release=ACTIVE_MAP_RELEASE)=>release.id===data.mapRelease.id&&release.sourceSha256===data.mapRelease.sourceSha256;
export const liberiaControlRoads=(release=ACTIVE_MAP_RELEASE)=>liberiaControlsCompatible(release)?data.roads:[];
const controls=Object.freeze(data.controls.map(c=>Object.freeze({...c,roadIds:Object.freeze([...c.roadIds])})));
export function liberiaSignalControls(features,position,release=ACTIVE_MAP_RELEASE){
 if(!liberiaControlsCompatible(release)||distanceMetres(position,data.centre)>240)return [];
 const available=new Set();
 for(const feature of features){const road=data.roads.find(r=>String(r.id)===String(feature.id)),p=feature.properties||{};if(!road||Number(p.layer||0)!==0||!['none',undefined].includes(p.structure)||![true,1,'true','yes','1'].includes(p.oneway)||feature.geometry?.type!=='LineString'||JSON.stringify(feature.geometry.coordinates)!==JSON.stringify(road.coordinates))continue;available.add(String(road.id));}
 if(data.controls.some(c=>!available.has(String(c.approachRoadId))))return [];
 return controls;
}
// The radius reserves the existing generic density slot. It is not a kerb or
// admission boundary; no visible pole is manufactured from a topological node.
export function inferredLiberiaSignal(signal){
 const point=signal.junction?.split(',').map(Number);
 return point?.length===2&&point.every(Number.isFinite)&&distanceMetres(point,data.centre)<data.suppressionRadiusMetres;
}
export function combineJunctionSignals(features,position,generic,release=ACTIVE_MAP_RELEASE){
 const mapped=liberiaSignalControls(features,position,release),visible=mapped.length?generic.filter(s=>!inferredLiberiaSignal(s)):generic;
 return{visible,controls:[...visible,...mapped],mapped};
}
