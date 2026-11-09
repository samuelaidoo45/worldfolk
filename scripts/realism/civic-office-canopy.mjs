import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

const fail=message=>{throw Error('Finance low canopy: '+message)};
const signedArea=points=>{const o=points[0];return points.slice(1).reduce((n,p,i)=>n+(points[i][0]-o[0])*(p[2]-o[2])-(p[0]-o[0])*(points[i][2]-o[2]),0)/2};
function heightClip(points,height,above){
  const out=[];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],A=above?a[1]>=height:a[1]<=height,B=above?b[1]>=height:b[1]<=height;
    if(A)out.push(a);
    if(A!==B){const t=(height-a[1])/(b[1]-a[1]);out.push(a.map((v,k)=>v+(b[k]-v)*t));}
  }
  return out;
}

// Only the two source-visible elevations. The private lower frontage and roof
// access remain closed/unverified; this never adds a walkable roof or columns.
export function prepareOfficeCanopy(seed,building,obstacles=[]){
  if(seed.sourceId!==building.id||building.rings[0].length!==5||
    typeof seed.id!=='string'||typeof seed.referenceId!=='string'||
    !/^[a-z0-9][a-z0-9-]{0,100}$/.test(seed.id)||!/^[a-z0-9][a-z0-9-]{0,100}$/.test(seed.referenceId)||seed.currentAppearanceVerified!==false||seed.publicAdmissionVerified!==false||
    !Array.isArray(seed.faceIndices)||seed.faceIndices.length!==2||seed.faceIndices.some(i=>!Number.isInteger(i)||i<0||i>3)||
    (seed.faceIndices[0]+1)%4!==seed.faceIndices[1]||!Array.isArray(seed.depths)||seed.depths.length!==2||seed.depths.some(d=>!Number.isFinite(d)||d<.5||d>2.5)||
    ![seed.innerHeight,seed.outerHeight,seed.thickness,seed.bandRise].every(Number.isFinite)||
    seed.outerHeight<2.7||seed.innerHeight>3.8||seed.innerHeight-seed.outerHeight<.2||seed.innerHeight-seed.outerHeight>.7||
    seed.thickness<.04||seed.thickness>.12||seed.bandRise<.05||seed.bandRise>.1||
    !Number.isInteger(seed.maxVertices)||seed.maxVertices<1||seed.maxVertices>128||!/^#[0-9a-f]{6}$/i.test(seed.colour))fail('bounded historical native roof required');
  const geometry={positions:[],colors:[],uv:[],indices:[]},surfaces=[],frames=[],edges=new Map(),colliders=[];
  const colour=new T.Color(seed.colour).toArray(),key=p=>p.map(v=>v.toFixed(11)).join(',');
  const addFace=points=>{const start=geometry.positions.length/3;for(const p of points){geometry.positions.push(...p);geometry.colors.push(...colour);geometry.uv.push(...style.solid)}for(let i=1;i<points.length-1;i++)geometry.indices.push(start,start+i,start+i+1)};
  for(const [j,faceIndex] of seed.faceIndices.entries()){
    const a=building.rings[0][faceIndex],b=building.rings[0][faceIndex+1],dx=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);
    let normal=[-dy/L,dx/L];const mid=a.map((v,k)=>(v+b[k])/2);if(areaInside(offsetMetres(mid,...normal),building.rings))normal=normal.map(v=>-v);
    const A=offsetMetres(a,normal[0]*seed.depths[j],normal[1]*seed.depths[j]),B=offsetMetres(b,normal[0]*seed.depths[j],normal[1]*seed.depths[j]);
    frames.push({faceIndex,normal,a,b,outerA:A,outerB:B});
    surfaces.push([[a[0],seed.innerHeight,a[1]],[b[0],seed.innerHeight,b[1]],[B[0],seed.outerHeight,B[1]],[A[0],seed.outerHeight,A[1]]]);
  }
  const [N,E]=frames,n=N.normal,e=E.normal,det=n[0]*e[1]-n[1]*e[0];if(Math.abs(det)<.5)fail('ambiguous native corner');
  const x=(seed.depths[0]*e[1]-n[1]*seed.depths[1])/det,y=(n[0]*seed.depths[1]-seed.depths[0]*e[0])/det,C=offsetMetres(N.b,x,y);
  const corner=[N.b[0],seed.innerHeight,N.b[1]],A=[N.outerB[0],seed.outerHeight,N.outerB[1]],B=[E.outerA[0],seed.outerHeight,E.outerA[1]],M=[C[0],seed.outerHeight,C[1]];
  surfaces.push([corner,A,M],[corner,M,B]);
  const footprint=pc.union(...surfaces.map(poly=>{const r=poly.map(p=>[p[0],p[2]]);r.push(r[0]);return [r]}));
  for(const rings of footprint)for(const mask of obstacles)if(pc.intersection(rings,mask).length)fail('native building/road conflict');
  for(const points of surfaces){
    if(signedArea(points)<0)points.reverse();
    addFace(points);addFace(points.map(p=>[p[0],p[1]-seed.thickness,p[2]]).reverse());
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length],id=[key(a),key(b)].sort().join('|');
      if(edges.has(id))edges.delete(id);else edges.set(id,[a,b]);
    }
    const low=Math.min(...points.map(p=>p[1])),high=Math.max(...points.map(p=>p[1])),count=Math.ceil((high-low)/seed.bandRise-1e-9);
    for(let band=0;band<count;band++){
      const lo=low+(high-low)*band/count,hi=low+(high-low)*(band+1)/count,poly=heightClip(heightClip(points,lo,true),hi,false);
      if(poly.length<3||Math.abs(signedArea(poly))*111320**2*Math.cos(poly[0][2]*Math.PI/180)<1e-5)continue;
      const ring=poly.map(p=>[p[0],p[2]]);ring.push(ring[0]);
      colliders.push({id:seed.id+':ceiling:'+colliders.length,rings:[ring],minHeight:Math.min(...poly.map(p=>p[1]))-seed.thickness,height:Math.max(...poly.map(p=>p[1])),noDoor:true,ceilingEnvelope:true});
    }
  }
  for(const[a,b]of edges.values())addFace([a,b,[b[0],b[1]-seed.thickness,b[2]],[a[0],a[1]-seed.thickness,a[2]]]);
  if(geometry.positions.length/3>seed.maxVertices||colliders.length>48)fail('declared geometry/collision bounds exceeded');
  return {...seed,frames,surfaces,footprint,geometry,colliders,rawVertices:geometry.positions.length/3,maximumCeilingEnvelopeRise:seed.bandRise,walkable:false,dimensionsEstimated:true};
}
