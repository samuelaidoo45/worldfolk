import {LIBERIA_ROAD_EXCLUSION as data} from './liberia-road-exclusion-data.js';
import {LIBERIA_ROAD_SECTION as profile} from './liberia-road-section-data.js';
import {ACTIVE_MAP_RELEASE} from './map-release.js';
import {projectOnSegment} from './motion.js';
export const roadExclusionCompatible=(release=ACTIVE_MAP_RELEASE)=>data.active===true&&release.id===data.mapRelease?.id&&release.sourceSha256===data.mapRelease?.sourceSha256&&JSON.stringify(profile.sections)===data.sectionSignature;
const compatible=roadExclusionCompatible(),byRoad=new Map((compatible?data.roads:[]).map(r=>[String(r.id),r]));
export const ROAD_EXCLUSION_IDS=Object.freeze([...byRoad.keys()]);
const near=p=>compatible&&p[0]>=data.bounds[0]&&p[0]<=data.bounds[2]&&p[1]>=data.bounds[1]&&p[1]<=data.bounds[3];
function inside(p){let result=false;const ring=data.ring;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])result=!result;}return result;}
// Only the known horizontal section is excluded. No grade, curb, collider,
// closure across its artificial work cut, or physical admission is created.
export function inRoadExclusion(position,radius=0){
 if(!near(position)||!inside(position))return false;
 return radius<=0||data.ring.slice(1).every((b,i)=>projectOnSegment(position,data.ring[i],b).distance>=radius);
}
export function roadExclusionSection(id,position,base=null){
 const road=byRoad.get(String(id));if(!road||!near(position))return null;
 let selected=null;
 for(const segment of road.constraints){const d=[(position[0]-segment.a[0])*segment.sx,(position[1]-segment.a[1])*111320],v=segment.delta,raw=(d[0]*v[0]+d[1]*v[1])/segment.length2;if(raw< -1e-7||raw>1+1e-7)continue;const t=Math.max(0,Math.min(1,raw)),distance=Math.hypot(d[0]-v[0]*t,d[1]-v[1]*t);if(distance<12&&(!selected||distance<selected.distance))selected={segment,t,distance};}
 if(!selected)return null;const {segment,t}=selected,cell=segment.cells.find(c=>t>=c.start-1e-10&&t<=c.end+1e-10);if(!cell)return null;
 const u=Math.max(0,Math.min(1,(t-cell.start)/(cell.end-cell.start))),face=cell.from+(cell.to-cell.from)*u,oldLeft=base?.left??-5.5,oldRight=base?.right??5.5,left=cell.side==='left'?Math.max(oldLeft,face):oldLeft,right=cell.side==='right'?Math.min(oldRight,face):oldRight;
 if(Math.abs(left-oldLeft)+Math.abs(right-oldRight)<1e-6||right-left<1)return null;
 return{...base,left,right,width:right-left,offset:(left+right)/2,profileId:data.id,estimated:true,sourceExclusion:true};
}
export function preparedExclusionFeatures(ids=ROAD_EXCLUSION_IDS){
 if(!compatible)return null;const wanted=new Set(ids.map(String));return data.features.filter(f=>wanted.has(String(f.properties.sourceId)));
}
