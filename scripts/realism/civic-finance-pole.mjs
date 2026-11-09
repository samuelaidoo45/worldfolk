import * as T from '../../public/game/three.module.js';
import pc from 'polygon-clipping';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
const empty=()=>({positions:[],colors:[],uv:[],indices:[]});
// A single observed tapered roadside shaft. Outgoing cable endpoints and live
// electrical service remain unassigned; construction is entirely offline.
export function prepareFinancePole(seed,boundary,obstacles,surfaces){
 if(seed.id!=='finance-drive-concrete-pole'||seed.zone!=='west-south'||seed.referenceId!=='finance-drive-pole-2016'||seed.frameId!==boundary.id||boundary.id!=='finance-low-perforated-wall')throw Error('Pole requires its observed low-wall frame');
 for(const key of ['alongMetres','publicOutsetMetres','base','height','radius','topRadius','attachmentHeight','loopRadius'])if(!Number.isFinite(seed[key]))throw Error('Nonfinite pole estimate');
 if(seed.alongMetres<3||seed.alongMetres>5||seed.publicOutsetMetres<.3||seed.publicOutsetMetres>.6||seed.base!==.1||seed.height<5||seed.height>7||seed.radius<.08||seed.radius>.16||seed.topRadius<.04||seed.topRadius>=seed.radius||seed.attachmentHeight<5||seed.attachmentHeight>seed.height-.2||seed.loopRadius<.1||seed.loopRadius>.2)throw Error('Pole estimate exceeds selected source bounds');
 const a=boundary.a,b=boundary.b,dx=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy),axis=[dx/L,dy/L],normal=[-axis[1],axis[0]];
 const position=offsetMetres(a,axis[0]*seed.alongMetres+normal[0]*seed.publicOutsetMetres,axis[1]*seed.alongMetres+normal[1]*seed.publicOutsetMetres);
 if(!surfaces.some(s=>s.floorHeight===seed.base&&areaInside(position,s.rings)))throw Error('Pole base requires its retained exact public floor');
 const geometry=empty(),mediumGeometry=empty(),point=([x,y,z])=>{const p=offsetMetres(position,axis[0]*x+normal[0]*z,axis[1]*x+normal[1]*z);return[p[0],seed.base+y,p[1]];};
 const quad=(g,ps,colour)=>{const start=g.positions.length/3,c=new T.Color(colour).toArray();for(const p of ps){g.positions.push(...point(p));g.colors.push(...c);g.uv.push(...style.solid);}g.indices.push(start,start+1,start+2,start,start+2,start+3);};
 const n=6;
 for(const g of [geometry,mediumGeometry]){
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2;quad(g,[[Math.cos(a)*seed.radius,0,Math.sin(a)*seed.radius],[Math.cos(b)*seed.radius,0,Math.sin(b)*seed.radius],[Math.cos(b)*seed.topRadius,seed.height,Math.sin(b)*seed.topRadius],[Math.cos(a)*seed.topRadius,seed.height,Math.sin(a)*seed.topRadius]],'#9c9f96');}
  for(const [y,r] of [[0,seed.radius],[seed.height,seed.topRadius]]){
   const start=g.positions.length/3,c=new T.Color('#9c9f96').toArray();for(let i=0;i<n;i++){g.positions.push(...point([Math.cos(i/n*Math.PI*2)*r,y,Math.sin(i/n*Math.PI*2)*r]));g.colors.push(...c);g.uv.push(...style.solid);}for(let i=1;i<n-1;i++)g.indices.push(start,start+(y?i:i+1),start+(y?i+1:i));
  }
  // Short visible mounting collar at the observed cable junction. No box,
  // transformer or notices are inferred from indistinct source hardware.
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2,r=seed.topRadius+.025;quad(g,[[Math.cos(a)*r,seed.attachmentHeight-.025,Math.sin(a)*r],[Math.cos(b)*r,seed.attachmentHeight-.025,Math.sin(b)*r],[Math.cos(b)*r,seed.attachmentHeight+.025,Math.sin(b)*r],[Math.cos(a)*r,seed.attachmentHeight+.025,Math.sin(a)*r]],'#72796d');}
 }
 // Research shows a short hanging loop beside the attachment. It is flexible,
 // non-solid scenery; distant geometry retains shaft/collar only.
 for(let i=0;i<8;i++){
  const a=i/8*Math.PI*2,b=(i+1)/8*Math.PI*2,r=seed.loopRadius,cx=.22,cy=seed.attachmentHeight-.19;
  const p=t=>[cx+Math.cos(t)*r,cy+Math.sin(t)*r,.09];
  const A=p(a),B=p(b),dx=B[0]-A[0],dy=B[1]-A[1],L=Math.hypot(dx,dy),x=-dy/L*.009,y=dx/L*.009;
  quad(geometry,[[A[0]+x,A[1]+y,A[2]],[A[0]-x,A[1]-y,A[2]],[B[0]-x,B[1]-y,B[2]],[B[0]+x,B[1]+y,B[2]]],'#4d554e');
 }
 const ring=Array.from({length:9},(_,i)=>offsetMetres(position,Math.cos(i/8*Math.PI*2)*seed.radius,Math.sin(i/8*Math.PI*2)*seed.radius));
 const collider={id:seed.id+':shaft',rings:[ring],minHeight:seed.base,height:seed.base+seed.height,noDoor:true,walkerRecoveryNormal:normal};
 for(const mask of [...obstacles,...boundary.colliders.map(c=>c.rings)])if(pc.intersection(collider.rings,mask).length)throw Error('Pole conflicts with retained native/source exclusion');
 if(geometry.positions.length/3>100||mediumGeometry.positions.length/3>65)throw Error('Selected pole exceeds fixed resource allowance');
 return {...seed,position,axis,normal,geometry,mediumGeometry,colliders:[collider],outgoingCablesBuilt:false,loopSolid:false,dimensionsEstimated:true,currentAppearanceVerified:false,providerAssigned:false};
}
