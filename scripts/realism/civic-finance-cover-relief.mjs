import {supportFrondGeometry} from './civic-frond-support.mjs';
import * as T from '../../public/game/three.module.js';
import pc from 'polygon-clipping';
import {offsetMetres} from '../../public/game/motion.js';
import {prepareCivicPavement} from './civic-frontage-geometry.mjs';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

const empty=()=>({positions:[],indices:[],colors:[],uv:[]});
// One observed sloping cover and selected flexible fallen fronds. The same
// plane transforms both the prepared mesh and the existing shared ramp solver.
// No image pixels, new material or runtime clipping is required.
export function prepareFinanceCoverRelief(seed,wall,obstacles,retainedSolids=[],supportSurfaces=[]){
  if(seed.id!=='finance-cover-relief'||seed.zone!=='finance'||seed.referenceId!=='finance-cover-relief-2016'
    ||seed.ownerSourceId!==16546541||seed.anchorSourceId!==1215731864||wall.ownerSourceId!==16546541
    ||wall.anchorSourceId!==1215731864||!Array.isArray(seed.fallenFronds)||seed.fallenFronds.length!==3
    ||JSON.stringify(seed.supersedesGroundPieceIds)!=='["loose-fragment-west"]')throw Error('Cover relief requires its bound historical source');
  const checkPoint=([u,v,y=0])=>{
    if(![u,v,y].every(Number.isFinite)||u<19.2||u>24||v<.28||v>2.48||y<0||y>.6)throw Error('Cover relief lies outside selected source interval');
  };
  const at=(u,v)=>offsetMetres(wall.a,wall.axis[0]*u+wall.normal[0]*v,wall.axis[1]*u+wall.normal[1]*v);
  const c=seed.cover;
  if(!Array.isArray(c.localRing)||c.localRing.length<4||c.localRing.length>9
    ||JSON.stringify(c.localRing[0])!==JSON.stringify(c.localRing.at(-1)))throw Error('Broken cover requires a closed bounded polygon');
  c.localRing.forEach(checkPoint);
  if(![c.lowV,c.highV,c.lowTop,c.highTop,c.thickness].every(Number.isFinite)
    ||c.lowV<=c.highV||c.lowV-c.highV>.9||c.lowV-c.highV<.4||c.lowTop<.1||c.lowTop>.2
    ||c.highTop<=c.lowTop||c.highTop>.55||c.thickness<.04||c.thickness>.1
    ||(c.highTop-c.lowTop)/(c.lowV-c.highV)>.8||!/^#[0-9a-f]{6}$/i.test(c.colour))throw Error('Broken cover slope/dimensions exceed source bound');
  if(c.localRing.some(p=>p[1]<c.highV||p[1]>c.lowV))throw Error('Cover polygon exceeds its slope plane');
  const rings=[c.localRing.map(p=>at(...p))];
  for(const mask of [...obstacles,...wall.colliders.map(x=>x.rings),...retainedSolids.map(x=>x.rings)]){
    if(pc.intersection(rings,mask).length)throw Error('Whole tilted cover conflicts with retained native/source solid');
  }
  const id=seed.id+'-'+c.id,walk=prepareCivicPavement({id,zone:seed.zone,rings},
    {a:wall.a,b:wall.b,pavingPattern:'plain',colour:c.colour,name:'Finance Drive historical tilted broken cover'},(c.highTop+c.lowTop)/2,seed.referenceId);
  const plane=p=>{
    const dx=(p[0]-wall.a[0])*111320*Math.cos(wall.a[1]*Math.PI/180),dy=(p[1]-wall.a[1])*111320;
    const v=dx*wall.normal[0]+dy*wall.normal[1];
    return c.lowTop+(c.lowV-v)/(c.lowV-c.highV)*(c.highTop-c.lowTop);
  };
  const g=walk.geometry,topCount=g.topVertexCount,topFaces=g.indices.length-(rings[0].length-1)*6;
  for(let i=0;i<g.positions.length;i+=3){
    const top=plane([g.positions[i],g.positions[i+2]]),isTop=g.positions[i+1]!==0;
    g.positions[i+1]=top-(isTop?0:c.thickness);
    if(i/3<topCount){
      const p=c.localRing;const uMin=Math.min(...p.map(x=>x[0])),uMax=Math.max(...p.map(x=>x[0]));
      const east=(g.positions[i]-wall.a[0])*111320*Math.cos(wall.a[1]*Math.PI/180),north=(g.positions[i+2]-wall.a[1])*111320;
      const u=east*wall.axis[0]+north*wall.axis[1],v=east*wall.normal[0]+north*wall.normal[1];
      const [s,t,S,U]=style.closeGround;
      g.uv[i/3*2]=s+Math.max(0,Math.min(1,(u-uMin)/(uMax-uMin)))*(S-s);
      g.uv[i/3*2+1]=t+Math.max(0,Math.min(1,(v-c.highV)/(c.lowV-c.highV)))*(U-t);
    }
  }
  // The elevated end has a real underside, not an invisible vertical wedge.
  const bottomStart=g.positions.length/3;
  for(let i=0;i<topCount;i++){
    g.positions.push(g.positions[i*3],g.positions[i*3+1]-c.thickness,g.positions[i*3+2]);
    g.colors.push(...g.colors.slice(i*3,i*3+3));g.uv.push(...style.solid);
  }
  for(let i=0;i<topFaces;i+=3)g.indices.push(bottomStart+g.indices[i],bottomStart+g.indices[i+2],bottomStart+g.indices[i+1]);
  const nav=walk.navigation.surfaces[0],localNormal=[wall.normal[0]*Math.cos(walk.frame.rotation*Math.PI/180)+wall.normal[1]*Math.sin(walk.frame.rotation*Math.PI/180),wall.normal[0]*Math.sin(walk.frame.rotation*Math.PI/180)-wall.normal[1]*Math.cos(walk.frame.rotation*Math.PI/180)];
  const centre=at((Math.min(...c.localRing.map(p=>p[0]))+Math.max(...c.localRing.map(p=>p[0])))/2,(c.lowV+c.highV)/2),mid=plane(centre);
  const e=(centre[0]-walk.frame.position[0])*111320*Math.cos(walk.frame.position[1]*Math.PI/180),n=(centre[1]-walk.frame.position[1])*111320,a=walk.frame.rotation*Math.PI/180;
  Object.assign(nav,{x:e*Math.cos(a)+n*Math.sin(a),z:e*Math.sin(a)-n*Math.cos(a),w:c.lowV-c.highV,d:walk.frame.width,angle:Math.atan2(-localNormal[1],-localNormal[0]),y:mid,rise:c.highTop-c.lowTop,base:mid-c.thickness,kind:'ramp'});
  walk.frame.height=mid;walk.collisionHeight=c.highTop;walk.collisionMinHeight=c.lowTop-c.thickness;walk.slopeEstimated=true;walk.weatheringEstimated=true;
  walk.mediumGeometry={...g,uv:Array(g.positions.length/3).fill(style.solid).flat()};
  const geometry=empty(),mediumGeometry=empty();
  const quad=(out,ps,colour)=>{
    const start=out.positions.length/3,rgb=new T.Color(colour).toArray();
    for(const point of ps){const p=at(point[0],point[1]);out.positions.push(p[0],point[2],p[1]);out.colors.push(...rgb);out.uv.push(...style.solid);}
    out.indices.push(start,start+1,start+2,start,start+2,start+3);
  };
  const ribbon=(out,a,b,width,colour)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);if(L<.01)throw Error('Degenerate fallen frond segment');
    const n=[-dy/L*width/2,dx/L*width/2];
    quad(out,[[a[0]+n[0],a[1]+n[1],a[2]],[a[0]-n[0],a[1]-n[1],a[2]],[b[0]-n[0],b[1]-n[1],b[2]],[b[0]+n[0],b[1]+n[1],b[2]]],colour);
  };
  for(const frond of seed.fallenFronds){
    if(!/^[a-z-]+$/.test(frond.id)||!Array.isArray(frond.spine)||frond.spine.length!==4||!Number.isFinite(frond.width)||frond.width<.15||frond.width>.45)throw Error('Fallen frond exceeds bounded source form');
    frond.spine.forEach(checkPoint);
    for(const out of [geometry,mediumGeometry])for(let i=1;i<frond.spine.length;i++)ribbon(out,frond.spine[i-1],frond.spine[i],.035,'#8a7356');
    for(const [out,count] of [[geometry,21],[mediumGeometry,7]])for(let i=0;i<count;i++){
      const t=(i+.5)/count,segment=Math.min(2,Math.floor(t*3)),u=t*3-segment,a=frond.spine[segment],b=frond.spine[segment+1],centre=a.map((v,k)=>v+(b[k]-v)*u),dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy);
      for(const side of [-1,1]){
        const reach=frond.width*Math.sin(Math.PI*t)*side,tip=[centre[0]-dy/L*reach+dx/L*.14,centre[1]+dx/L*reach+dy/L*.14,Math.max(.025,centre[2]-.025)];
        checkPoint(tip);ribbon(out,centre,tip,out===geometry?.022:.052,i%2?'#907c5e':'#a18b69');
      }
    }
  }
  if(geometry.positions.length/3+g.positions.length/3>600||mediumGeometry.positions.length/3+g.positions.length/3>300)throw Error('Cover relief exceeds fixed geometry allowance');
  const supports=[...supportSurfaces.map(s=>({rings:s.rings,heightAt:()=>s.floorHeight||0})),{rings,heightAt:plane}];
  const supported=supportFrondGeometry(geometry,supports),supportedMedium=supportFrondGeometry(mediumGeometry,supports);
  return {...seed,geometry:supported.geometry,mediumGeometry:supportedMedium.geometry,frondSupport:{near:supported.summary,medium:supportedMedium.summary},walks:[walk],groundExclusions:[{id,rings}],bounds:[Math.min(...rings[0].map(p=>p[0])),Math.min(...rings[0].map(p=>p[1])),Math.max(...rings[0].map(p=>p[0])),Math.max(...rings[0].map(p=>p[1]))],slope:{lowTop:c.lowTop,highTop:c.highTop,rise:c.highTop-c.lowTop,run:c.lowV-c.highV},dimensionsEstimated:true,currentAppearanceVerified:false,frondsSolid:false,publicAdmissionVerified:false};
}
