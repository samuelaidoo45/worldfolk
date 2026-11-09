import {TURN_ROAD_IDS,turnMapFeatures} from './liberia-turn-runtime.js';
import {ROAD_EXCLUSION_IDS,roadExclusionSection,preparedExclusionFeatures,inRoadExclusion} from './liberia-road-exclusion.js';
import {ACTIVE_MAP_RELEASE} from './map-release.js';
import {LIBERIA_ROAD_SECTION as profile} from './liberia-road-section-data.js';
import {bearingTo,offsetMetres,projectOnSegment,distanceMetres} from './motion.js';
export const localRoadCompatible=(release=ACTIVE_MAP_RELEASE)=>release.id===profile.mapRelease.id&&release.sourceSha256===profile.mapRelease.sourceSha256;
export const LOCAL_ROAD_IDS=Object.freeze(localRoadCompatible()?[...new Set([String(profile.road.id),...ROAD_EXCLUSION_IDS,...TURN_ROAD_IDS])]:[]);
const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const mix=(a,b,t)=>a+(b-a)*t;
function atFraction(t){
 const points=profile.sections;if(t<points[0].t-1e-12||t>points.at(-1).t+1e-12)return null;
 for(let i=1;i<points.length;i++)if(t<=points[i].t+1e-12){const a=points[i-1],b=points[i],u=Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t))),left=mix(a.left,b.left,u),right=mix(a.right,b.right,u);return{left,right,width:right-left,offset:(left+right)/2,profileId:profile.id,estimated:true};}
 return null;
}
export function baseLocalRoadSection(id,position){
 if(!localRoadCompatible()||String(id)!==String(profile.road.id))return null;
 const [a,b]=profile.nativeSegment,sx=111320*Math.cos(a[1]*Math.PI/180),v=[(b[0]-a[0])*sx,(b[1]-a[1])*111320],d=[(position[0]-a[0])*sx,(position[1]-a[1])*111320],length=Math.hypot(...v),along=(d[0]*v[0]+d[1]*v[1])/length;if(along<-.01||along>length+.01)return null;
 const q=projectOnSegment(position,a,b);if(q.distance>20)return null;
 return atFraction(q.t);
}
export function localRoadSection(id,position){const base=baseLocalRoadSection(id,position);return roadExclusionSection(id,position,base)??base;}
export function offsetRoadCentre(point,a,b,offset){
 if(!offset)return point;const angle=bearingTo(a,b)*Math.PI/180;return offsetMetres(point,Math.cos(angle)*offset,-Math.sin(angle)*offset);
}
// A new presentation vertex is not a native/routing vertex. The raw line and
// all IDs remain untouched; only the explicitly referenced interval differs.
export function localRoadSpans(id,a,b,width){
 if(!localRoadCompatible()||String(id)!==String(profile.road.id)||!equal(a,profile.nativeSegment[0])||!equal(b,profile.nativeSegment[1]))return[{a,b,start:0,end:1,width,referenceBounded:false}];
 const cuts=[...new Set([0,...profile.sections.map(s=>s.t),1])],point=t=>t===0?a:t===1?b:a.map((v,i)=>mix(v,b[i],t)),out=[];
 for(let i=1;i<cuts.length;i++){
  const start=cuts[i-1],end=cuts[i],owned=atFraction((start+end)/2);
  out.push({a:point(start),b:point(end),start,end,width,referenceBounded:!!owned,...(owned?{sectionA:atFraction(start),sectionB:atFraction(end)}:{})});
 }return out;
}
export function roadSpanRing(span,extra=0){
 const first=span.sectionA??{left:-span.width/2,right:span.width/2},last=span.sectionB??first,
  ring=[offsetRoadCentre(span.a,span.a,span.b,first.right+extra/2),offsetRoadCentre(span.b,span.a,span.b,last.right+extra/2),offsetRoadCentre(span.b,span.a,span.b,last.left-extra/2),offsetRoadCentre(span.a,span.a,span.b,first.left-extra/2)];
 return[...ring,ring[0]];
}
export function baseLocalRoadMapFeatures(){
 const out=[],line=profile.road.coordinates;if(!localRoadCompatible())return out;let lastMark=null;
 for(let i=1;i<line.length;i++)for(const span of localRoadSpans(profile.road.id,line[i-1],line[i],profile.retainedDefaultWidth)){
  for(const pavement of[true,false]){
   if(pavement&&span.referenceBounded)continue;
   out.push({type:'Feature',properties:{pavement,estimated:true,sourceId:profile.road.id,referenceBounded:span.referenceBounded},geometry:{type:'Polygon',coordinates:[roadSpanRing(span,pavement?2:0)]}});
  }
  if(span.referenceBounded)lastMark=null;
  else if(lastMark&&equal(lastMark.geometry.coordinates.at(-1),span.a))lastMark.geometry.coordinates.push(span.b);
  else{lastMark={type:'Feature',properties:{roadMarking:true,estimated:true,sourceId:profile.road.id,referenceBounded:false},geometry:{type:'LineString',coordinates:[span.a,span.b]}};out.push(lastMark);}
 }
 // Retain the old round coverage at genuine native vertices, not at newly
 // introduced review cuts. This closes strip joins without widening the band.
 for(const p of line)for(const pavement of[true,false]){
  if(baseLocalRoadSection(profile.road.id,p))continue;
  const radius=profile.retainedDefaultWidth/2+(pavement?1:0),ring=Array.from({length:25},(_,j)=>offsetMetres(p,Math.cos(j*Math.PI/12)*radius,Math.sin(j*Math.PI/12)*radius));ring[24]=ring[0];
  out.push({type:'Feature',properties:{pavement,estimated:true,sourceId:profile.road.id,referenceBounded:false,nativeJoin:true},geometry:{type:'Polygon',coordinates:[ring]}});
 }return out;
}
export function localRoadMapFeatures(ids=LOCAL_ROAD_IDS){return turnMapFeatures(ids)??preparedExclusionFeatures(ids)??baseLocalRoadMapFeatures();}
// Procedural paint/kerbs/wear are withheld only in the referenced interval.
export const localRoadExtrasSuppressed=(id,point)=>String(id)==='515937845'&&TURN_ROAD_IDS.includes(String(id))||!!localRoadSection(id,point)||(ROAD_EXCLUSION_IDS.includes(String(id))&&inRoadExclusion(point));

// Look ahead on the retained native segment to merge before a referenced width
// change. Cars retain the narrower lane until the exit; walkers may prepare for
// the wider neighbouring warning envelope. Only targets move; never snap bodies.
export function localRoadLaneTarget(id,position,a,b,side,width,direction=1,driving=true){
 if(!localRoadCompatible())return null;
 if(driving&&direction===1&&profile.sections[0].t===0&&String(id)===String(profile.predecessor?.id)){
  const q=projectOnSegment(position,a,b),length=distanceMetres(a,b),remaining=(1-q.t)*length;if(remaining>24)return null;
  const end=Math.min(1,q.t+Math.min(8,Math.max(2,remaining-4))/length),future=a.map((v,i)=>mix(v,b[i],end)),nearEnd=Math.max(0,Math.min(1,(24-(1-end)*length)/20)),u=nearEnd*nearEnd*(3-2*nearEnd),s=atFraction(0),desired=side/width*s.width+s.offset;return offsetRoadCentre(future,a,b,mix(side,desired,u));
 }
 if(String(id)!==String(profile.road.id))return null;
 const q=projectOnSegment(position,a,b),length=distanceMetres(a,b);if(length<.2)return null;
 const t=Math.min(1,q.t+12/length),current=localRoadSection(id,q.position),futurePoint=a.map((v,i)=>mix(v,b[i],t)),future=localRoadSection(id,futurePoint),native=projectOnSegment(position,...profile.nativeSegment),nativeLength=distanceMetres(...profile.nativeSegment),entry=direction===1?profile.sections[0]:profile.sections.at(-1),exit=direction===1?profile.sections.at(-1):profile.sections[0],pastExit=direction*(native.t-exit.t)*nativeLength,recent=driving&&pastExit>0&&pastExit<4?atFraction(exit.t):null;
 if(!current&&!future&&!recent)return null;
 const section=future??(driving?current??recent:null),targetWidth=section?.width??profile.retainedDefaultWidth,offset=side/width*targetWidth+(section?.offset??0)*direction;
 let point=futurePoint;
 if(driving&&!current&&future){
  const entryPoint=profile.nativeSegment[0].map((v,i)=>mix(v,profile.nativeSegment[1][i],entry.t)),entryT=projectOnSegment(entryPoint,a,b).t,mergeEnd=Math.max(0,entryT-4/length);
  if(q.t<mergeEnd-1/length)point=a.map((v,i)=>mix(v,b[i],mergeEnd));
 }
 return offsetRoadCentre(point,a,b,offset);
}

// Routed rides contain rounded coordinates, not way IDs. Bind only the narrow
// native-axis tolerance and matching direction; parallel/cross roads are excluded.
// The lane merges on the wider neighbouring estimate, not through a fake taper.
export function localRoadRouteOffset(position,heading,lane){
 if(!localRoadCompatible())return null;const[a,b]=profile.nativeSegment,pad=24/111320;
 if(position[0]<Math.min(a[0],b[0])-pad||position[0]>Math.max(a[0],b[0])+pad||position[1]<Math.min(a[1],b[1])-pad||position[1]>Math.max(a[1],b[1])+pad)return null;
 const sx=111320*Math.cos(position[1]*Math.PI/180),v=[(b[0]-a[0])*sx,(b[1]-a[1])*111320],d=[(position[0]-a[0])*sx,(position[1]-a[1])*111320],t=(d[0]*v[0]+d[1]*v[1])/(v[0]*v[0]+v[1]*v[1]),axis=a.map((n,i)=>mix(n,b[i],t)),q={t,distance:distanceMetres(position,axis)};if(q.distance>.35)return null;
 const difference=Math.abs(((heading-bearingTo(a,b)+540)%360)-180),direction=difference<=12?1:difference>=168?-1:0;if(!direction)return null;
 const length=distanceMetres(a,b),start=direction===1?profile.sections[0].t:1-profile.sections.at(-1).t,end=direction===1?profile.sections.at(-1).t:1-profile.sections[0].t,progress=direction===1?q.t:1-q.t,entryEnd=start-4/length,entryStart=entryEnd-16/length,exitStart=Math.min(1,end+4/length),exitEnd=Math.min(1,exitStart+16/length);
 if(progress<entryStart||progress>exitEnd)return null;
 const target=t=>{const s=atFraction(direction===1?t:1-t);return direction*s.offset+lane*s.width/profile.retainedDefaultWidth;},first=target(start),last=target(end),smooth=x=>{const u=Math.max(0,Math.min(1,x));return u*u*(3-2*u);},offset=t=>t<entryStart||t>exitEnd?lane:t<entryEnd?mix(lane,first,smooth((t-entryStart)/(entryEnd-entryStart))):t<start?first:t<=end?target(t):t<exitStart?last:mix(last,lane,smooth((t-exitStart)/(exitEnd-exitStart))),value=offset(progress),step=.05/length,derivative=(offset(progress+step)-offset(progress-step))/.1;
 return{offset:value,headingDelta:Math.atan(derivative)*180/Math.PI,estimated:true};
}
