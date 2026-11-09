import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
import {prepareCivicBranchTree} from './civic-branch-tree.mjs';

// Offline polygon floors and UV tiles. Concave corners and holes retain the
// same geographic rings for rendering, stepping and authoritative save checks.
export function prepareCivicPavement(surface,seed,height,referenceId,originRings=surface.rings){
  const ps=originRings[0].slice(0,-1),position=[0,1].map(k=>ps.reduce((n,p)=>n+p[k],0)/ps.length),sx=111320*Math.cos(position[1]*Math.PI/180);
  const angle=Math.atan2((seed.b[1]-seed.a[1])*111320,(seed.b[0]-seed.a[0])*sx),c=Math.cos(angle),s=Math.sin(angle);
  const local=p=>{const e=(p[0]-position[0])*sx,n=(p[1]-position[1])*111320;return[e*c+n*s,e*s-n*c];};
  const geo=([x,y,z])=>[position[0]+(x*c+z*s)/sx,y,position[1]+(x*s-z*c)/111320];
  const rings=surface.rings.map(r=>r.map(local)),xs=rings.flat().map(p=>p[0]),zs=rings.flat().map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const frame={id:'civic-raised-'+surface.id,name:seed.name||'Starlets raised pavement',position,rotation:angle*180/Math.PI,width:maxX-minX,depth:maxZ-minZ,height,replacesGround:true};
  const positions=[],uv=[],indices=[],colors=[],color=new T.Color(seed.colour||'#aaa79b').toArray();
  const append=(points,tex,faces)=>{const start=positions.length/3;for(const [i,p]of points.entries()){positions.push(...geo(p));uv.push(...tex[i]);colors.push(...color);}indices.push(...faces.map(i=>i+start));};
  // A constant UV needs no tile subdivisions. Keep exact boundaries/holes
  // while avoiding redundant interior vertices in plain concrete and soil.
  const planting=seed.pavingPattern==='planting',tileWidth=planting?2.2:48,tileDepth=2.2;
  const top=(polygon,x=0,z=0)=>{
      const shape=new T.Shape(polygon[0].slice(0,-1).map(([x,z])=>new T.Vector2(x,-z)));
      for(const hole of polygon.slice(1))shape.holes.push(new T.Path(hole.slice(0,-1).map(([x,z])=>new T.Vector2(x,-z))));
      const g=new T.ShapeGeometry(shape);g.rotateX(-Math.PI/2);const p=g.attributes.position,points=[],tex=[];
      for(let i=0;i<p.count;i++){points.push([p.getX(i),height,p.getZ(i)]);tex.push(seed.pavingPattern==='plain'?style.solid:planting?[style.plantingGround[0]+(p.getX(i)-x)/tileWidth*(style.plantingGround[2]-style.plantingGround[0]),style.plantingGround[1]+(p.getZ(i)-z)/tileDepth*(style.plantingGround[3]-style.plantingGround[1])]:[style.pavingOrigin[0]+(p.getX(i)-x)*style.pavingScale[0],style.pavingOrigin[1]+(p.getZ(i)-z)*style.pavingScale[1]]);}
      append(points,tex,[...g.index.array]);g.dispose();
  };
  if(seed.pavingPattern==='plain')top(rings);
  else for(let ix=Math.floor(minX/tileWidth);ix<=Math.floor(maxX/tileWidth);ix++)for(let iz=Math.floor(minZ/tileDepth);iz<=Math.floor(maxZ/tileDepth);iz++){
    const x=ix*tileWidth,z=iz*tileDepth,tile=[[[x,z],[x+tileWidth,z],[x+tileWidth,z+tileDepth],[x,z+tileDepth],[x,z]]];
    for(const polygon of pc.intersection(rings,tile))top(polygon,x,z);
  }
  const topVertexCount=positions.length/3;
  for(const r of rings)for(let i=1;i<r.length;i++){
    const a=r[i-1],b=r[i];append([[a[0],0,a[1]],[b[0],0,b[1]],[a[0],height,a[1]],[b[0],height,b[1]]],new Array(4).fill(style.solid),[0,1,2,1,3,2]);
  }
  return {id:surface.id,zone:surface.zone||'west-north',rings:surface.rings,pavingPattern:seed.pavingPattern||'block',frame,navigation:{surfaces:[{x:(minX+maxX)/2,z:(minZ+maxZ)/2,w:frame.width,d:frame.depth,rings,y:height,base:0,kind:'platform'}],solids:[]},geometry:{positions,uv,indices,colors,topVertexCount},referenceId,dimensionsEstimated:true};
}

// Small original foliage meshes. Coordinates are [longitude, metres, latitude].
// Flexible leaves are scenery; all solid pseudostems/trunks share their polygons
// and heights with collision, rather than enclosing a plant in an invisible box.
export function prepareCivicPlants(seeds){
  return seeds.map(seed=>{
    if(seed.kind==='branching-broadleaf')return prepareCivicBranchTree(seed);
    const groups={wood:{positions:[],indices:[]},leaf:{positions:[],indices:[]}},colliders=[];
    const append=(kind,points,faces)=>{const g=groups[kind],base=g.positions.length/3;for(const [x,y,z]of points){const p=offsetMetres(seed.position,x,-z);g.positions.push(p[0],y,p[1]);}g.indices.push(...faces.map(i=>i+base));};
    const trunk=(id,x,z,h,r)=>{
      const g=new T.CylinderGeometry(r*.65,r,h,6);g.translate(x,h/2,z);const p=g.attributes.position,points=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]);append('wood',points,[...g.index.array]);g.dispose();
      const ring=Array.from({length:7},(_,i)=>offsetMetres(seed.position,x+Math.sin(i*Math.PI/3)*r,-z-Math.cos(i*Math.PI/3)*r));
      colliders.push({id:'civic-plant:'+seed.id+':'+id,rings:[ring],height:h,noDoor:true});
    };
    let mediumGroups;
    if(seed.kind==='broadleaf'){
      trunk(0,0,0,seed.height*.75,seed.trunkRadius);
      const crown=detail=>{const g=new T.IcosahedronGeometry(1,detail);g.scale(seed.radius,seed.height*.32,seed.radius*.85);g.translate(0,seed.height*.73,0);return g;};
      const appendCrown=g=>{const p=g.attributes.position,points=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]);append('leaf',points,g.index?[...g.index.array]:Array.from({length:p.count},(_,i)=>i));groups.leaf.normals=[...g.attributes.normal.array];g.dispose();};
      appendCrown(crown(0));mediumGroups={wood:groups.wood,leaf:groups.leaf};groups.leaf={positions:[],indices:[]};appendCrown(crown(1));
    }
    else if(seed.kind==='banana')for(const [i,stem]of seed.stems.entries()){
      const [x,n]=stem.offset,z=-n;trunk(i,x,z,stem.height,seed.trunkRadius);
      for(let leaf=0;leaf<4;leaf++){
        const angle=(stem.angle+leaf*94)*Math.PI/180,L=seed.radius*(.85+.05*leaf),W=.5,points=[[x,stem.height,z]];
        for(const t of [.35,.72])for(const side of [-1,0,1]){
          const width=side*Math.sin(t*Math.PI)*W/2,r=L*t;points.push([x+Math.sin(angle)*r+Math.cos(angle)*width,stem.height+.65*Math.sin(Math.PI*t)-.6*t*t+(side===0?.055:0),z+Math.cos(angle)*r-Math.sin(angle)*width]);
        }
        points.push([x+Math.sin(angle)*L,stem.height-.6,z+Math.cos(angle)*L]);
        append('leaf',points,[0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,3,5,6,4,7,5,5,7,6]);
      }
    }
    else{
      const trunkHeight=seed.trunkHeight??1.05;trunk(0,0,0,trunkHeight,seed.trunkRadius);
      const leaves=(count,frondCount=seed.frondCount||6)=>{
      for(let frond=0;frond<frondCount;frond++){
        const a=frond*Math.PI*2/frondCount,points=[],faces=[];
        const at=(r,y,w)=>[Math.sin(a)*r+Math.cos(a)*w,y,Math.cos(a)*r-Math.sin(a)*w];
        const height=t=>trunkHeight+(seed.height-trunkHeight)*Math.sin(t*Math.PI);
        const stations=count===3?[.22,.48,.72]:Array.from({length:count},(_,i)=>.10+i*.80/(count-1)),ribStations=[0,...stations,1];
        // A tapered petiole physically connects every leaflet to the crown;
        // isolated leaflets must not hover above a short trunk.
        for(const t of ribStations)for(const side of [-1,1])points.push(at(seed.radius*t,height(t),side*.025*(1-t*.65)));
        for(let i=0;i<ribStations.length-1;i++){const j=i*2;faces.push(j,j+1,j+2,j+1,j+3,j+2);}
        for(const t of stations)for(const side of [-1,1]){
          const r=seed.radius*t,y=height(t),base=points.length;
          if(count===3){points.push(at(r-.16,y,.02*side),at(r+.22,y-.08,.02*side),at(r+.12,y-.2,side*(seed.mediumBladeReach??.38)*(1-t*.5)));faces.push(base,base+1,base+2);}
          else{const reach=(seed.bladeReach??.6)*(1-t*.6);points.push(at(r-.04,y,.008*side),at(r+.07,y,.008*side),at(r+.20,y-.10,side*reach*.60),at(r+.27,y-.24,side*reach));faces.push(base,base+1,base+2,base,base+2,base+3);}
        }
        append('leaf',points,faces);
      }
      };
      if(seed.leafletCount){leaves(3,seed.mediumFrondCount||6);mediumGroups={wood:groups.wood,leaf:groups.leaf};groups.leaf={positions:[],indices:[]};}
      leaves(seed.leafletCount||3);
    }
    return {...seed,groups,...(mediumGroups?{mediumGroups}:{}),colliders};
  });
}
