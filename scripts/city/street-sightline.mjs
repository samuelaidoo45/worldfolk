import {createHash} from 'node:crypto';
const fail=s=>{throw Error('Street sightline: '+s);};
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<85;
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const inside=(p,rings)=>{
 let result=false;
 for(const r of rings)for(let i=1;i<r.length;i++){
  const a=r[i-1],b=r[i];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])result=!result;
 }return result;
};
function validate(feature){
 if(!Number.isSafeInteger(feature.id)||feature.id<=0||!Array.isArray(feature.rings)||!feature.rings.length||feature.rings.length>32)fail('native ID/rings required');
 for(const r of feature.rings)if(!Array.isArray(r)||r.length<4||r.length>2048||r.some(p=>!pair(p))||r[0].some((v,k)=>v!==r.at(-1)[k]))fail('closed bounded WGS84 rings required');
 if(!Number.isFinite(feature.top)||!Number.isFinite(feature.base)||feature.base<0||feature.top<=feature.base||feature.top>500)fail('explicit finite height envelope required');
 if(typeof feature.heightBasis!=='string'||!feature.heightBasis)fail('height basis must remain explicit');
}
// Offline, local, straight horizontal baseline diagnostic. Holes/concavities
// partition actual segment interiors; a bounding box cannot prove occlusion.
// Default/map/model heights are sensitivity assumptions, never a photo match.
export function auditStreetSightline({camera,target,position,height,features}){
 if(!pair(camera?.position)||!Number.isFinite(camera.height)||camera.height<0||camera.height>30||!pair(position)||!Number.isFinite(height)||height<0||height>500)fail('finite camera/target sample required');
 if(!Array.isArray(features)||!features.length||features.length>1000)fail('bounded native inventory required');
 const ids=new Set();let vertices=0;
 for(const f of features){validate(f);if(ids.has(f.id))fail('duplicate native ID');ids.add(f.id);vertices+=f.rings.reduce((n,r)=>n+r.length,0);}
 if(vertices>50000)fail('native vertex allowance exceeded');
 const targetFeature=features.find(f=>f.id===target);if(!targetFeature||!inside(position,targetFeature.rings))fail('sample must belong to target footprint, outside its holes');
 const origin=camera.position,sx=111320*Math.cos(origin[1]*Math.PI/180),metric=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*111320],end=metric(position),length=Math.hypot(...end);
 if(length<.1||length>500)fail('baseline must be within0.1–500m');
 const intervals=[];
 for(const f of features){
  const rings=f.rings.map(r=>r.map(metric)),cuts=[0,1];
  for(const r of rings)for(let i=1;i<r.length;i++){
   const a=r[i-1],b=r[i],edge=[b[0]-a[0],b[1]-a[1]],den=cross(end,edge);
   if(Math.abs(den)<1e-10){
    if(Math.abs(cross(a,end))<1e-7)for(const p of [a,b]){const t=(p[0]*end[0]+p[1]*end[1])/(length*length);if(t>0&&t<1)cuts.push(t);}continue;
   }
   const t=cross(a,edge)/den,u=cross(a,end)/den;if(t>0&&t<1&&u>=0&&u<=1)cuts.push(t);
  }
  cuts.sort((a,b)=>a-b);const unique=cuts.filter((t,i)=>!i||t-cuts[i-1]>1e-9);
  for(let i=1;i<unique.length;i++){
   const a=unique[i-1],b=unique[i],middle=(a+b)/2;
   if(b-a<1e-9||!inside(end.map(v=>v*middle),rings))continue;
   const low=Math.min(camera.height+(height-camera.height)*a,camera.height+(height-camera.height)*b),high=Math.max(camera.height+(height-camera.height)*a,camera.height+(height-camera.height)*b);
   intervals.push({id:f.id,entryMetres:a*length,exitMetres:b*length,minRayHeight:low,maxRayHeight:high,base:f.base,top:f.top,heightBasis:f.heightBasis,heightIntersects:high>=f.base&&low<=f.top});
  }
 }
 intervals.sort((a,b)=>a.entryMetres-b.entryMetres||a.id-b.id);
 const targetEntry=Math.min(...intervals.filter(i=>i.id===target).map(i=>i.entryMetres));
 const foreground=intervals.filter(i=>i.id!==target&&i.entryMetres<targetEntry-.001);
 const blockers=foreground.filter(i=>i.heightIntersects);
 return {targetId:target,position:[...position],sampleHeight:height,baselineMetres:length,bearingDegrees:(Math.atan2(end[0],end[1])*180/Math.PI+360)%360,
  targetGeometrySha256:createHash('sha256').update(JSON.stringify(targetFeature.rings)).digest('hex'),foreground,blockers,
  status:blockers.length?'blocked-under-declared-height-assumptions':'no-modelled-blocker-not-proof-of-visibility',
  appearanceBound:false,currentConditionAccepted:false,wholeFeatureAccepted:false,
  unmodelled:['Trees, foliage, sheds, walls, vehicles and image stitching.','Unknown capture height/datum, source GPS error and facade/roof height estimates.','Pixel correspondence, observed identity and current conditions require independent image review.']};
}
