import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {prepareCivicLatticeBoundary} from './civic-lattice-boundary.mjs';
import {prepareCivicPavement,prepareCivicPlants} from './civic-frontage-geometry.mjs';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Historical street frontage. Native features win over uncertain photo offsets;
// source-opening, unmeasured extents and present-day admission remain explicit.
export function prepareLowFrontage(seed,building,obstacles,earlier){
 const boundary=prepareCivicLatticeBoundary(seed.boundary,obstacles),surfaces=[],walks=[];
 const a=seed.boundary.a,b=seed.boundary.b,axis=boundary.axis||[(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180)/boundary.length,(b[1]-a[1])*111320/boundary.length],normal=[-axis[1],axis[0]];
 const at=(u,v)=>offsetMetres(a,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
 const rect=(L,R,V,Y)=>[[L,V],[R,V],[R,Y],[L,Y],[L,V]].map(([u,v])=>at(u,v));
 const area=rings=>rings.reduce((n,r,j)=>{const o=r[0];return n+(j?-1:1)*Math.abs(r.slice(1).reduce((n,p,i)=>n+(r[i][0]-o[0])*(p[1]-o[1])-(p[0]-o[0])*(r[i][1]-o[1]),0)/2)*110800*111320;},0);
 const add=(id,rings,height,colour,kind)=>{
  const pieces=pc.difference(rings,...obstacles,...earlier.map(s=>s.rings),...boundary.colliders.map(c=>c.rings),...surfaces.map(s=>s.rings)).filter(r=>area(r)>.2);
  for(const[i,rings]of pieces.entries()){
   const surface={id:seed.id+'-'+id+'-'+i,zone:seed.zone,kind,color:colour,rings,floorHeight:height,referenceId:seed.referenceId,dimensionsEstimated:true};surfaces.push(surface);
   walks.push(prepareCivicPavement(surface,{a,b,pavingPattern:'plain',colour,name:'Estimated Finance Drive frontage apron'},height,seed.referenceId));
  }
 };
 // Keep individual concrete runs and a source opening instead of painting the
 // entire compound/pavement. Two deliberately missing slabs retain real gaps.
 const count=Math.ceil(boundary.length/seed.boundary.bayWidth),span=boundary.length/count;
 for(let i=0;i<count;i++)if(!seed.boundary.openPanels.includes(i)&&!seed.missingSlabPanels.includes(i))add('concrete-'+i,[rect(i*span+.02,(i+1)*span-.02,seed.walk.inner,seed.walk.outer)],seed.walk.height,seed.walk.colour,'paving');
 for(const i of seed.boundary.openPanels)add('opening-patch-'+i,[rect(i*span,(i+1)*span,-.7,seed.walk.outer)],seed.patch.height,seed.patch.colour,'earth');
 const plants=prepareCivicPlants([seed.tree]);
 for(const plant of plants)for(const c of plant.colliders)if(obstacles.some(r=>pc.intersection(c.rings,r).length)||walks.some(w=>pc.intersection(c.rings,w.rings).length))throw Error('Low-frontage tree shaft crosses native/public ground: '+c.id);
 const A=building.rings[0][seed.sign.faceIndex],B=building.rings[0][seed.sign.faceIndex+1],dx=(B[0]-A[0])*111320*Math.cos(A[1]*Math.PI/180),dy=(B[1]-A[1])*111320,len=Math.hypot(dx,dy),u=[dx/len,dy/len],n=[-u[1],u[0]],middle=A.map((v,k)=>(v+B[k])/2);
 const geometry={positions:[],colors:[],uv:[],indices:[0,1,2,0,2,3]},[U,V,X,Y]=style.pharmacySign;
 for(const[i,[x,y]]of[[-seed.sign.width/2,-seed.sign.height/2],[seed.sign.width/2,-seed.sign.height/2],[seed.sign.width/2,seed.sign.height/2],[-seed.sign.width/2,seed.sign.height/2]].entries()){
  const p=offsetMetres(middle,u[0]*x+n[0]*.015,u[1]*x+n[1]*.015);geometry.positions.push(p[0],seed.sign.centerHeight+y,p[1]);geometry.colors.push(1,1,1);geometry.uv.push(...[[X,V],[U,V],[U,Y],[X,Y]][i]);
 }
 const mediumGeometry={...geometry,uv:Array(4).fill(style.solid).flat()};
 const photo={position:at(boundary.length*.62,(seed.walk.inner+seed.walk.outer)/2),target:middle,elevation:seed.walk.height};
 return {...seed,boundary,geometry,mediumGeometry,plants,surfaces,walks,surfaceIds:surfaces.map(s=>s.id),photo,retainedGroundAreaM2:surfaces.reduce((n,s)=>n+area(s.rings),0),axis,normal,dimensionsEstimated:true,currentAppearanceVerified:false,publicAdmissionVerified:false};
}
