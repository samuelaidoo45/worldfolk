import {turnRoadAt} from './liberia-turn-runtime.js';
import {inRoadExclusion} from './liberia-road-exclusion.js';
import {localRoadSection,offsetRoadCentre} from './local-road-section.js';
import {roadHeight,profiledRoadWidth} from './road-elevation.js';
import {roadFeatures} from './road-cache.js';
import {projectOnSegment,offsetMetres,distanceMetres,bearingTo} from './motion.js';
export const roadWidth=kind=>({motorway:16,trunk:14,primary:11,secondary:9,tertiary:8,service:5,pedestrian:4,path:2,steps:2}[kind]||7);
export const isHighway=kind=>kind==='motorway'||kind==='trunk';
export function sweptHit(previous,next,person,radius=1.4){return projectOnSegment(person,previous,next).distance<radius}
export const pedestrianDamage=(speed,highway=false)=>Math.min(100,Math.max(0,Math.round((speed-1.5)*(highway?8:6))));
export function createStreetSafety(map,physics){let roads=[],lastScan=-Infinity,lastFeatures=null,reach=0;
 function scan(){
  if(performance.now()-lastScan<1200)return;
  lastScan=performance.now();const features=roadFeatures(map);if(features===lastFeatures)return;
  lastFeatures=features;const seen=new Set(),next=[];let nextReach=0;
  for(const f of features){
   const kind=f.properties?.class;if(/rail|ferry/.test(kind)||f.properties?.structure==='tunnel')continue;
   // Authored width lookup is per native way, not per vertex/segment.
   const width=profiledRoadWidth(f.id,roadWidth(kind));nextReach=Math.max(nextReach,width/2+3);
   for(const line of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.type==='MultiLineString'?f.geometry.coordinates:[]){
    const key=JSON.stringify([line[0],line.at(-1)]);if(seen.has(key))continue;seen.add(key);
    for(let i=1;i<line.length;i++){
     const a=line[i-1],b=line[i];
     next.push({road:{roadId:f.id??null,a,b,kind,width,name:f.properties?.name||''},heading:bearingTo(a,b),bounds:[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])]});
    }
   }
  }
  roads=next;reach=nextReach;
 }
 function at(position){
  const turn=turnRoadAt(position);if(turn){const section=turn.onRoad?localRoadSection(turn.roadId,turn.position):null;if(!section)return turn;const nativePosition=turn.position,centre=offsetRoadCentre(nativePosition,turn.a,turn.b,section.offset);return{...turn,position:centre,nativePosition,distance:distanceMetres(position,centre),width:section.width,localSection:section};}
  if(inRoadExclusion(position))return {kind:'off-road',onRoad:false,highway:false,referenceRoadExclusion:true};
  scan();let best=null;
  // Any ground segment farther than the widest road's warning margin can only
  // produce off-road. Keep all nearer segments in source order, including paths
  // which can occlude a wider road. Resolve expensive bridge heights only here.
  const dy=reach/111320+1e-12,dx=dy/Math.max(1e-6,Math.abs(Math.cos(position[1]*Math.PI/180)));
  for(const {road:r,heading,bounds:b} of roads){
   if(position[0]<b[0]-dx||position[0]>b[2]+dx||position[1]<b[1]-dy||position[1]>b[3]+dy)continue;
   const point=projectOnSegment(position,r.a,r.b),section=localRoadSection(r.roadId,point.position);
   if(point.distance>reach)continue;
   if(section){const nativePosition=point.position;point.position=offsetRoadCentre(nativePosition,r.a,r.b,section.offset);point.distance=distanceMetres(position,point.position);point.nativePosition=nativePosition;}
   if(best&&point.distance>=best.distance)continue;
   if(roadHeight(point.position,heading,r.roadId)>2.2)continue;
   best={...r,...point,...(section?{width:section.width,localSection:section}: {})};
  }
  if(!best||best.distance>best.width/2+3)return {kind:'off-road',onRoad:false,highway:false};
  return {...best,onRoad:!['path','pedestrian','steps','cycleway'].includes(best.kind)&&best.distance<best.width/2,highway:isHighway(best.kind)};
 }
 function sidewalk(position){const road=at(position);if(!road.onRoad)return position;const east=(road.b[0]-road.a[0])*110800,north=(road.b[1]-road.a[1])*111320,len=Math.hypot(east,north)||1;for(const side of [1,-1]){const p=offsetMetres(road.position,north/len*(road.width/2+1.3)*side,-east/len*(road.width/2+1.3)*side);if(distanceMetres(position,p)<20&&!physics.collision(p,.65))return p}return position}
 return {at,sidewalk};
}
