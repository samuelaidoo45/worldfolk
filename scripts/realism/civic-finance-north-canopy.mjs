import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
import {prepareNativeFlatRoof} from './native-hip-roof.mjs';

// January 2016 entrance canopy only. The glazed office, perforated compound
// wall and obscuring trees are separate objects, not this native plate's walls.
export function prepareFinanceNorthCanopy(seed, building) {
  if (seed.sourceId !== 1215731844 || building.id !== seed.sourceId
    || seed.referenceId !== 'finance-north-entry-canopy-2016' || seed.frontFace !== 1
    || seed.parentSourceId !== 16546541 || seed.parentFace !== 18) {
    throw Error('Northern canopy requires its own native/source/face binding');
  }
  if (building.rings.length !== 1 || building.rings[0].length !== 5
    || building.wallHeight !== 3 || (building.sourceWallHeight ?? 4) !== 4) {
    throw Error('Northern canopy retains the native rectangle and original4m source height and estimated3m model');
  }
  const ring = building.rings[0], a = ring[1], b = ring[2];
  const dx = (b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180), dy=(b[1]-a[1])*111320;
  const length=Math.hypot(dx,dy), axis=[dx/length,dy/length];
  if (!Number.isFinite(length) || length < 7 || length > 10) throw Error('Canopy face outside native bound');
  let normal=[-axis[1],axis[0]];
  const middle=a.map((v,k)=>(v+b[k])/2);
  if(areaInside(offsetMetres(middle,...normal),building.rings))normal=normal.map(v=>-v);
  const at=(u,v)=>offsetMetres(a,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
  const geometry={positions:[],colors:[],uv:[],indices:[]}, posts=[];
  const slabBottom=2.85, slabTop=3.1, width=.16, inset=.20;
  const colour=new T.Color('#88634b').toArray();
  const quad=points=>{
    const start=geometry.positions.length/3;
    for(const p of points){geometry.positions.push(...p);geometry.colors.push(...colour);geometry.uv.push(...style.solid);}
    geometry.indices.push(start,start+1,start+2,start,start+2,start+3);
  };
  // Only the three source-visible front supports are prepared. Hidden rear
  // structure remains unresolved; no guessed full colonnade or interior.
  for(const [i,fraction] of [.12,.50,.88].entries()){
    const u=length*fraction,h=width/2;
    const outline=[[u-h,-inset-h],[u+h,-inset-h],[u+h,-inset+h],[u-h,-inset+h],[u-h,-inset-h]].map(([u,v])=>at(u,v));
    if(!outline.every(p=>areaInside(p,building.rings)))throw Error('Canopy support exceeds native plate');
    const points=outline.slice(0,4), q=(j,y)=>[points[j][0],y,points[j][1]];
    for(let j=0;j<4;j++)quad([q(j,0),q((j+1)%4,0),q((j+1)%4,slabBottom),q(j,slabBottom)]);
    quad([q(0,slabBottom),q(1,slabBottom),q(2,slabBottom),q(3,slabBottom)]);
    posts.push({id:'finance-north-canopy-post-'+i,rings:[outline],minHeight:0,height:slabBottom,noDoor:true});
  }
  const roof={...prepareNativeFlatRoof(building),referenceIds:[seed.referenceId],sourceBodyHeightMetres:4,
    collisionTopMetres:slabTop,pitchUnresolved:true,currentAppearanceVerified:false};
  const roofCollider={id:'finance-north-canopy-roof',rings:building.rings,minHeight:slabBottom,height:slabTop,noDoor:true};
  return {...seed,frame:{a,b,axis,normal,length},geometry,mediumGeometry:structuredClone(geometry),posts,
    roof,slabBottom,slabTop,roofCollider,colliders:[...posts,roofCollider],
    sourceBodyHeightMetres:4,modelBodyHeightMetres:3,dimensionsEstimated:true,publicAdmissionVerified:false,currentAppearanceVerified:false,
    sourceGaps:['January2016 historical capture; no current-condition certification.',
      'Three visible brown supports, spacing/width/slab depth/height estimated; lower feet obscured by the separate wall.',
      'Native4m source retained separately from estimated3m model; exact height, roof pitch/curvature and hidden rear supports remain unresolved.',
      'Separate parent office glazing, compound wall/gates, trees, private admission and current occupant are not copied onto this plate.']};
}
