import {turnReferenceVehicleClear,turnMoveVehicle} from './liberia-turn-runtime.js';
import {attachLiberiaRoute} from './liberia-turn-route.js';
import {localRoadRouteOffset} from './local-road-section.js';
import {sameRoadLevel,ROAD_PROFILES} from './road-elevation.js';
import {mallRoundaboutLimit} from './mall-roundabout-data.js';
import {vehicleSpec} from './vehicle-catalog.js';
import {driveWithContacts,bodyContact} from './vehicle-contacts.js';
import {distanceMetres,bearingTo,offsetMetres,projectOnSegment} from './motion.js';
export const angleDifference=(a,b)=>Math.abs(((a-b+540)%360)-180);
// Forward corridor plus braking distance: cars in the opposite lane do not stop us.
export function trafficSpeed(position,heading,speed,maximum,actors,id='',body=null){
 let allowed=Math.min(maximum,mallRoundaboutLimit(position,heading,actors,id));
 for(const other of actors){if(other.id===id)continue;const d=distanceMetres(position,other.position),a=(bearingTo(position,other.position)-heading)*Math.PI/180,forward=d*Math.cos(a),side=Math.abs(d*Math.sin(a));
  const clearance=other.driving?(Math.max(6,vehicleSpec(other.vehicle).length/2+4)):3;
  if(forward<=0||side>(other.driving?2.15:1.5)||forward>Math.max(16,speed*2+12))continue;
  if(!sameRoadLevel(body||{position,heading,driving:true},other))continue;
  const gap=Math.max(0,forward-clearance),following=other.driving&&angleDifference(heading,other.heading)<45?Math.max(0,other.speed||0):0;
  allowed=Math.min(allowed,Math.sqrt(following*following+2*3*gap),gap<.4?0:gap/1.1);
 }
 return Math.max(0,allowed);
}
function knownRoadLayerJoin(npc,road,endpoint){return ROAD_PROFILES.some(r=>String(r.id)===String(npc.roadId))&&ROAD_PROFILES.some(r=>String(r.id)===String(road.roadId))&&[road.line[0],road.line.at(-1)].some(p=>distanceMetres(p,endpoint)<.2);}
// Connect to real road vertices, including a T junction that meets another line mid-segment.
export function roadContinuation(npc,roads){
 const endpoint=npc.line[npc.index],candidates=[];
 for(const road of roads){if(road.walkOnly||road.layer!==(npc.layer||0)&&!knownRoadLayerJoin(npc,road,endpoint)||(['bicycle','tricycle'].includes(npc.vehicle)&&road.highway)||(['truck','minibus','bus'].includes(npc.vehicle)&&road.width<vehicleSpec(npc.vehicle).width*2+1))continue;
  for(let i=0;i<road.line.length-1;i++){
   const projection=projectOnSegment(endpoint,road.line[i],road.line[i+1]);if(projection.distance>2)continue;
   for(const direction of [1,-1]){if(road.oneway===1&&direction<0||road.oneway===-1&&direction>0)continue;
    const index=direction===1?i+1:i,target=road.line[index];if(distanceMetres(endpoint,target)<2)continue;
    const heading=bearingTo(endpoint,target),turn=angleDifference(npc.heading,heading);if(turn>130)continue;
    const key=`${target.join(',')}:${direction}`;if(candidates.some(c=>c.key===key))continue;
    candidates.push({key,...road,index,direction,turn});
   }
  }
 }
 candidates.sort((a,b)=>a.turn-b.turn);
 // Stable variation at intersections without reversing or changing lanes at random.
 return candidates.length?{...candidates[(Number(npc.id.replace(/\D/g,''))+ (npc.turns||0))%candidates.length],choices:candidates.length}:null;
}
export function vehiclesOverlap(a,heading,b,otherHeading=heading,kind='car',otherKind='car'){
 return !!bodyContact({position:a,heading,driving:true,vehicle:kind},{position:b,heading:otherHeading,driving:true,vehicle:otherKind});
}
export function baseMakeRoadPath(coordinates,lane=0){
 const preferredLane=lane;
 const normals=coordinates.map((p,i)=>{const before=bearingTo(coordinates[Math.max(0,i-1)],p),after=bearingTo(p,coordinates[Math.min(coordinates.length-1,i+1)]),a=(i===0?after:before)*Math.PI/180,b=(i===coordinates.length-1?before:after)*Math.PI/180,x=Math.cos(a)+Math.cos(b),y=-Math.sin(a)-Math.sin(b),length=Math.hypot(x,y)||1;return [x/length,y/length]});
 const lengths=coordinates.slice(1).map((p,i)=>distanceMetres(coordinates[i],p)),total=lengths.reduce((a,b)=>a+b,0);
 function at(distance,offset=lane){let left=Math.max(0,Math.min(total,distance));for(let i=0;i<lengths.length;i++){if(left<=lengths[i]||i===lengths.length-1){const t=lengths[i]?left/lengths[i]:0,a=coordinates[i],b=coordinates[i+1],base=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],normal=[normals[i][0]*(1-t)+normals[i+1][0]*t,normals[i][1]*(1-t)+normals[i+1][1]*t];const nativeHeading=bearingTo(a,b),section=localRoadRouteOffset(base,nativeHeading,offset),laneOffset=section?.offset??offset;return {position:offsetMetres(base,normal[0]*laneOffset,normal[1]*laneOffset),heading:section?(nativeHeading+section.headingDelta+360)%360:nativeHeading,segment:i,remaining:lengths[i]-left}}left-=lengths[i]}return {position:coordinates[0],heading:0,segment:0,remaining:0}}
 return {total,at,preferredLane,get lane(){return lane},set lane(value){lane=value}};
}
export function makeRoadPath(coordinates,lane=0){return attachLiberiaRoute(baseMakeRoadPath(coordinates,lane),coordinates,lane);}
// Temporary passing stays inside the mapped carriageway. An absent/unknown road
// corridor permits easing toward the centre only, never into unverified space.
function routeLaneClear(path,distance,lane,physics,actors,kind,recovery){
 const current=path.at(distance),next=path.at(distance,lane),spec=vehicleSpec(kind);
 if(lane<0){
  const road=recovery?.roadAt?.(next.position);
  if(!road?.onRoad||road.distance+spec.width/2+.15>road.width/2)return false;
  const roadHeading=bearingTo(road.a,road.b);
  if(Math.min(angleDifference(next.heading,roadHeading),angleDifference(next.heading,roadHeading+180))>35)return false;
 }
 if(next.preparedReferenceGuide&&!turnReferenceVehicleClear(next,kind))return false;
 if(physics.moveVehicle(current.position,next.position,current.heading,kind).blocked)return false;
 const body={position:next.position,heading:next.heading,driving:true,vehicle:kind};
 for(const actor of actors){
  if(bodyContact(body,actor))return false;
  // Do not pull into an approaching vehicle's lane, even before contact. This
  // is a bounded local yield, not permission to push oncoming traffic aside.
  if(lane<0&&lane<path.lane&&actor.driving&&angleDifference(next.heading,actor.heading)>100){
   const d=distanceMetres(next.position,actor.position),a=(bearingTo(next.position,actor.position)-next.heading)*Math.PI/180;
   if(d*Math.cos(a)>-spec.length&&d*Math.cos(a)<40&&Math.abs(d*Math.sin(a))<(spec.width+vehicleSpec(actor.vehicle).width)/2+.4&&sameRoadLevel(body,actor))return false;
  }
 }
 return true;
}
function routeLaneAheadClear(path,distance,physics,actors,kind){
 const end=Math.min(path.total,distance+12);let checked=distance,previous=path.at(checked,path.preferredLane);
 if(physics.vehicleCollision?.(previous.position,previous.heading,kind))return false;
 // At most 32 short sweeps, and never a diagonal across a native route corner.
 for(let i=0;i<32&&checked<end;i++){
  const step=Math.min(2,previous.remaining>1e-6?previous.remaining+1e-7:.000001,end-checked),next=path.at(checked+step,path.preferredLane);
  if(physics.moveVehicle(previous.position,next.position,next.heading,kind).blocked||actors.some(a=>bodyContact({position:next.position,heading:next.heading,driving:true,vehicle:kind},a)))return false;
  checked+=step;previous=next;
 }
 return checked>=end;
}
// Never sweep a diagonal across a corner, even after a slow frame.
export function advanceRoad(path,distance,speed,dt,physics,actors=[],kind='bus',speedLimit=Infinity,recovery=null){
 path.recoveryClock=(path.recoveryClock||0)+dt;
 if(recovery&&physics&&path.lane<path.preferredLane-1e-6){
  if(path.recoveryClock>=(path.nextLaneReview||0)){
   path.nextLaneReview=path.recoveryClock+.5;
   path.laneReturnClear=routeLaneAheadClear(path,distance,physics,actors,kind);
  }
  if(path.laneReturnClear){
   const lane=Math.min(path.preferredLane,path.lane+.8*dt);
   if(routeLaneClear(path,distance,lane,physics,actors,kind,recovery))path.lane=lane;
   else path.laneReturnClear=false;
  }
 }
 let current=path.at(distance),allowed=Math.min(speedLimit,trafficSpeed(current.position,current.heading,speed,22,actors)),ahead=path.at(distance+Math.max(8,speed*2));
 if(path.lane<0)allowed=Math.min(allowed,6);
 path.waiting=recovery&&speed<.4&&allowed<.4&&speedLimit>0?(path.waiting||0)+dt:(speedLimit<=0?0:Math.max(0,(path.waiting||0)-dt*.05));
 if(recovery&&path.waiting>2)allowed=Math.min(speedLimit,2.4,mallRoundaboutLimit(current.position,current.heading,actors));
 if(angleDifference(current.heading,ahead.heading)>25)allowed=Math.min(allowed,4);
 let nextSpeed=Math.max(0,speed+Math.max(-6*dt,Math.min(3.2*dt,allowed-speed))),left=nextSpeed*dt,blocked=false;
 while(left>1e-7&&distance<path.total){current=path.at(distance);const scale=current.metresPerCursor??1;if(!Number.isFinite(scale)||scale<.2||scale>3)throw Error('Invalid reference cursor scale');let step=Math.min(left/scale,.25/scale,current.remaining>1e-6?current.remaining+.000001:.25/scale,path.total-distance),next=path.at(distance+step),consumed=step*scale;
  if(current.referenceCursorPhysical||current.preparedReferenceGuide){
   const budget=Math.min(left,.25);consumed=distanceMetres(current.position,next.position);
   if(consumed>budget){let low=0,high=step;for(let i=0;i<16;i++){const mid=(low+high)/2,point=path.at(distance+mid);if(distanceMetres(current.position,point.position)<=budget)low=mid;else high=mid;}step=low;next=path.at(distance+step);consumed=distanceMetres(current.position,next.position);}
  }
  if(current.preparedReferenceGuide&&!turnReferenceVehicleClear(next,kind)||physics&&physics.moveVehicle(current.position,next.position,next.heading,kind).blocked){
   // Narrow streets sometimes have a footprint close to the lane edge. Ease inward,
   // checking the complete lateral movement; never jump through the obstruction.
   const minimum=recovery?-Math.min(1.6,Math.max(0,path.preferredLane)):0;
   const lane=Math.max(minimum,path.lane-.8*dt);
   if(lane<path.lane&&routeLaneClear(path,distance,lane,physics,actors,kind,recovery))path.lane=lane;
   path.laneReturnClear=false;
   blocked=true;nextSpeed=0;break;
  }
  if(recovery){const r=next.heading*Math.PI/180,contact=driveWithContacts(current.position,next.position,{driving:true,vehicle:kind,heading:next.heading},[Math.sin(r)*nextSpeed,Math.cos(r)*nextSpeed],actors,physics,recovery.now||performance.now());if(contact.blocked){blocked=true;nextSpeed=0;break}}
  else if(actors.some(a=>a.driving&&vehiclesOverlap(next.position,next.heading,a.position,a.heading,kind,a.vehicle)&&distanceMetres(next.position,a.position)<distanceMetres(current.position,a.position))){blocked=true;nextSpeed=0;break}
  distance+=step;left-=consumed;
 }
 return {distance,speed:nextSpeed,blocked, ...path.at(distance)};
}

// A stopped driver searches for a clear lane beside the obstruction. Every small
// movement is swept against buildings and cars, so recovery cannot tunnel through them.
export function recoverTraffic(npc,dt,physics,actors){
 const heading=npc.roadHeading??npc.heading,r=heading*Math.PI/180,side=npc.side||0;
 const limit=Math.max(1.2,(npc.width||7)/2-1.05);
 const offsets=[npc.recoverySide??(npc.retired?limit+2.4:side>=0?-limit:limit)];
 for(const goal of offsets){
  const change=goal-side;if(Math.abs(change)<.12)continue;
  const step=Math.sign(change)*Math.min(Math.abs(change),dt*1.2);
  const target=offsetMetres(npc.position,Math.cos(r)*step,-Math.sin(r)*step);
  const resolved=turnMoveVehicle(physics,npc.position,target,heading,npc.vehicle,npc.roadId);
  if(resolved.blocked||distanceMetres(npc.position,resolved.position)<.001)continue;
  if(actors.some(a=>a.id!==npc.id&&(a.driving?vehiclesOverlap(resolved.position,heading,a.position,a.heading,npc.vehicle,a.vehicle):distanceMetres(resolved.position,a.position)<1.7)))continue;
  return {position:resolved.position,side:side+step,goal};
 }
 return null;
}

// Remove existing penetration with small, checked steps, including vehicles that
// were pushed into a queue. This never relocates a car through a wall or another car.
export function separateTraffic(actors,physics,dt,player=null){
 let moved=0;const travelled=new Map(),budget=Math.max(0,Math.min(dt,.1))*1.4;
 for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++){
  const a=actors[i],b=actors[j];if(a.cleared||b.cleared||distanceMetres(a.position,b.position)>9)continue;
  const contact=bodyContact(a,b);if(!contact)continue;
  for(const [car,sign] of [[a,-1],[b,1]]){
   const step=Math.min(contact.depth/2+.01,budget-(travelled.get(car)||0));if(step<=0)continue;
   const target=offsetMetres(car.position,contact.normal[0]*step*sign,contact.normal[1]*step*sign);
   const result=turnMoveVehicle(physics,car.position,target,car.heading,car.vehicle,car.roadId);if(result.blocked)continue;
   const next={...car,position:result.position};
   if([...actors,...(player?[player]:[])].some(other=>{if(other===car||other===a||other===b||other.cleared)return false;const after=bodyContact(next,other);if(!after)return false;const before=bodyContact(car,other);return !before||after.depth>before.depth+1e-7}))continue;
   const before=bodyContact(car,car===a?b:a),after=bodyContact(next,car===a?b:a);if(after&&before&&after.depth>=before.depth)continue;
   travelled.set(car,(travelled.get(car)||0)+distanceMetres(car.position,result.position));car.position=result.position;car.speed=0;car.moving=true;moved++;
  }
 }
 return moved;
}
