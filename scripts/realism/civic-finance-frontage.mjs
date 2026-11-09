import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {prepareCivicPavement} from './civic-frontage-geometry.mjs';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Historical street observation. All dimensions/fractions are estimates, not
// a current wall/slab census. No negative terrain or underground network inferred.
export function prepareFinanceFrontage(seed,building,obstacles,earlier){
 const a=building.rings[0][seed.faceIndex],b=building.rings[0][seed.faceIndex+1],dx=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(b[1]-a[1])*111320,length=Math.hypot(dx,dy),axis=[dx/length,dy/length],mid=a.map((v,k)=>(v+b[k])/2);
 let normal=[-axis[1],axis[0]];if(areaInside(offsetMetres(mid,...normal),building.rings))normal=normal.map(v=>-v);
 const at=(u,out)=>offsetMetres(a,axis[0]*u+normal[0]*out,axis[1]*u+normal[1]*out),rect=(u0,u1,v0,v1)=>[[u0,v0],[u1,v0],[u1,v1],[u0,v1],[u0,v0]].map(([u,v])=>at(u,v));
 const geometry={positions:[],colors:[],uv:[],indices:[]},latticeRanges=[];
 const face=(points,colour,tex)=>{const start=geometry.positions.length/3,c=new T.Color(colour).toArray();for(const[i,[u,y,out]]of points.entries()){const p=at(u,out);geometry.positions.push(p[0],y,p[1]);geometry.colors.push(...c);geometry.uv.push(...(tex?.[i]||style.solid));}geometry.indices.push(start,start+1,start+2,start,start+2,start+3);};
 const front=seed.boundaryOutset+seed.wallWidth/2,back=seed.boundaryOutset-seed.wallWidth/2,H=seed.wallHeight,wallRing=rect(0,length,back,front);
 if(obstacles.some(r=>pc.intersection([wallRing],r).length))throw Error('Finance boundary crosses retained native building/road');
 // Closed thin wall with a neutral unobserved back. The base is buried in the
 // shared flat ground; no unseen bottom faces. Piers are shallow finish strips,
 // not an invented measured projection or a row of invisible collision boxes.
 face([[0,0,front],[length,0,front],[length,H,front],[0,H,front]],seed.colour);
 face([[length,0,back],[0,0,back],[0,H,back],[length,H,back]],seed.colour);
 face([[0,0,back],[0,0,front],[0,H,front],[0,H,back]],seed.colour);
 face([[length,0,front],[length,0,back],[length,H,back],[length,H,front]],seed.colour);
 face([[0,H,front],[length,H,front],[length,H,back],[0,H,back]],seed.colour);
 const bays=Math.ceil(length/seed.bayWidth),bay=length/bays,[U,V,X,Y]=style.financeWall;
 for(let i=0;i<bays;i++){
  const start=geometry.positions.length/3;
  face([[i*bay,0,front+.002],[(i+1)*bay,0,front+.002],[(i+1)*bay,H,front+.002],[i*bay,H,front+.002]],'#ffffff',[[U,V],[X,V],[X,Y],[U,Y]]);latticeRanges.push([start,geometry.positions.length/3]);
 }
 const mediumGeometry={...geometry,colors:[...geometry.colors],uv:[...geometry.uv]},pale=new T.Color(seed.colour).toArray();
 for(const[start,end]of latticeRanges)for(let i=start;i<end;i++){mediumGeometry.colors.splice(i*3,3,...pale);mediumGeometry.uv.splice(i*2,2,...style.solid);}
 const area=rings=>rings.reduce((n,r,i)=>{const o=r[0];return n+(i?-1:1)*Math.abs(r.slice(1).reduce((a,p,j)=>a+(r[j][0]-o[0])*(p[1]-o[1])-(p[0]-o[0])*(r[j][1]-o[1]),0)/2)*110800*111320;},0);
 const exclusions=[...obstacles,...earlier.map(s=>s.rings),[wallRing]],surfaces=[],walks=[],retained=[];
 const add=(id,rings,height,colour,kind='paving')=>{
  const parts=pc.difference(rings,...exclusions).filter(r=>area(r)>=.05),ids=[];
  for(const[ i,polygon]of parts.entries()){
   const s={id:seed.id+'-'+id+'-'+i,zone:seed.zone,kind,materialKind:kind==='open-drain'?'soil':undefined,color:colour,rings:polygon,floorHeight:height,referenceId:seed.referenceId,dimensionsEstimated:true};surfaces.push(s);ids.push(s.id);
   walks.push(prepareCivicPavement(s,{a,b,pavingPattern:'plain',colour,name:'Finance Drive '+id},height,seed.referenceId));
  }
  retained.push({id,areaM2:parts.reduce((n,r)=>n+area(r),0),surfaceIds:ids});return parts;
 };
 const covered=seed.coveredFractions.map(([u,v])=>[rect(u*length,v*length,seed.channelInner,seed.channelOuter)]);
 add('footway',[rect(0,length,front,seed.innerKerb)],seed.walkHeight,seed.footwayColour);
 add('inner-kerb',[rect(0,length,seed.innerKerb,seed.channelInner)],seed.walkHeight,seed.concreteColour);
 add('outer-kerb',[rect(0,length,seed.channelOuter,seed.outerKerb)],seed.walkHeight,seed.concreteColour);
 const open=pc.difference([rect(0,length,seed.channelInner,seed.channelOuter)],...covered);
 for(const[i,rings]of open.entries())add('open-channel-'+i,rings,seed.invertHeight,seed.channelColour,'open-drain');
 covered.forEach((rings,i)=>add('cover-run-'+i,rings,seed.walkHeight,seed.concreteColour,'covered-drain'));
 // Loose slabs are small walkable low platforms, not full-height obstacles.
 for(const[i,s]of seed.looseSlabs.entries())add('loose-cover-'+i,[rect(s.fraction*length-s.length/2,s.fraction*length+s.length/2,s.outset-s.width/2,s.outset+s.width/2)],seed.walkHeight+s.rise,seed.concreteColour,'loose-cover');
 // Omit only skirt faces completely buried in an equal/higher neighbouring
 // solid. Visible channel walls, loose-slab edges and every floor top remain.
 // This is offline construction cleanup, not looser footprint/height tolerance.
 let buriedSkirtFacesOmitted=0;
 for(const w of walks){
  const g=w.geometry,drop=new Set(),neighbours=[...surfaces.filter(s=>s.id!==w.id&&s.floorHeight>=w.frame.height-1e-8).map(s=>s.rings),[wallRing]];
  for(let j=g.topVertexCount;j<g.positions.length/3;j+=4){
   const A=[g.positions[j*3],g.positions[j*3+2]],B=[g.positions[(j+1)*3],g.positions[(j+1)*3+2]],ex=(B[0]-A[0])*111320*Math.cos(A[1]*Math.PI/180),ny=(B[1]-A[1])*111320,L=Math.hypot(ex,ny);if(L<.02)continue;
   const u=[ex/L,ny/L],mid=A.map((v,k)=>(v+B[k])/2);let n=[-u[1],u[0]];if(areaInside(offsetMetres(mid,n[0]*.003,n[1]*.003),w.rings))n=n.map(v=>-v);
   const P=offsetMetres(A,u[0]*.003,u[1]*.003),Q=offsetMetres(B,-u[0]*.003,-u[1]*.003),probe=[offsetMetres(P,n[0]*.002,n[1]*.002),offsetMetres(Q,n[0]*.002,n[1]*.002),offsetMetres(Q,n[0]*.004,n[1]*.004),offsetMetres(P,n[0]*.004,n[1]*.004)];probe.push(probe[0]);
   if(pc.difference([probe],...neighbours).reduce((sum,r)=>sum+area(r),0)>1e-6)continue;
   for(let k=0;k<4;k++)drop.add(j+k);buriedSkirtFacesOmitted++;
  }
  if(drop.size){const ids=Array.from({length:g.positions.length/3},(_,i)=>i).filter(i=>!drop.has(i)),map=new Map(ids.map((old,i)=>[old,i])),indices=[];for(let i=0;i<g.indices.length;i+=3)if(!drop.has(g.indices[i]))indices.push(...g.indices.slice(i,i+3).map(j=>map.get(j)));for(const[key,stride]of[['positions',3],['colors',3],['uv',2]])g[key]=ids.flatMap(i=>g[key].slice(i*stride,i*stride+stride));g.indices=indices;}
 }
 const position=at(length*seed.watchFraction,(front+seed.innerKerb)/2),target=at(length*seed.watchFraction,seed.boundaryOutset);
 return {...seed,length,axis,normal,frontEdge:[a,b],boundaryRing:wallRing,bays,geometry,mediumGeometry,colliders:[{id:seed.id+':boundary',rings:[wallRing],minHeight:0,height:H,noDoor:true}],surfaces,walks,surfaceIds:surfaces.map(s=>s.id),retained,buriedSkirtFacesOmitted,photo:{position,target,elevation:seed.walkHeight},unverifiedBelowDatum:true,estimatedShallowVisibleDepth:seed.walkHeight-seed.invertHeight,publicAdmissionVerified:false};
}
