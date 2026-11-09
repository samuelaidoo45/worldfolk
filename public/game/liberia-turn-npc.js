import {LIBERIA_ROAD_SECTION as profile} from './liberia-road-section-data.js';
import {LIBERIA_TURN_PREPARED as packet} from './liberia-turn-prepared-data.js';
import {turnRuntimeCompatible,turnRoadAt,turnMoveVehicle} from './liberia-turn-runtime.js';
import {bindRoadGuide,alignRoadGuide} from './road-guide-geometry.js';
import {baseMakeRoadPath,advanceRoad} from './traffic-routing.js';
import {localRoadSection} from './local-road-section.js';
import {distanceMetres,projectOnSegment,bearingTo} from './motion.js';
import {signalSpeedLimit,signalRoadSpeedLimit} from './traffic-signals.js';
const active=turnRuntimeCompatible();
const nativePath=baseMakeRoadPath(packet.route,0),total=[0];for(let i=1;i<packet.route.length;i++)total.push(total.at(-1)+distanceMetres(packet.route[i-1],packet.route[i]));
const width=kind=>kind==='secondary'?9:11;
function nativeCursor(npc){
 const end=npc.line[npc.index];let i=packet.route.findIndex((p,j)=>j>0&&distanceMetres(p,end)<.16);if(i<1)return null;
 const q=projectOnSegment(npc.position,packet.route[i-1],packet.route[i]);return total[i-1]+q.t*(total[i]-total[i-1]);
}
export function attachNpcTurn(npc){
 if(npc.referenceTurn)return true;
 if(!active||!npc.driving||npc.direction!==1||Number(npc.roadId)!==447600245||Number(npc.nextRoad?.roadId)!==515937845)return false;
 const cursor=nativeCursor(npc);if(cursor===null||cursor<packet.guide.start-12||cursor>=packet.guide.start)return false;
 const lane=Math.max(packet.laneRange[0],Math.min(packet.laneRange[1],npc.side/npc.width*11));
 const original=bindRoadGuide(baseMakeRoadPath(packet.route,lane),packet);
 if(distanceMetres(npc.position,original.at(cursor).position)>1.5)return false;
 npc.referenceTurn={basePath:original,path:alignRoadGuide(original,cursor,npc.position,3),cursor};npc.nextRoad=null;return true;
}
function restoreNativeState(npc,cursor,path){
 const native=nativePath.at(cursor);let road,start;
 if(cursor<packet.guide.nativeTurnStart){road={id:447600245,class:'secondary',coordinates:packet.route.slice(0,3)};start=0;}
 else if(cursor<packet.guide.nativeTurnEnd){road=packet.roads.find(r=>r.id===515937845);start=2;}
 else{road=packet.roads.find(r=>r.id===514875713);start=5;}
 npc.line=road.coordinates;npc.index=Math.max(1,Math.min(road.coordinates.length-1,native.segment-start+1));npc.direction=1;npc.roadId=road.id;npc.roadClass=road.class;npc.roadBaseWidth=width(road.class);npc.layer=0;npc.highway=false;
 const section=localRoadSection(road.id,native.position);npc.width=section?.width??npc.roadBaseWidth;npc.side=path.lane/11*npc.width;npc.roadOffset=section?.offset??0;npc.roadHeading=native.heading;
}
// Runs inside the real ambient tick, retaining shared signals, contact sweeps,
// traffic following, explicit pauses and checked return to ordinary native roads.
export function tickNpcTurn(npc,dt,now,physics,actors,signals){
 if(!npc.referenceTurn&&!attachNpcTurn(npc))return false;
 const state=npc.referenceTurn;if(now<npc.pauseUntil){npc.speed=0;return true;}
 const expected=state.path.at(state.cursor).position;
 if(distanceMetres(npc.position,expected)>.002){try{state.path=alignRoadGuide(state.basePath,state.cursor,npc.position);}catch{npc.speed=0;npc.referenceTurn=null;npc.referenceSection=null;npc.retired=true;return false;}}
 const limit=Math.min(8,npc.maxSpeed,signalRoadSpeedLimit(signals,npc.roadId),signalSpeedLimit(npc.position,npc.heading,signals,Date.now(),npc.roadId,npc.vehicle));
 if(!state.physics){state.physics=Object.create(physics);state.physics.moveVehicle=(a,b,h,k)=>turnMoveVehicle(physics,a,b,h,k,npc.roadId);}
 const result=advanceRoad(state.path,state.cursor,npc.speed,Math.min(.1,dt),state.physics,actors.filter(a=>a!==npc),npc.vehicle,limit,{now,roadAt:turnRoadAt});
 npc.moving=distanceMetres(npc.position,result.position)>.002;npc.position=result.position;npc.heading=result.heading;npc.speed=result.speed;state.cursor=result.distance;npc.blockedFor=result.blocked?(npc.blockedFor||0)+dt:0;
 // Intentional red-light/contact waiting is not a stalled-native-node timeout.
 npc.stalled=0;npc.progressAnchor=[...npc.position];restoreNativeState(npc,state.cursor,state.path);
 if(state.cursor>=packet.guide.end){npc.referenceTurn=null;npc.nextRoad=null;npc.turns=(npc.turns||0)+1;}
 return true;
}

function physicalNativePath(base){return{total:base.total,preferredLane:base.preferredLane,get lane(){return base.lane},set lane(v){base.lane=v},at(d,lane=base.lane){const p=base.at(d,lane),step=Math.min(.001,Math.max(0,base.total-d)),q=step?base.at(d+step,lane):p;return{...p,heading:step?bearingTo(p.position,q.position):p.heading,metresPerCursor:step?distanceMetres(p.position,q.position)/step:1,referenceCursorPhysical:true};}};}
export function tickNpcSection(npc,dt,now,physics,actors,signals){
 if(!active||!npc.driving||npc.referenceTurn||npc.direction!==1||Number(npc.roadId)!==profile.road.id||npc.index!==1)return false;
 const[a,b]=profile.nativeSegment,length=distanceMetres(a,b),end=profile.sections.at(-1).t*length+20;
 let state=npc.referenceSection;
 if(!state){const q=projectOnSegment(npc.position,a,b),cursor=q.t*length;if(cursor>=end||q.distance>8)return false;const base=physicalNativePath(baseMakeRoadPath(npc.line,npc.side/npc.width*11));if(distanceMetres(npc.position,base.at(cursor).position)>1.5)return false;state=npc.referenceSection={basePath:base,path:alignRoadGuide(base,cursor,npc.position),cursor,end};}
 if(now<npc.pauseUntil){npc.speed=0;return true;}
 if(distanceMetres(npc.position,state.path.at(state.cursor).position)>.002){try{state.path=alignRoadGuide(state.basePath,state.cursor,npc.position);}catch{npc.speed=0;npc.referenceTurn=null;npc.referenceSection=null;npc.retired=true;return false;}}
 if(!state.physics){state.physics=Object.create(physics);state.physics.moveVehicle=(from,to,h,k)=>turnMoveVehicle(physics,from,to,h,k,npc.roadId);}
 const limit=Math.min(8,npc.maxSpeed,signalRoadSpeedLimit(signals,npc.roadId),signalSpeedLimit(npc.position,npc.heading,signals,Date.now(),npc.roadId,npc.vehicle)),result=advanceRoad(state.path,state.cursor,npc.speed,Math.min(.1,dt),state.physics,actors.filter(a=>a!==npc),npc.vehicle,limit,{now,roadAt:turnRoadAt});
 npc.moving=distanceMetres(npc.position,result.position)>.002;npc.position=result.position;npc.heading=result.heading;npc.speed=result.speed;state.cursor=result.distance;npc.blockedFor=result.blocked?(npc.blockedFor||0)+dt:0;npc.stalled=0;npc.progressAnchor=[...npc.position];
 const native=a.map((v,k)=>v+(b[k]-v)*Math.min(1,state.cursor/length)),section=localRoadSection(npc.roadId,native);npc.width=section?.width??npc.roadBaseWidth;npc.side=state.path.lane/11*npc.width;npc.roadOffset=section?.offset??0;
 if(state.cursor>=state.end)npc.referenceSection=null;
 return true;
}
