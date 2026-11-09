import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
import {prepareCivicBranchTree} from './civic-branch-tree.mjs';

const empty=()=>({positions:[],indices:[],colors:[],uv:[]});
function append(target,source){
  const base=target.positions.length/3;
  for(const k of ['positions','colors','uv'])target[k].push(...source[k]);
  target.indices.push(...source.indices.map(i=>i+base));
}
function geoPaint(mesh,position,colour){
  const out=empty(),p=mesh.attributes.position,c=new T.Color(colour).toArray();
  for(let i=0;i<p.count;i++){
    const q=offsetMetres(position,p.getX(i),-p.getZ(i));
    out.positions.push(q[0],p.getY(i),q[1]);out.colors.push(...c);out.uv.push(...style.solid);
  }
  out.indices.push(...(mesh.index?[...mesh.index.array]:Array.from({length:p.count},(_,i)=>i)));
  mesh.dispose();return out;
}

// Original source-bound foreground cylinder. Hidden lower body meets the same
// ground datum as collision; this is an explicit estimate, never a surveyed
// footing or a working water supply. No manufacturer image/brand is reproduced.
function prepareGroundTank(seed){
  if(!/^[a-z0-9-]+$/.test(seed.id)||!Array.isArray(seed.position)||seed.position.length!==2||!seed.position.every(Number.isFinite)
    ||!Number.isFinite(seed.radius)||seed.radius<.3||seed.radius>2||!Number.isFinite(seed.height)||seed.height<1||seed.height>4
    ||seed.baseHeight!==0||seed.baseObserved!==false||!/^#[0-9a-f]{6}$/i.test(seed.colour))throw Error('Invalid bounded historical ground tank');
  const r=seed.radius,h=seed.height;
  const profile=[[0,0],[r*.92,0],[r,.12],[r,h*.57]];
  for(let i=0;i<5;i++){const y=h*(.59+i*.065);profile.push([r,y],[r+.025,y+.025],[r,y+.055]);}
  profile.push([r,h*.90],[r*.82,h*.96],[r*.26,h*.98],[r*.26,h],[0,h]);
  const medium=[[0,0],[r*.92,0],[r,.12],[r,h*.90],[r*.82,h*.96],[r*.26,h*.98],[r*.26,h],[0,h]];
  const geometry=geoPaint(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),12),seed.position,seed.colour);
  const mediumGeometry=geoPaint(new T.LatheGeometry(medium.map(p=>new T.Vector2(...p)),8),seed.position,seed.colour);
  // Circumscribed height bands contain the actual curved mesh at both LODs.
  // The upper shoulder narrows, rather than becoming a ground-to-sky box.
  const levels=[0,.75,1.5,2.25,h*.90,h*.96,h*.98,h],colliders=[];
  const radiusAt=y=>{
    const values=[];
    for(let i=1;i<profile.length;i++){
      const [a,b]=[profile[i-1],profile[i]];
      if(y>=a[1]-1e-9&&y<=b[1]+1e-9)values.push(b[1]===a[1]?Math.max(a[0],b[0]):a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]));
    }
    return Math.max(...values,0);
  };
  for(let i=1;i<levels.length;i++){
    const bottom=levels[i-1],top=levels[i],radius=Math.max(radiusAt(bottom),radiusAt(top),...profile.filter(p=>p[1]>=bottom&&p[1]<=top).map(p=>p[0]));
    const ring=Array.from({length:13},(_,j)=>offsetMetres(seed.position,Math.sin(j*Math.PI/6)*radius/Math.cos(Math.PI/12),Math.cos(j*Math.PI/6)*radius/Math.cos(Math.PI/12)));
    ring[12]=[...ring[0]];
    colliders.push({id:seed.id+'-band-'+i,rings:[ring],minHeight:bottom,height:top,noDoor:true});
  }
  return {...seed,profile,geometry,mediumGeometry,colliders,dimensionsEstimated:true};
}

export function prepareFinanceWesternNature(seed){
  if(seed.id!=='finance-west-nature'||seed.zone!=='west-south'||seed.referenceId!=='finance-west-tree-tank-2024')throw Error('Unbound western nature source');
  const plant=prepareCivicBranchTree(seed.tree),tank=prepareGroundTank(seed.tank),geometry=empty(),mediumGeometry=empty();
  append(geometry,plant.geometry);append(geometry,tank.geometry);append(mediumGeometry,tank.mediumGeometry);
  const colliders=[...plant.colliders,...tank.colliders];
  // Only near-ground wood cuts the surface. Projecting high branches onto
  // floors would remove a large walkable patch underneath the canopy.
  const groundExclusions=colliders.filter(c=>c.minHeight<.245);
  const points=[...geometry.positions,...plant.groups.wood.positions,...plant.mediumGroups.leaf.positions];
  let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity,maxHeight=0;
  for(let i=0;i<points.length;i+=3){west=Math.min(west,points[i]);east=Math.max(east,points[i]);south=Math.min(south,points[i+2]);north=Math.max(north,points[i+2]);maxHeight=Math.max(maxHeight,points[i+1]);}
  const nearVertices=geometry.positions.length/3+plant.groups.wood.positions.length/3;
  if(nearVertices>1400||maxHeight>11)throw Error('Western nature exceeds bounded construction allowance');
  return {id:seed.id,zone:seed.zone,referenceId:seed.referenceId,plants:[plant],tank,geometry,mediumGeometry,colliders,groundExclusions,
    bounds:[west,south,east,north],maxHeight,counts:{trees:1,tanks:1,nearVertices,colliders:colliders.length},
    currentAppearanceVerified:false,dimensionsEstimated:true,publicAdmissionVerified:false,sourceGaps:seed.held};
}
