import * as T from '../../public/game/three.module.js';
import pc from 'polygon-clipping';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Offline native-relative roof equipment. Dated/undated overhead observations
// do not prove a current installation, module specification or electrical output.
export function prepareCivicRoofArray(seed, building, roof) {
  const [a,b,,d]=building.rings[0],origin=a,sx=111320*Math.cos(a[1]*Math.PI/180),sy=111320;
  const length=Math.hypot((b[0]-a[0])*sx,(b[1]-a[1])*sy),depth=Math.hypot((d[0]-a[0])*sx,(d[1]-a[1])*sy);
  const anchor=a.map((n,k)=>n+(b[k]-n)*seed.anchorFractions[0]+(d[k]-n)*seed.anchorFractions[1]);
  const at=(u,v)=>anchor.map((n,k)=>n+(b[k]-a[k])*u/length+(d[k]-a[k])*v/depth);
  const world=p=>new T.Vector3((p[0]-origin[0])*sx,p[1],-(p[2]-origin[1])*sy);
  const height=p=>{
    for(const t of roof.surfaceTriangles){
      const [A,B,C]=t.map(q=>[(q[0]-origin[0])*sx,(q[2]-origin[1])*sy]),x=(p[0]-origin[0])*sx,y=(p[1]-origin[1])*sy;
      const den=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
      if(Math.abs(den)<1e-10)continue;
      const u=((B[1]-C[1])*(x-C[0])+(C[0]-B[0])*(y-C[1]))/den,v=((C[1]-A[1])*(x-C[0])+(A[0]-C[0])*(y-C[1]))/den;
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)return t[0][1]*u+t[1][1]*v+t[2][1]*(1-u-v);
    }
    throw Error('Equipment must rest on a prepared native roof plane: '+seed.sourceId);
  };
  const geometry=()=>({positions:[],indices:[],colors:[],uv:[]}),near=geometry(),medium=geometry(),rows=[],panels=[];
  const append=(g,points,color,uv,outward)=>{
    const base=g.positions.length/3,ps=points.map(world),normal=ps[1].clone().sub(ps[0]).cross(ps[2].clone().sub(ps[0]));
    const flip=normal.dot(outward)<0,linear=new T.Color(color).toArray();
    for(let i=0;i<points.length;i++){g.positions.push(...points[i]);g.colors.push(...linear);g.uv.push(...uv[i]);}
    g.indices.push(...(flip?[0,2,1,0,3,2]:[0,1,2,0,2,3]).map(i=>base+i));
  };
  const rect=(u,v,w,dep)=>[at(u-w/2,v-dep/2),at(u+w/2,v-dep/2),at(u+w/2,v+dep/2),at(u-w/2,v+dep/2)];
  const prism=(ring,low,high,color)=>{
    const points=[...ring.map(p=>[p[0],height(p)+low,p[1]]),...ring.map(p=>[p[0],height(p)+high,p[1]])];
    const center=points.map(world).reduce((n,p)=>n.add(p),new T.Vector3()).multiplyScalar(1/8);
    for(const ids of [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]){
      const face=ids.map(i=>points[i]),out=face.map(world).reduce((n,p)=>n.add(p),new T.Vector3()).multiplyScalar(.25).sub(center);
      for(const g of [near,medium])append(g,face,color,new Array(4).fill(style.solid),out);
    }
  };
  for(let row=0;row<seed.rows;row++){
    const v=(row-(seed.rows-1)/2)*(seed.panelDepth+seed.rowGap),ring=rect(0,v,seed.width,seed.panelDepth);
    if(pc.difference([[...ring,ring[0]]],building.rings).length)throw Error('Roof array crosses a native boundary/hole');
    prism(ring,seed.mountHeight,seed.topHeight,'#737c79');
    for(const side of [-1,1])prism(rect(0,v+side*seed.panelDepth*.3,seed.width,.06),0,seed.mountHeight,'#424d4b');
    const ys=ring.map(height);rows.push({id:seed.id+':row:'+row,rings:[[...ring,ring[0]]],minHeight:Math.min(...ys),height:Math.max(...ys)+seed.topHeight+.001,noDoor:true});
    const [u0,v0,u1,v1]=style.solar,tex=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]],panelWidth=(seed.width-(seed.columns-1)*seed.panelGap)/seed.columns;
    for(let column=0;column<seed.columns;column++){
      const u=(column-(seed.columns-1)/2)*(panelWidth+seed.panelGap),ring=rect(u,v,panelWidth,seed.panelDepth-.08);
      const points=ring.map(p=>[p[0],height(p)+seed.topHeight+.001,p[1]]);
      append(near,points,'#284759',tex,new T.Vector3(0,1,0));panels.push({row,column,rings:[[...ring,ring[0]]],points});
    }
    append(medium,ring.map(p=>[p[0],height(p)+seed.topHeight+.001,p[1]]),'#284759',new Array(4).fill(style.solid),new T.Vector3(0,1,0));
  }
  return {...seed,anchor,rows,panels,colliders:rows,geometry:near,mediumGeometry:medium,dimensionsEstimated:true,currentAppearanceVerified:false};
}
