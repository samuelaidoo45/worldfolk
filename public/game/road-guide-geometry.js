import {distanceMetres,bearingTo,offsetMetres} from './motion.js';
// Bounded playback over a retained native distance cursor. No geometry clipping,
// source-coordinate editing or route reset happens in a gameplay frame.
export function bindRoadGuide(base,packet,anchors=null,options={}){
 const g=packet.guide,stations=g.stations;
 const pairs=anchors??[[g.start,g.start],[g.end,g.end]];
 const start=pairs[0][1],end=pairs.at(-1)[1],blendStart=options.blendStart!==false,blendEnd=options.blendEnd!==false;
 function mapCursor(d,reverse=false){const k=reverse?1:0,j=1-k;for(let i=1;i<pairs.length;i++)if(d<=pairs[i][k]||i===pairs.length-1){const a=pairs[i-1],b=pairs[i],u=(d-a[k])/(b[k]-a[k]);return a[j]+(b[j]-a[j])*u;}}
 function guidePoint(d,lane){let low=0,high=stations.length-1;while(high-low>1){const mid=(low+high)>>1;if(stations[mid].cursor<=d+1e-9)low=mid;else high=mid;}const a=stations[low],b=stations[Math.min(low+1,stations.length-1)],u=Math.max(0,Math.min(1,(d-a.cursor)/(b.cursor-a.cursor)));return a.position.map((v,k)=>v+(b.position[k]-v)*u+(a.perLane[k]+(b.perLane[k]-a.perLane[k])*u)*lane);}
 function point(d,lane){const raw=mapCursor(d,true),p=guidePoint(raw,lane),blend=3,smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  for(const [boundary,weight] of [[start,blendStart?1-smooth((d-start)/blend):0],[end,blendEnd?1-smooth((end-d)/blend):0]])if(weight){const fixed=guidePoint(mapCursor(boundary,true),lane),legacy=base.at(boundary,lane).position;for(let k=0;k<2;k++)p[k]+=(legacy[k]-fixed[k])*weight;}
  return p;
 }
 function at(distance,lane=base.lane){
  const d=Math.max(0,Math.min(base.total,distance));
  if(lane<packet.laneRange[0]||lane>packet.laneRange[1])throw Error('Lane outside prepared guide range');
  if(d<start||d>=end-1e-8&&(blendEnd||end<base.total-1e-8)){const p=base.at(d,lane),step=Math.min(.001,Math.max(0,base.total-d)),scale=step>1e-8?distanceMetres(p.position,base.at(d+step,lane).position)/step:1;return{...p,metresPerCursor:scale,referenceCursorPhysical:true};}
  const position=point(d,lane),raw=mapCursor(d,true);let low=0,high=stations.length-1;while(high-low>1){const mid=(low+high)>>1;if(stations[mid].cursor<=raw+1e-9)low=mid;else high=mid;}
  const nextCursor=mapCursor(stations[Math.min(low+1,stations.length-1)].cursor),remaining=Math.max(0,Math.min(nextCursor-d,end-d)),delta=Math.min(.001,remaining),back=delta>1e-8?d:Math.max(start,d-.001),next=point(delta>1e-8?d+delta:d,lane),previous=delta>1e-8?position:point(back,lane),span=delta>1e-8?delta:d-back;
  return{...base.at(d,lane),position,heading:span?bearingTo(previous,next):base.at(d,lane).heading,remaining,metresPerCursor:span?distanceMetres(previous,next)/span:1,preparedReferenceGuide:true,referenceCursorPhysical:true,referenceGuideId:packet.id};
 }
 return{total:base.total,preferredLane:base.preferredLane,get lane(){return base.lane},set lane(v){base.lane=v},at,guideStart:start,guideEnd:end,guidePacket:packet};
}
// A fresh ambient driver can join a guide from its actual checked position.
// The bounded entry offset decays along the path; it never relocates the body.
export function alignRoadGuide(path,cursor,position,blendMetres=3){
 const expected=path.at(cursor).position,delta=position.map((x,k)=>x-expected[k]),end=Math.min(path.total,cursor+blendMetres);
 if(distanceMetres(position,expected)<1e-7)return path;
 if(distanceMetres(position,expected)>1.5||end-cursor<.25)throw Error('Ambient guide entry is too far from its actual body');
 const point=(d,lane)=>{const p=path.at(d,lane).position,u=Math.max(0,Math.min(1,(d-cursor)/(end-cursor))),w=1-u*u*(3-2*u);return p.map((x,k)=>x+delta[k]*w);};
 return{alignedBase:path,total:path.total,preferredLane:path.preferredLane,get lane(){return path.lane},set lane(v){path.lane=v},guideStart:path.guideStart,guideEnd:path.guideEnd,guidePacket:path.guidePacket,at(d,lane=path.lane){if(d>=end)return path.at(d,lane);const p=point(d,lane),step=Math.min(.001,Math.max(1e-7,end-d)),q=point(d+step,lane);return{...path.at(d,lane),position:p,heading:bearingTo(p,q),remaining:Math.min(path.at(d,lane).remaining,end-d),metresPerCursor:distanceMetres(p,q)/step};}};
}

// A bounded dependency fingerprint, not an authentication/security primitive.
export function roadGuideSignature(value){const text=JSON.stringify(value);let a=2166136261,b=0x9e3779b9;for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),0x5bd1e995);}return text.length+':'+(a>>>0).toString(16)+':'+(b>>>0).toString(16);}
