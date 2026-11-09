import {LIBERIA_TURN_PREPARED as packet} from './liberia-turn-prepared-data.js';
import {turnRuntimeCompatible} from './liberia-turn-runtime.js';
import {bindRoadGuide} from './road-guide-geometry.js';
import {distanceMetres,projectOnSegment} from './motion.js';
const compatible=turnRuntimeCompatible(),turn=packet.roads.find(r=>r.id===515937845).coordinates;
const nativeLengths=[0];for(let i=1;i<packet.route.length;i++)nativeLengths.push(nativeLengths.at(-1)+distanceMetres(packet.route[i-1],packet.route[i]));
const tolerance=.16;
function nativeProjection(point){
 let best=null;
 for(let i=1;i<packet.route.length;i++){
  const a=packet.route[i-1],b=packet.route[i],q=projectOnSegment(point,a,b);if(q.distance>tolerance)continue;
  let cursor=nativeLengths[i-1]+q.t*(nativeLengths[i]-nativeLengths[i-1]);
  // Six-decimal graph vertices represent their retained native node. Interior
  // endpoints farther from a node retain their actual projected fraction.
  if(distanceMetres(point,a)<tolerance)cursor=nativeLengths[i-1];
  else if(distanceMetres(point,b)<tolerance)cursor=nativeLengths[i];
  if(!best||q.distance<best.distance)best={cursor,distance:q.distance};
 }return best;
}
function directedSegment(a,b,first,last){
 if(!first||!last||last.cursor-first.cursor<.2||distanceMetres(a,b)<.2)return false;
 // Endpoints alone must not approve a chord across native bends.
 for(let i=1;i<nativeLengths.length-1;i++)if(nativeLengths[i]>first.cursor+1e-7&&nativeLengths[i]<last.cursor-1e-7&&projectOnSegment(packet.route[i],a,b).distance>tolerance)return false;
 return true;
}
const interpolate=(pairs,d)=>{for(let i=1;i<pairs.length;i++)if(d<=pairs[i][0]+1e-10||i===pairs.length-1){const a=pairs[i-1],b=pairs[i],u=(d-a[0])/(b[0]-a[0]);return a[1]+(b[1]-a[1])*u;}};
function partialWindows(coordinates,lengths){
 const projected=coordinates.map(nativeProjection),windows=[];let run=[];
 function finish(){
  if(run.length<2){run=[];return;}
  const start=Math.max(packet.guide.start,run[0][0]),end=Math.min(packet.guide.end,run.at(-1)[0]);
  if(Math.min(end,packet.guide.nativeTurnEnd)-Math.max(start,packet.guide.nativeTurnStart)<.2){run=[];return;}
  const rawStart=interpolate(run,start),rawEnd=interpolate(run,end),blendStart=Math.abs(start-packet.guide.start)<1e-7,blendEnd=Math.abs(end-packet.guide.end)<1e-7;
  // An unreviewed internal side-road join cannot introduce a discontinuity.
  // A clipped endpoint is valid only at the actual beginning/end of this trip.
  if(!blendStart&&rawStart>1e-7||!blendEnd&&Math.abs(rawEnd-lengths.at(-1))>1e-7){run=[];return;}
  const pairs=[[start,rawStart],...run.filter(p=>p[0]>start+1e-7&&p[0]<end-1e-7),[end,rawEnd]];
  if(rawEnd-rawStart>=.2)windows.push({pairs,blendStart,blendEnd});run=[];
 }
 for(let i=1;i<coordinates.length;i++){
  const a=projected[i-1],b=projected[i];
  if(!directedSegment(coordinates[i-1],coordinates[i],a,b)){finish();continue;}
  if(!run.length)run.push([a.cursor,lengths[i-1]]);
  else if(Math.abs(run.at(-1)[0]-a.cursor)>.001){finish();run.push([a.cursor,lengths[i-1]]);}
  run.push([b.cursor,lengths[i]]);
 }finish();return windows;
}
export function attachLiberiaRoute(base,coordinates,lane){
 if(!compatible||lane<packet.laneRange[0]||lane>packet.laneRange[1])return base;
 const lengths=[0];for(let i=1;i<coordinates.length;i++)lengths.push(lengths.at(-1)+distanceMetres(coordinates[i-1],coordinates[i]));
 const windows=[];
 // Keep established complete-route anchoring byte-for-byte, including rounding
 // and legacy endpoint blends, before adding newly supported clipped trips.
 for(let i=1;i+turn.length<coordinates.length;i++){
  if(!turn.every((p,j)=>distanceMetres(p,coordinates[i+j])<tolerance))continue;
  const first=lengths[i],last=lengths[i+turn.length-1],start=first-(packet.guide.nativeTurnStart-packet.guide.start),end=last+(packet.guide.end-packet.guide.nativeTurnEnd);
  if(start<0||end>base.total)continue;
  if(distanceMetres(coordinates[i-1],packet.route[1])>tolerance||distanceMetres(coordinates[i+turn.length],packet.roads[0].coordinates[1])>tolerance)continue;
  const pairs=[[packet.guide.start,start]];let d=packet.guide.nativeTurnStart;for(let j=0;j<turn.length;j++){if(j)d+=distanceMetres(turn[j-1],turn[j]);pairs.push([d,lengths[i+j]]);}pairs.push([packet.guide.end,end]);windows.push({pairs,blendStart:true,blendEnd:true});
 }
 for(const candidate of partialWindows(coordinates,lengths))if(!windows.some(w=>candidate.pairs[0][1]<w.pairs.at(-1)[1]-1e-7&&candidate.pairs.at(-1)[1]>w.pairs[0][1]+1e-7))windows.push(candidate);
 if(!windows.length)return base;
 windows.sort((a,b)=>a.pairs[0][1]-b.pairs[0][1]);const paths=windows.map(w=>bindRoadGuide(base,packet,w.pairs,w));
 const ranges=paths.map((p,i)=>({start:p.guideStart,end:p.guideEnd,clippedStart:!windows[i].blendStart,clippedEnd:!windows[i].blendEnd}));
 if(paths.length===1)return Object.assign(paths[0],{guideWindows:ranges});
 return{total:base.total,preferredLane:base.preferredLane,get lane(){return base.lane},set lane(v){base.lane=v},guideStart:paths[0].guideStart,guideEnd:paths.at(-1).guideEnd,guidePacket:packet,guideWindows:ranges,at(d,lane=base.lane){let low=0,high=paths.length;while(low+1<high){const middle=(low+high)>>1;if(paths[middle].guideStart<=d)low=middle;else high=middle;}return paths[low].at(d,lane);}};
}
