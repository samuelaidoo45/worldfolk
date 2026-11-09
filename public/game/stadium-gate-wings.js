import * as T from './three.module.js';
import {STADIUM_GATE_WINGS,STADIUM_PORTAL,spacePoint} from './independence-public-space-data.js';

function roofHeight(stations,x){
 const i=stations.findIndex(([u])=>u>x);
 if(i<1)return stations[i===0?0:stations.length-1][1];
 const [a,h]=stations[i-1],[b,j]=stations[i];
 return h+(j-h)*(x-a)/(b-a);
}

// Project a planar wall and its visible openings into the gate's metre frame.
// The dark backing is an exterior inset. The wing has no playable interior.
function panelMesh(outline,holes,point){
 const vectors=ring=>ring.map(([u,y])=>new T.Vector2(u,y));
 const shape=new T.Shape(vectors(outline));
 for(const hole of holes)shape.holes.push(new T.Path(vectors(hole)));
 const geometry=new T.ShapeGeometry(shape);
 const position=geometry.attributes.position;
 for(let i=0;i<position.count;i++)position.setXYZ(i,...point(position.getX(i),position.getY(i)));
 geometry.computeVertexNormals();
 return geometry;
}

const rect=([a,b,y0,y1])=>[[a,y0],[b,y0],[b,y1],[a,y1]];

export function decorateStadiumGateWings(local,material,mesh,detail){
 const at=(x,y,z)=>{
  const [east,south]=local(spacePoint(STADIUM_PORTAL,x,z));
  return [east,y,south];
 };
 const pale=material('#cfc8b5','paint'),soffit=material('#a19c8d','paint');
 const grey=material('#919692','paint'),returnWall=material('#b1ad9b','paint');
 const dark=material('#414743','paint'),glazing=material('#475c60','paint');
 const near=detail!=='medium',batch=near?undefined:'stadium-gate-wings';
 const add=(geometry,mat)=>mesh(geometry,mat,0,0,0,batch);
 function wall(outline,openings,point,mat){
  const face=(points,depth)=>panelMesh(points,[],(u,y)=>point(u,y,depth));
  add(panelMesh(outline,openings.map(item=>rect(item.span)),(u,y)=>point(u,y,0)),mat);
  for(const {kind,span:[a,b,y0,y1]} of openings){
   const recess=.055;
   add(face(rect([a,b,y0,y1]),recess),kind==='glass'?glazing:dark);
   if(near){
    const reveal=[];
    const corners=rect([a,b,y0,y1]);
    for(let i=0;i<4;i++){
     const [u,y]=corners[i],[v,z]=corners[(i+1)%4];
     reveal.push(point(u,y,0),point(v,z,0),point(v,z,recess),point(u,y,recess));
    }
    add(quads(reveal),soffit);
    if(kind==='glass')add(face(rect([(a+b)/2-.025,(a+b)/2+.025,y0,y1]),.011),soffit);
    if(kind==='vent'){
     for(let row=1;row<4;row++){
      const y=y0+(y1-y0)*row/4;
      add(face(rect([a,b,y-.019,y+.019]),.012),mat);
     }
     for(let col=1;col<4;col++){
      const u=a+(b-a)*col/4;
      add(face(rect([u-.022,u+.022,y0,y1]),.012),mat);
     }
    }
   }
  }
 }
 for(const wing of STADIUM_GATE_WINGS){
  const {body:[x0,x1,z0,z1],roof,roofDepth:[rear,front],thickness}=wing;
  const h0=roofHeight(roof,x0),h1=roofHeight(roof,x1);
  const profile=roof.filter(([x])=>x>x0&&x<x1);
  const outline=[[x0,0],[x1,0],[x1,h1],...profile.reverse(),[x0,h0]];
  wall(outline,wing.front,(u,y,d)=>at(u,y,z1-d),grey);
  wall(outline,[],(u,y,d)=>at(u,y,z0+d),returnWall);
  wall(rect([z0,z1,0,h0]),[],(u,y,d)=>at(x0+d,y,u),returnWall);
  wall(rect([z0,z1,0,h1]),wing.end,(u,y,d)=>at(x1-d,y,u),returnWall);
  const cover=[],underside=[];
  for(let i=1;i<roof.length;i++){
   const [a,y]=roof[i-1],[b,z]=roof[i];
   cover.push(at(a,y+thickness,rear),at(b,z+thickness,rear),at(b,z+thickness,front),at(a,y+thickness,front));
   underside.push(at(a,y,front),at(b,z,front),at(b,z,rear),at(a,y,rear));
   for(const d of [rear,front])cover.push(at(a,y,d),at(b,z,d),at(b,z+thickness,d),at(a,y+thickness,d));
  }
  for(const [x,y] of [roof[0],roof.at(-1)])cover.push(at(x,y,rear),at(x,y,front),at(x,y+thickness,front),at(x,y+thickness,rear));
  add(quads(cover),pale);
  add(quads(underside),soffit);
 }
}

function quads(points){
 const vertices=[];
 for(let i=0;i<points.length;i+=4){
  const [a,b,c,d]=points.slice(i,i+4);
  vertices.push(...a,...b,...c,...a,...c,...d);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.computeVertexNormals();
 return geometry;
}
