import * as T from './three.module.js';
import {STARLETS_SOUTH as site,STARLETS_SOUTH_BUILDINGS,STARLETS_ROOF_DISHES as dishes,starletsSelectedRoofHeight} from './starlets-south-data.js';
import {areaLocal} from './mahama-neighbourhood-data.js';

export function createStarletsSouth(){
 const group=new T.Group();group.name=site.id;
 const positions=[],colors=[],indices=[];
 const add=(p,color)=>{const i=positions.length/3,c=new T.Color(color);positions.push(...p);colors.push(c.r,c.g,c.b);return i;};
 const quad=(a,b,c,d,color)=>{const ids=[a,b,c,d].map(p=>add(p,color));indices.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);};
 const cap=(ring,y,color)=>{const ids=ring.map(p=>add([p[0],typeof y==='function'?y(p):y,p[1]],color));for(const tri of T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(...p)),[]))indices.push(...tri.map(i=>ids[i]));};
 for(const b of STARLETS_SOUTH_BUILDINGS){
  const ring=b.rings[0].slice(0,-1).map(p=>areaLocal(site,p)),a=ring[b.frontFace],z=ring[(b.frontFace+1)%ring.length],dx=z[0]-a[0],dz=z[1]-a[1],length=Math.hypot(dx,dz),nx=dz/length,nz=-dx/length;
  // Exact full native low body. Shared corner attributes use derivative flat
  // shading, retaining hard edges without duplicate uncoloured wall vertices.
  const bottom=ring.map(p=>add([p[0],0,p[1]],'#babdb5')),top=ring.map(p=>add([p[0],b.eaves,p[1]],'#babdb5'));
  for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;indices.push(bottom[i],bottom[j],top[j],bottom[i],top[j],top[i]);}cap(ring,b.eaves,'#8e918e');
  const upper=b.upperRing.slice(0,-1).map(p=>areaLocal(site,p));
  for(let i=0;i<upper.length;i++){const p=upper[i],q=upper[(i+1)%upper.length],out=((p[0]+q[0])/2-a[0])*nx+((p[1]+q[1])/2-a[1])*nz;quad([p[0],b.upperBase,p[1]],[q[0],b.upperBase,q[1]],[q[0],b.height,q[1]],[p[0],b.height,p[1]],Math.abs(out+b.upperSetback)<.01?'#9daab7':'#babdb5');}cap(upper,b.height,'#8e918e');
  const strip=b.roofStrip.slice(0,-1).map(p=>areaLocal(site,p));cap(strip,p=>b.eaves-((p[0]-a[0])*nx+(p[1]-a[1])*nz)/b.upperSetback*b.roofRise,'#937260');
  const p=(u,y,out=.025)=>[a[0]+dx*u+nx*out,y,a[1]+dz*u+nz*out];
  const panel=(l,r,low,high,color,out=.025)=>quad(p(l,low,out),p(r,low,out),p(r,high,out),p(l,high,out),color);
  panel(0,1,0,b.eaves,'#cdb875',.012);panel(0,1,3.05,3.22,'#536c83');
  panel(.18,.39,.9,2.7,'#354956');panel(.60,.82,.9,2.7,'#354956');
  // Two selected visible wall casings/vents; illustrative flat relief only.
  for(const u of[.07,.51]){panel(u,u+.105,2.3,2.83,'#d9d8cc',.05);const fan=Array.from({length:6},(_,i)=>{const angle=i*Math.PI/3;return add(p(u+.052+.17/length*Math.cos(angle),2.565+.17*Math.sin(angle),.06),'#6d7373');});for(let i=1;i<5;i++)indices.push(fan[0],fan[i],fan[i+1]);}
  panel(.43,.53,3.9,9.6,'#414d53',-b.upperSetback+.025);for(const y of[5.65,7.65])panel(.43,.53,y,y+.18,'#aeb7bc',-b.upperSetback+.04);
  for(const d of dishes.items){
   const roof=starletsSelectedRoofHeight(d.inset),base=p(d.u,roof,-d.inset),pole=[];
   for(const y of[0,dishes.poleHeight])for(let i=0;i<3;i++){const angle=i*Math.PI*2/3;pole.push(add([base[0]+Math.cos(angle)*dishes.poleRadius,roof+y,base[2]+Math.sin(angle)*dishes.poleRadius],'#6b726a'));}
   for(let i=0;i<3;i++){const j=(i+1)%3;indices.push(pole[i],pole[j],pole[j+3],pole[i],pole[j+3],pole[i+3]);}indices.push(pole[2],pole[1],pole[0],pole[3],pole[4],pole[5]);
   const centre=p(d.u,roof+dishes.centreAboveRoof,-d.inset),frontT=new T.Vector3(dx/length,0,dz/length),out=new T.Vector3(nx,0,nz),axis=out.clone().multiplyScalar(dishes.axisOut).addScaledVector(frontT,dishes.axisTangent);axis.y=dishes.axisUp;
   const diskT=frontT.clone().multiplyScalar(dishes.axisOut).addScaledVector(out,-dishes.axisTangent).normalize(),diskV=new T.Vector3().crossVectors(diskT,axis).normalize(),n=axis.toArray(),v=diskV.toArray(),t=diskT.toArray();
   const middle=add(centre.map((x,i)=>x-n[i]*dishes.bowlDepth),'#46483f'),rim=[];
   for(let i=0;i<8;i++){const angle=i*Math.PI/4;rim.push(add(centre.map((x,k)=>x+d.radius*(t[k]*Math.cos(angle)+v[k]*Math.sin(angle))),'#68685e'));}
   for(let i=0;i<8;i++)indices.push(middle,rim[i],rim[(i+1)%8]);
  }

 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.94,side:T.DoubleSide}));mesh.receiveShadow=true;mesh.material.userData.nativeContourTopology=true;group.add(mesh);
 group.userData={sourceIds:site.sourceIds,estimated:true,hiddenFacadesNeutral:true,publicAdmissionGranted:false,currentAppearanceAccepted:false,roofAssemblyUnverified:true,selectedRoofDishes:2};return{group};
}
