import * as T from './three.module.js';
import {TRADE_CARPORT as site} from './trade-west-carport-data.js';
import {carportPoint,carportRoofHeight,CARPORT_SUPPORTS} from './trade-west-carport-layout.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
// One original indexed mesh: eight roof vertices and eight six-vertex struts.
export function createTradeCarport() {
  const positions=[],colors=[],indices=[];
  const vertex=(p,color) => {const [x,z]=areaLocal(site,p),c=new T.Color(color),id=positions.length/3;positions.push(x,p[2],z);colors.push(c.r,c.g,c.b);return id;};
  const quad=(a,b,c,d) => indices.push(a,b,c,a,c,d);
  const corners=[[0,0],[1,0],[1,1],[0,1]];
  const roof=corners.map(([u,v])=>vertex(carportPoint(u,v,carportRoofHeight(u)),'#594e43'));
  const under=corners.map(([u,v])=>vertex(carportPoint(u,v,carportRoofHeight(u)-site.roofThickness),'#383d37'));
  quad(...roof);quad(...under.toReversed());
  for(let i=0;i<4;i++){const j=(i+1)%4;quad(roof[i],under[i],under[j],roof[j]);}
  for (const support of CARPORT_SUPPORTS) {
    const local=p=>{const [x,z]=areaLocal(site,p);return new T.Vector3(x,p[2],z);};
    const a=local(support.from),b=local(support.to),axis=b.clone().sub(a).normalize();
    const side=new T.Vector3(0,0,1).cross(axis).normalize(),other=axis.clone().cross(side).normalize();
    const ends=[a,b].map(center=>[0,1,2].map(i=>{
      const angle=i*2*Math.PI/3,p=center.clone().addScaledVector(side,Math.cos(angle)*site.supportRadius).addScaledVector(other,Math.sin(angle)*site.supportRadius);
      const id=positions.length/3,c=new T.Color('#353e37');positions.push(p.x,Math.max(0,p.y),p.z);colors.push(c.r,c.g,c.b);return id;
    }));
    indices.push(...ends[0].toReversed(),...ends[1]);
    for(let i=0;i<3;i++){const j=(i+1)%3;quad(ends[0][i],ends[0][j],ends[1][j],ends[1][i]);}
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.95,side:T.DoubleSide});material.userData.nativeContourTopology=true;
  const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;
  const group=new T.Group();group.name=site.id;group.add(mesh);group.userData={sourceIds:[],parentSourceId:site.parentSourceId,estimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false};
  return {group};
}
