import {prepareOfficeParkingCanopies} from './civic-office-parking.mjs';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';

// Metre-space frame: x follows the observed native north face, z points out.
// Prepare the same cooling-unit/fence envelopes used by rendering and physics.
export function prepareCivicWestOffice(seed,building){
 const ring=building.rings[0],a=ring[seed.frontEdgeIndex],b=ring[seed.frontEdgeIndex+1];
 const east=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),north=(b[1]-a[1])*111320,length=Math.hypot(east,north),axis=[east/length,north/length];
 let normal=[-axis[1],axis[0]],mid=a.map((v,k)=>(v+b[k])/2);
 if(areaInside(offsetMetres(mid,...normal),building.rings))normal=normal.map(v=>-v);
 const at=(u,out)=>offsetMetres(a,axis[0]*u+normal[0]*out,axis[1]*u+normal[1]*out);
 const rect=(u,out,w,d)=>[[u-w/2,out-d/2],[u+w/2,out-d/2],[u+w/2,out+d/2],[u-w/2,out+d/2],[u-w/2,out-d/2]].map(([x,z])=>at(x,z));
 const units=[],bays=Math.max(1,Math.floor(length/seed.bayWidth));
 for(let row=0;row<seed.floorCount;row++)for(let bay=0;bay<bays;bay++){
  const u=(bay+.5)*length/bays,base=seed.unitBase+row*seed.floorStep;
  units.push({id:seed.id+':unit:'+row+':'+bay,position:at(u,seed.unitOutset),base,width:seed.unitWidth,height:seed.unitHeight,depth:seed.unitDepth,medium:bay%2===0,ring:rect(u,seed.unitOutset,seed.unitWidth,seed.unitDepth)});
 }
 const fence=seed.fence,extension=(ring[2][0]-a[0])*111320*Math.cos(a[1]*Math.PI/180)*axis[0]+(ring[2][1]-a[1])*111320*axis[1];
 const fenceLength=Math.max(length,extension),fenceBays=Math.max(1,Math.ceil(fenceLength/fence.bayWidth)),panels=[],posts=[];
 for(let i=0;i<fenceBays;i++){const x0=i*fenceLength/fenceBays,x1=(i+1)*fenceLength/fenceBays,u=(x0+x1)/2;panels.push({id:seed.id+':fence:'+i,a:at(x0,fence.frontOutset),b:at(x1,fence.frontOutset),rings:[rect(u,fence.frontOutset,x1-x0,.16)],height:fence.height,minHeight:0,noDoor:true});}
 for(let i=0;i<=fenceBays;i++){const u=i*fenceLength/fenceBays;posts.push({id:seed.id+':post:'+i,position:at(u,fence.frontOutset),rings:[rect(u,fence.frontOutset,fence.postWidth,fence.postWidth)],height:fence.postHeight,minHeight:0,noDoor:true});}
 const parkingCanopies=seed.parkingCanopies?prepareOfficeParkingCanopies(seed.parkingCanopies,{sourceId:seed.sourceId,at,length,axis,normal}):null;
 return {...seed,axis,normal,length,units,panels,posts,...(parkingCanopies?{parkingCanopies}:{}),colliders:[...units.map(u=>({id:u.id,rings:[u.ring],minHeight:u.base,height:u.base+u.height,noDoor:true})),...panels,...posts,...(parkingCanopies?.colliders||[])]};
}
