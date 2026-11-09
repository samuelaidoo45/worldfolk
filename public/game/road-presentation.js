import{FINANCE_ROAD_PRESENTATION as finance}from'./finance-road-presentation-data.js';import{STARLETS_ROAD_PRESENTATION as starlets}from'./starlets-road-presentation-data.js';
// Bounded to the two historic zebra arms and their roadside joins.
const crossing={id:'starlets-valco-crossing',roadIds:[352410323,11155713],bounds:[-.196213,5.55113,-.196130,5.55139]};
const byWay=new Map();for(const profile of[finance,starlets,crossing])for(const id of profile.roadIds){const key=String(id);if(!byWay.has(key))byWay.set(key,[]);byWay.get(key).push(profile);}
const inside=(p,b)=>p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3];
export const suppressGenericRoadExtras=(id,point)=>(byWay.get(String(id))||[]).some(p=>inside(point,p.bounds));
// Rendering-only intervals. Native routing/collision lines and widths are never
// clipped or replaced; the review bounds are not surveyed pavement extents.
export function roadPresentationSpans(id,a,b){
 const baseline={a,b,start:0,end:1,suppressGenericExtras:false},profiles=byWay.get(String(id));if(!profiles)return[baseline];
 const delta=b.map((v,k)=>v-a[k]),intervals=[];
 for(const profile of profiles){let start=0,end=1;for(let k=0;k<2;k++){if(Math.abs(delta[k])<1e-15){if(a[k]<profile.bounds[k]||a[k]>profile.bounds[k+2]){end=start;break;}continue;}const one=(profile.bounds[k]-a[k])/delta[k],two=(profile.bounds[k+2]-a[k])/delta[k];start=Math.max(start,Math.min(one,two));end=Math.min(end,Math.max(one,two));}if(end-start>1e-12)intervals.push({start,end,profileId:profile.id});}
 if(!intervals.length)return[baseline];const cuts=[...new Set([0,1,...intervals.flatMap(v=>[v.start,v.end])])].sort((a,b)=>a-b),at=t=>t===0?a:t===1?b:a.map((v,k)=>v+delta[k]*t),out=[];
 for(let i=1;i<cuts.length;i++){const start=cuts[i-1],end=cuts[i];if(end-start<=1e-12)continue;const mid=(start+end)/2,profile=intervals.find(v=>mid>=v.start&&mid<=v.end);out.push({a:at(start),b:at(end),start,end,suppressGenericExtras:!!profile,...(profile?{profileId:profile.profileId}:{})});}return out;
}
