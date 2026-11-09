import {TURN_QUERY_IDS,turnRoadIntrusion} from './liberia-turn-runtime.js';
import {localRoadSection,offsetRoadCentre} from './local-road-section.js';
import {roadHeight} from './road-elevation.js';
import {projectOnSegment,distanceMetres} from './motion.js';
import {moveOnPrecinct} from './precinct-navigation.js';
// Keep the whole pedestrian footprint outside every nearby vehicle carriageway,
// including cross streets. Existing road overlaps may move toward safety.
export function roadIntrusion(position,roads,radius=.4){
 let depth=roads.some(r=>TURN_QUERY_IDS.includes(String(r.roadId)))?turnRoadIntrusion(position,radius):0;const scale=111320*Math.cos(position[1]*Math.PI/180);
 for(const road of roads){if(TURN_QUERY_IDS.includes(String(road.roadId)))continue;if(road.walkOnly||['path','pedestrian','steps','cycleway'].includes(road.roadClass))continue;
  const reach=road.width/2+radius;if(reach<=depth)continue;
  const dx=reach/scale,dy=reach/111320,west=position[0]-dx,east=position[0]+dx,south=position[1]-dy,north=position[1]+dy;
  for(let i=1;i<road.line.length;i++){
   const a=road.line[i-1],b=road.line[i];
   // Reject only segments wholly outside the pedestrian's carriageway buffer.
   // Crossing/long segments still receive the exact distance and bridge test.
   if(a[0]<west&&b[0]<west||a[0]>east&&b[0]>east||a[1]<south&&b[1]<south||a[1]>north&&b[1]>north)continue;
   const q=projectOnSegment(position,a,b),section=localRoadSection(road.roadId,q.position),localReach=section?section.width/2+radius:reach;
   if(section)q.distance=distanceMetres(position,offsetRoadCentre(q.position,a,b,section.offset));if(localReach-q.distance<=depth)continue;
   const heading=Math.atan2(b[0]-a[0],b[1]-a[1])*180/Math.PI;if(roadHeight(q.position,heading,road.roadId??null)>2.2)continue;
   depth=localReach-q.distance;
  }
 }return depth;
}
export function sidewalkMove(from,to,physics,roads,elevation=0){
 // Resolve each footstep against the same floors as players/server validation.
 // Keep the existing NPC radius and reject carriageway entry on slide attempts too.
 const entersRoad=(a,b)=>{const old=roadIntrusion(a,roads),next=roadIntrusion(b,roads);return next>1e-5&&(old<=1e-5||next>=old-1e-7)};
 const result=moveOnPrecinct(from,to,elevation,(a,b,y)=>{
  if(entersRoad(a,b))return {position:a,blocked:true,rejected:true};
  const moved=physics.move(a,b,.42,y);
  return moved.blocked&&distanceMetres(moved.position,b)>1e-7?{position:a,blocked:true,rejected:true}:moved;
 },.42),length=distanceMetres(from,result.position),steps=Math.max(1,Math.ceil(length/.25));let previous=roadIntrusion(from,roads);
 for(let i=1;i<=steps;i++){const t=i/steps,p=from.map((v,j)=>v+(result.position[j]-v)*t),next=roadIntrusion(p,roads);
  if(next>1e-5&&(previous<=1e-5||next>=previous-1e-7))return {position:from,elevation,blocked:true};previous=next;
 }return result;
}
export function reversePedestrian(npc){npc.direction*=-1;npc.side*=-1;npc.index=Math.max(0,Math.min(npc.line.length-1,npc.index+npc.direction));}
