import * as T from './three.module.js';
import {oakKit} from './oak-plaza-model.js';
import {tagSurface} from './graphics-materials.js';
import {AICC,AICC_MASSES,AICC_PILLARS,AICC_NAVIGATION,AICC_LAWNS,aiccLocal} from './aicc-data.js';
import {AICC_FRAME} from './aicc-map.js';

// Original native-contoured geometry, informed by the dated 2022 IISD image.
// Interior admission, hidden rooms and 2026 construction detail are deferred.
export function createAicc(site=AICC,{detail='near'}={}){
  const medium=detail==='medium',group=new T.Group(),k=oakKit(group);
  group.name=site.name;
  const paint=tagSurface(new T.MeshStandardMaterial({color:'#e1c7ba',roughness:.88,side:T.DoubleSide}),'paint');
  const trim=tagSurface(new T.MeshStandardMaterial({color:'#e4ded1',roughness:.9,side:T.DoubleSide}),'stone');
  const glass=tagSurface(new T.MeshStandardMaterial({color:'#40535a',roughness:.34,metalness:.24,side:T.DoubleSide}),'glass');
  const grass=tagSurface(new T.MeshStandardMaterial({color:'#71864e',roughness:1,side:T.DoubleSide}),'grass');
  const metal=tagSurface(new T.MeshStandardMaterial({color:'#75817e',roughness:.6,metalness:.18,side:T.DoubleSide}),'metal');
  function plate(rings,ma,height,y=0){
    const ps=rings.map(r=>r.map(aiccLocal)),shape=new T.Shape(ps[0].slice(0,-1).map(([x,z])=>new T.Vector2(x,-z)));
    for(const ring of ps.slice(1))shape.holes.push(new T.Path(ring.slice(0,-1).map(([x,z])=>new T.Vector2(x,-z))));
    const geometry=height?new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1}):new T.ShapeGeometry(shape);geometry.rotateX(-Math.PI/2);return k.mesh(geometry,ma,0,y,0);
  }
  for(const mass of AICC_MASSES){
    if(mass.zone==='portico'){plate(mass.rings,metal,.3,4.2);continue;}
    plate(mass.rings,paint,mass.height);plate(mass.rings,trim,.16,mass.height);
    // Native exterior faces only: cuts between roof regions are not facades.
  }
  const box=(ma,w,h,d,x,y,z)=>k.box(ma,w,h,d,x,y,z);
  for(const [x,z]of AICC_PILLARS)box(paint,.5,4.2,.5,x,2.1,z);
  if(!medium)for(const s of AICC_NAVIGATION.surfaces)box(trim,s.w,s.y,s.d,s.x,s.y/2,s.z);
  else{
    const first=AICC_NAVIGATION.surfaces[0],last=AICC_NAVIGATION.surfaces.at(-1),x0=first.x-first.w/2,x1=first.x+first.w/2,z0=first.z-first.d/2,z1=last.z+last.d/2;
    const a=[x0,0,z0],b=[x1,0,z0],c=[x0,first.y,z0],d=[x1,first.y,z0],e=[x0,last.y,z1],f=[x1,last.y,z1],g=[x0,0,z1],h=[x1,0,z1],vertices=[];
    for(const [p,q,r,s]of [[c,d,f,e],[a,c,e,g],[b,h,f,d],[a,b,d,c],[g,e,f,h]])vertices.push(...p,...q,...r,...p,...r,...s);
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();k.mesh(geo,trim);
  }
  // Glazed vertical towers and the two tiered rooftop lanterns.
  for(const [x,z]of [[-21.1,-34],[22.4,-34.7]]){
    box(glass,4.5,13.8,.09,x,8.4,z-.1);
    if(!medium){for(let y=2;y<15.4;y+=1.55)box(metal,4.55,.07,.13,x,y,z-.16);box(metal,.09,13.8,.14,x,8.4,z-.16);}
    for(const [w,d,h,y]of [[9,9,2.4,19.16],[4.7,4.7,1.8,21.26]]){
      box(glass,w,h,d,x,y,z+8);
      box(metal,w+.25,.16,d+.25,x,y+h/2,z+8);
      if(!medium)for(const dx of [-w/2,0,w/2])for(const dz of [-d/2,d/2])box(metal,.08,h,.08,x+dx,y,z+8+dz);
    }
  }
  // The three stepped / T-shaped upper windows are a recognizable frontal motif.
  for(const x of [-9,0,9]){
    const shape=new T.Shape([new T.Vector2(-1.8,0),new T.Vector2(1.8,0),new T.Vector2(1.8,1.5),new T.Vector2(.8,1.5),new T.Vector2(.8,3.2),new T.Vector2(-.8,3.2),new T.Vector2(-.8,1.5),new T.Vector2(-1.8,1.5)]);
    k.mesh(new T.ShapeGeometry(shape),glass,x,11.2,-48.61).rotation.y=Math.PI;
  }
  box(glass,27.4,3.5,.09,0,8.4,-48.61);box(glass,12.7,2.2,.09,3.1,3.5,-48.62);
  if(!medium)for(let x=-13;x<14;x+=2.4)box(metal,.07,3.5,.13,x,8.4,-48.68);
  // Restrained facade panels on mapped outer wings; no invented room plans.
  const ring=site.rings[0].map(aiccLocal);
  for(let i=1;i<ring.length;i++){
    const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),z=(a[1]+b[1])/2;
    if(len<7||z< -33||z>38)continue;
    const count=Math.floor(len/(medium?10:6));
    for(let j=0;j<count;j++){
      const u=(j+.5)/count,x=a[0]+dx*u,Z=a[1]+dz*u;
      for(const y of [3.3,7.6]){const p=box(glass,Math.min(4,len/count*.76),2.8,.1,x+dz/len*.06,y,Z-dx/len*.06);p.rotation.y=-Math.atan2(dz,dx);}
    }
  }
  // Original sloping lawn meshes and dark five-point planting motifs seen in
  // the dated front photograph. Their bounds are clipped offline, not per frame.
  const lawnHeight=z=>.22+Math.max(0,Math.min(1,(z+57.6)/11.6))*1.7;
  for(const lawn of AICC_LAWNS){
    const rings=lawn.rings.map(r=>r.map(aiccLocal));
    const shape=new T.Shape(rings[0].slice(0,-1).map(([x,z])=>new T.Vector2(x,-z)));
    const geo=new T.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);
    const pos=geo.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,lawnHeight(pos.getZ(i)));geo.computeVertexNormals();k.mesh(geo,grass);
    const vertices=[];for(const ring of rings)for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i],ha=lawnHeight(a[1]),hb=lawnHeight(b[1]);vertices.push(a[0],0,a[1],b[0],0,b[1],b[0],hb,b[1],a[0],0,a[1],b[0],hb,b[1],a[0],ha,a[1]);}
    const wall=new T.BufferGeometry();wall.setAttribute('position',new T.Float32BufferAttribute(vertices,3));wall.computeVertexNormals();k.mesh(wall,paint);
    const [cx,cz]=aiccLocal(lawn.center),star=new T.Shape();
    for(let i=0;i<10;i++){const angle=i*Math.PI/5-Math.PI/2,r=i%2?1.6:3.9,x=cx+Math.cos(angle)*r,z=cz+Math.sin(angle)*r;if(!i)star.moveTo(x,-z);else star.lineTo(x,-z);}star.closePath();
    const bed=new T.ShapeGeometry(star);bed.rotateX(-Math.PI/2);const p=bed.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,lawnHeight(p.getZ(i))+.045);bed.computeVertexNormals();k.mesh(bed,glass);
  }
  // Bounded roadside viewing strip. The public road and native driveway stay clear.
  box(trim,2.2,.04,44,-9,.02,-108);
  k.finish();group.updateMatrixWorld(true);
  const rotation=new T.Matrix4().makeRotationY(Math.atan2(AICC_FRAME.axis[1],AICC_FRAME.axis[0]));
  group.traverse(o=>{if(o.isMesh){o.geometry.applyMatrix4(rotation.clone().multiply(o.matrixWorld));o.position.set(0,0,0);o.rotation.set(0,0,0);o.scale.set(1,1,1);o.updateMatrix();o.castShadow=false;}});
  group.userData.aicc={sourceIds:site.sourceIds,estimatedDimensions:true,exteriorOnly:true,referenceCapture:'2022-11-01'};
  return{group};
}
