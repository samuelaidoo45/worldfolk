import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Estimated historical wall bays. Hold a complete conflicting bay instead of
// moving native lanes/buildings or leaving tiny disconnected clipping remnants.
export function prepareCivicLatticeBoundary(seed,obstacles){
 const geometry={positions:[],colors:[],uv:[],indices:[]},colliders=[],heldPanels=[],panels=[],latticeRanges=[];
 const east=(seed.b[0]-seed.a[0])*111320*Math.cos(seed.a[1]*Math.PI/180),north=(seed.b[1]-seed.a[1])*111320,length=Math.hypot(east,north),axis=[east/length,north/length],normal=[-axis[1],axis[0]];
 const at=(u,v)=>offsetMetres(seed.a,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
 const rect=(u0,u1,width)=>[[u0,-width/2],[u1,-width/2],[u1,width/2],[u0,width/2],[u0,-width/2]].map(([u,v])=>at(u,v));
 const face=(points,colour,tex)=>{const start=geometry.positions.length/3,c=new T.Color(colour).toArray();for(const[i,[u,y,v]]of points.entries()){const p=at(u,v);geometry.positions.push(p[0],y,p[1]);geometry.colors.push(...c);geometry.uv.push(...(tex?.[i]||style.solid));}geometry.indices.push(start,start+1,start+2,start,start+2,start+3);};
 const box=(id,u0,u1,y0,y1,width,colour=seed.colour)=>{
  const z0=-width/2,z1=width/2;
  face([[u0,y0,z0],[u1,y0,z0],[u1,y1,z0],[u0,y1,z0]],colour);face([[u1,y0,z1],[u0,y0,z1],[u0,y1,z1],[u1,y1,z1]],colour);
  face([[u0,y0,z1],[u0,y0,z0],[u0,y1,z0],[u0,y1,z1]],colour);face([[u1,y0,z0],[u1,y0,z1],[u1,y1,z1],[u1,y1,z0]],colour);
  face([[u0,y1,z0],[u1,y1,z0],[u1,y1,z1],[u0,y1,z1]],colour);face([[u0,y0,z1],[u1,y0,z1],[u1,y0,z0],[u0,y0,z0]],colour);
  colliders.push({id:seed.id+':'+id,rings:[rect(u0,u1,width)],minHeight:y0,height:y1,noDoor:true});
 };
 const blocked=ring=>obstacles.some(p=>pc.intersection([ring],p).length),count=Math.ceil(length/seed.bayWidth),kept=new Set();
 for(let i=0;i<count;i++){
  const u0=i*length/count,u1=(i+1)*length/count,ring=rect(u0,u1,seed.width);
  if(seed.openPanels?.includes(i)){heldPanels.push({id:seed.id+':panel:'+i,rings:[ring],reason:'historical-estimated-opening'});continue;}
  if(blocked(ring)){heldPanels.push({id:seed.id+':panel:'+i,rings:[ring],reason:'native-building-or-lane-intersection'});continue;}
  box('panel:'+i,u0,u1,0,seed.height,seed.width);panels.push({a:at(u0,0),b:at(u1,0),rings:[ring]});kept.add(i);kept.add(i+1);
  const [u,v,U,V]=style[seed.atlasRegion||'lattice'],start=geometry.positions.length/3;
  face([[u0,seed.latticeBase,-seed.width/2-.002],[u1,seed.latticeBase,-seed.width/2-.002],[u1,seed.latticeTop,-seed.width/2-.002],[u0,seed.latticeTop,-seed.width/2-.002]],'#ffffff',[[u,v],[U,v],[U,V],[u,V]]);
  face([[u1,seed.latticeBase,seed.width/2+.002],[u0,seed.latticeBase,seed.width/2+.002],[u0,seed.latticeTop,seed.width/2+.002],[u1,seed.latticeTop,seed.width/2+.002]],'#ffffff',[[u,v],[U,v],[U,V],[u,V]]);
  latticeRanges.push([start,geometry.positions.length/3]);
 }
 for(const i of kept){const u=i*length/count,ring=rect(u-seed.postWidth/2,u+seed.postWidth/2,seed.postWidth);if(!blocked(ring))box('post:'+i,u-seed.postWidth/2,u+seed.postWidth/2,0,seed.postHeight,seed.postWidth,seed.postColour);}
 const mediumGeometry={...geometry,colors:[...geometry.colors],uv:[...geometry.uv]},c=new T.Color(seed.colour).toArray();
 for(const[start,end]of latticeRanges)for(let i=start;i<end;i++){mediumGeometry.colors.splice(i*3,3,...c);mediumGeometry.uv.splice(i*2,2,...style.solid);}
 return {...seed,length,geometry,mediumGeometry,colliders,panels,heldPanels,retainedPanelLength:panels.reduce((n,p)=>n+Math.hypot((p.b[0]-p.a[0])*110800,(p.b[1]-p.a[1])*111320),0)};
}
