import {baseMakeRoadPath as makeRoadPath,advanceRoad} from './traffic-routing.js';
import {ACTIVE_MAP_RELEASE} from './map-release.js';
import {distanceMetres,bearingTo} from './motion.js';
// Optional prepared playback. This never edits routing coordinates, saved distance
// cursors or ground levels, and is not installed into the live road registry.
export function createReferenceRoadPath(packet,lane=1.6){
 if(packet.mapRelease?.id!==ACTIVE_MAP_RELEASE.id||packet.mapRelease?.sourceSha256!==ACTIVE_MAP_RELEASE.sourceSha256)throw Error('Reference guide map identity differs');
 const base=makeRoadPath(packet.route,lane),{start,end,stations}=packet.guide;let selectedLane=lane;
 if(stations.length<2||stations.length>256||start<0||end>base.total||stations.some((s,i)=>!Number.isFinite(s.cursor)||i&&s.cursor<=stations[i-1].cursor))throw Error('Invalid bounded reference guide');
 function at(distance,offset=selectedLane){
  if(offset<packet.laneRange[0]||offset>packet.laneRange[1])throw Error('Lane outside prepared guide range');
  if(distance<start||distance>=end-1e-8){const result=base.at(distance,offset);const delta=Math.min(.001,Math.max(0,base.total-distance)),scale=delta>1e-8?distanceMetres(result.position,base.at(distance+delta,offset).position)/delta:1;return{...result,remaining:distance<start?Math.min(result.remaining,start-distance):result.remaining,referenceCursorPhysical:true,metresPerCursor:scale};}
  const d=Math.max(start,Math.min(end,distance));let low=0,high=stations.length-1;while(high-low>1){const mid=(low+high)>>1;if(stations[mid].cursor<=d+1e-9)low=mid;else high=mid;}const i=Math.min(low,stations.length-2),a=stations[i],b=stations[i+1],u=Math.max(0,Math.min(1,(d-a.cursor)/(b.cursor-a.cursor))),point=s=>s.position.map((x,k)=>x+s.perLane[k]*offset),p=point(a),q=point(b),position=p.map((x,k)=>x+(q[k]-x)*u),heading=bearingTo(p,q),scale=distanceMetres(p,q)/(b.cursor-a.cursor);
  return{position,heading,segment:base.at(distance,offset).segment,remaining:Math.max(1e-7,Math.min(b.cursor-d,end-d)),metresPerCursor:scale,preparedReferenceGuide:true,referenceGuideId:packet.id};
 }
 return{total:base.total,at,preferredLane:lane,get lane(){return selectedLane},set lane(v){selectedLane=v}};
}
export function advanceReferenceRoad(path,distance,speed,dt,physics,actors=[],kind='bus',speedLimit=Infinity,recovery=null){
 if(!Number.isFinite(dt)||dt<0||dt>.1)throw Error('Bounded physical frame required');const before=path.at(distance).position,result=advanceRoad(path,distance,speed,dt,physics,actors,kind,speedLimit,recovery);return{...result,physicalDistance:distanceMetres(before,result.position),nativeDistanceCursor:true};
}
