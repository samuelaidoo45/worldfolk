import * as T from './three.module.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
// X east, Z south, Y metres. Only the matched gate/pillars; held walls omitted.
export function createTradeRedGate(site) {
  const group=new T.Group(),positions=[],colors=[],indices=[];
  const add=(p,color)=>{const i=positions.length/3,c=new T.Color(color);positions.push(...p);colors.push(c.r,c.g,c.b);return i;};
  const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
  function box(x,z,width,depth,low,high,color){
    const p=[[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]],a=p.map(v=>add([x+v[0],low,z+v[1]],color)),b=p.map(v=>add([x+v[0],high,z+v[1]],color));
    for(let i=0;i<4;i++){const j=(i+1)%4;quad(a[i],a[j],b[j],b[i]);}quad(...b);quad(...a.slice().reverse());
  }
  const [a,b]=site.gate.map(p=>areaLocal(site,p)),dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),normal=[-dz/length,dx/length];
  const point=(u,y,offset=0)=>[a[0]+dx*u+normal[0]*offset,y,a[1]+dz*u+normal[1]*offset];
  const top=u=>site.gateEdgeHeight+site.gateArchRise*(1-(2*u-1)**2);
  const levels=Array.from({length:site.gateSegments+1},(_,i)=>{const u=i/site.gateSegments;return[add(point(u,site.gateBase,site.gateThickness/2),'#79392e'),add(point(u,top(u),site.gateThickness/2),'#79392e'),add(point(u,site.gateBase,-site.gateThickness/2),'#79392e'),add(point(u,top(u),-site.gateThickness/2),'#79392e')];});
  for(let i=0;i<site.gateSegments;i++){const p=levels[i],q=levels[i+1];quad(p[0],q[0],q[1],p[1]);quad(q[2],p[2],p[3],q[3]);quad(p[1],q[1],q[3],p[3]);quad(q[0],p[0],p[2],q[2]);}
  quad(...[levels[0][0],levels[0][1],levels[0][3],levels[0][2]]);const end=levels.at(-1);quad(end[0],end[2],end[3],end[1]);
  const panel=(u,v,low,high,color)=>quad(...[point(u,low,site.gateThickness/2+.003),point(v,low,site.gateThickness/2+.003),point(v,high,site.gateThickness/2+.003),point(u,high,site.gateThickness/2+.003)].map(p=>add(p,color)));
  for(let i=1;i<16;i++){const u=i/16;panel(u-.008,u+.008,.18,top(u)-.08,i===8?'#422923':'#8b4a38');}
  panel(0,1,.66,.7,'#b29a66');panel(0,1,.59,.61,'#3d2923');
  for(let i=0;i<=16;i++){const u=i/16,y=top(u),radius=.018,base=[point(u-radius/length,y,0),point(u+radius/length,y,0),point(u,y,-radius)].map(p=>add(p,'#95825c')),tip=add(point(u,y+site.spikeHeight,0),'#b29a66');for(let j=0;j<3;j++)indices.push(base[j],base[(j+1)%3],tip);}
  for(const p of[a,b]){box(...p,site.pillarWidth,site.pillarWidth,0,site.pillarHeight,'#dfd9bd');box(...p,site.capWidth,site.capWidth,site.pillarHeight,site.pillarHeight+site.capHeight,'#d1ccb7');}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true,side:T.DoubleSide});material.userData.nativeContourTopology=true;
  const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh);group.name=site.id;group.userData={sourceIds:[],estimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false,wallConstructed:false,historicalClosedGateEstimate:true};return{group};
}
