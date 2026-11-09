import {vehicleSpec} from './vehicle-catalog.js';
import {LIBERIA_ROAD_SECTION as profile} from './liberia-road-section-data.js';
import {LIBERIA_TURN_PREPARED as packet} from './liberia-turn-prepared-data.js';
import {LIBERIA_TURN_RUNTIME as data} from './liberia-turn-runtime-data.js';
import {ACTIVE_MAP_RELEASE} from './map-release.js';
import {projectOnSegment,bearingTo,offsetMetres} from './motion.js';
import {roadGuideSignature} from './road-guide-geometry.js';
export const turnRuntimeCompatible=(release=ACTIVE_MAP_RELEASE)=>data.active===true&&release.id===packet.mapRelease.id&&release.sourceSha256===packet.mapRelease.sourceSha256&&roadGuideSignature(packet.guide)===data.guideSignature&&roadGuideSignature(packet.features)===data.presentationSignature&&roadGuideSignature({route:packet.route,roads:packet.roads,exteriorRing:packet.exteriorRing})===data.routeSignature&&JSON.stringify(profile.sections)===data.sectionSignature;
const active=turnRuntimeCompatible();
export const TURN_ROAD_IDS=Object.freeze(active?packet.roads.map(r=>String(r.id)):[]);
export const TURN_QUERY_IDS=Object.freeze(active?data.nativeRoads.map(r=>String(r.id)):[]);
export const turnNativeRoads=()=>active?data.nativeRoads:[];
export const turnMapFeatures=(ids=TURN_ROAD_IDS)=>{if(!active)return null;const wanted=new Set(ids.map(String));return packet.features.filter(f=>wanted.has(String(f.properties.sourceId))&&!(f.properties.roadMarking&&data.suppressedPaintSourceIds.includes(Number(f.properties.sourceId))));};
const contains=(p,ring)=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;};
const inPolygon=(p,rings)=>contains(p,rings[0])&&!rings.slice(1).some(r=>contains(p,r));
const bounds=ring=>[Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))];
const polygons=(active?data.asphalt:[]).map(rings=>({rings,bounds:bounds(rings[0])}));
const nearby=(p,b,r=0)=>{const dy=r/111320,dx=dy/Math.cos(p[1]*Math.PI/180);return p[0]>=b[0]-dx&&p[0]<=b[2]+dx&&p[1]>=b[1]-dy&&p[1]<=b[3]+dy;};
export function turnRoadIntrusion(position,radius=.4){
 let depth=0;for(const poly of polygons){if(!nearby(position,poly.bounds,radius))continue;let edge=Infinity;for(const ring of poly.rings)for(let i=1;i<ring.length;i++)edge=Math.min(edge,projectOnSegment(position,ring[i-1],ring[i]).distance);const inside=inPolygon(position,poly.rings);depth=Math.max(depth,inside?radius+edge:Math.max(0,radius-edge));}return depth;
}
export function inTurnExclusion(position){return active&&(contains(position,packet.exteriorRing)||contains(position,data.capRing));}
export function turnRoadAt(position){
 if(!polygons.some(p=>nearby(position,p.bounds)&&inPolygon(position,p.rings)))return inTurnExclusion(position)?{kind:'off-road',onRoad:false,highway:false,referenceRoadExclusion:true}:null;
 let best=null;for(const road of data.nativeRoads)for(let i=1;i<road.coordinates.length;i++){const a=road.coordinates[i-1],b=road.coordinates[i],q=projectOnSegment(position,a,b);if(best&&q.distance>=best.distance)continue;best={...q,a,b,roadId:road.id,name:road.name||'',kind:road.class,width:road.class==='secondary'?9:11,heading:bearingTo(a,b)};}
 return{...best,onRoad:true,highway:false,referenceRoadSurface:true};
}

export function turnVehicleClear(position,heading,kind){
 if(!active)return true;
 const spec=vehicleSpec(kind),angle=heading*Math.PI/180;
 const project=q=>{const east=(q[0]-position[0])*111320*Math.cos(position[1]*Math.PI/180),north=(q[1]-position[1])*111320;return[east*Math.sin(angle)+north*Math.cos(angle),east*Math.cos(angle)-north*Math.sin(angle)];};
 const corners=[-spec.length/2,spec.length/2].flatMap(f=>[-spec.width/2,spec.width/2].map(side=>offsetMetres(position,Math.sin(angle)*f+Math.cos(angle)*side,Math.cos(angle)*f-Math.sin(angle)*side)));
 if(!corners.every(point=>polygons.some(poly=>nearby(point,poly.bounds)&&inPolygon(point,poly.rings))))return false;
 // Corners alone miss concave edges and small holes inside a long vehicle.
 // Test the at-most-256 compiled boundary edges against the open rectangle;
 // this is a bounded Boolean segment test, not gameplay polygon clipping.
 const limits=[spec.length/2-.00001,spec.width/2-.00001];
 for(const poly of polygons)for(const ring of poly.rings)for(let i=1;i<ring.length;i++){
  const a=project(ring[i-1]),b=project(ring[i]);let low=0,high=1;
  for(let k=0;k<2;k++){const delta=b[k]-a[k];if(Math.abs(delta)<1e-12){if(Math.abs(a[k])>=limits[k]){low=2;break;}}else{let x=(-limits[k]-a[k])/delta,y=(limits[k]-a[k])/delta;if(x>y)[x,y]=[y,x];low=Math.max(low,x);high=Math.min(high,y);}}
  if(low<high-1e-8&&low<1&&high>0)return false;
 }
 return true;
}
// Only automated road-following uses this horizontal envelope. It creates no
// physical kerb/collider and does not restrict a player's manual driving.
export function turnMoveVehicle(physics,from,to,heading,kind,roadId){
 if(TURN_QUERY_IDS.includes(String(roadId))&&!turnVehicleClear(to,heading,kind))return{position:from,blocked:true,referenceRoadBoundary:true};
 return physics.moveVehicle(from,to,heading,kind,roadId);
}

export const turnReferenceVehicleClear=(pose,kind)=>pose.referenceGuideId!==packet.id||turnVehicleClear(pose.position,pose.heading,kind);
