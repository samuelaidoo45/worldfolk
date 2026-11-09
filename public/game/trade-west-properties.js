import * as T from './three.module.js';
import {TRADE_WEST_FACADE as facade} from './trade-west-properties-data.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
export function createTradeWestProperty(site) {
  const group=new T.Group(),ring=site.rings[0].slice(0,-1).map(p=>areaLocal(site,p)),inner=site.innerRoof.slice(0,-1).map(p=>areaLocal(site,p));
  const positions=[],colors=[],indices=[];
  const add=(p,color)=>{const i=positions.length/3,c=new T.Color(color);positions.push(...p);colors.push(c.r,c.g,c.b);return i;};
  const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
  const level=(r,y,color)=>r.map(p=>add([p[0],y,p[1]],color));
  const bottom=level(ring,0,site.wallColor),eaves=level(ring,site.eaves,site.wallColor),lip=level(ring,site.height,site.wallColor),inside=level(inner,site.height,site.wallColor),deck=level(inner,site.eaves,site.roofColor);
  for(let i=0;i<4;i++){const j=(i+1)%4;quad(bottom[i],bottom[j],eaves[j],eaves[i]);quad(eaves[i],eaves[j],lip[j],lip[i]);quad(lip[i],lip[j],inside[j],inside[i]);quad(inside[i],inside[j],deck[j],deck[i]);}
  quad(...deck);
  if(site.sourceId===facade.sourceId){
    const a=ring[facade.edge[0]],b=ring[facade.edge[1]],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const p=(u,y,out=.025)=>[a[0]+dx*u+dz/length*out,y,a[1]+dz*u-dx/length*out];
    const panel=(l,r,low,high,color,out=.025)=>quad(...[p(l,low,out),p(r,low,out),p(r,high,out),p(l,high,out)].map(v=>add(v,color)));
    for(const floor of facade.floors){const y=floor*facade.floorHeight+.7;for(const u of facade.bays){panel(u-.7/length,u+.7/length,y,y+1.9,'#e8e2c7');panel(u-.53/length,u+.53/length,y+.13,y+1.77,'#434e4a',.035);}panel(0,1,floor*facade.floorHeight-.08,floor*facade.floorHeight+.08,'#bbbcae',.04);}
    panel(...facade.redStrip,.4,site.eaves,'#8d4130',.045);
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.95,side:T.DoubleSide});material.userData.nativeContourTopology=true;
  const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh);group.name=site.id;
  group.userData={sourceIds:site.sourceIds,estimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false,selectedFacadeSourceId:site.sourceId===facade.sourceId?site.sourceId:null};return{group};
}
