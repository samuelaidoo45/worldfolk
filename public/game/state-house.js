import * as T from './three.module.js';
import {oakKit} from './oak-plaza-model.js';
import {tagSurface} from './graphics-materials.js';
import {STATE_HOUSE,STATE_PLATES,STATE_GATE_WINGS,PARLIAMENT_NAVIGATION,stateLocal} from './state-house-data.js';
import {STATE_FRAME,STATE_UPPER,STATE_CHAMBER_MAIN,STATE_CHAMBER_ANNEX} from './state-house-map.js';

// Original exterior geometry. Photos establish identity; hidden rooms, exact
// measurements and parliamentary admission are not inferred from them.
export function createStateHouse(site=STATE_HOUSE,{detail='near'}={}){
  const medium=detail==='medium',group=new T.Group(),k=oakKit(group);
  group.name=site.name;
  const paint=tagSurface(new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.9,side:T.DoubleSide}),'paint');
  const glass=tagSurface(new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.38,metalness:.18,side:T.DoubleSide}),'glass');
  const white='#e5e3da',grey='#777f7d',blue='#367f98',dark='#283c43',tile='#a96848',stone='#bbb9ad',gold='#baa44c';
  function tint(geo,color){const rgb=new T.Color(color).toArray(),values=new Float32Array(geo.attributes.position.count*3);for(let i=0;i<values.length;i+=3)values.set(rgb,i);geo.setAttribute('color',new T.BufferAttribute(values,3));return geo;}
  const mesh=(geo,color,x=0,y=0,z=0,ma=paint)=>k.mesh(tint(geo,color),ma,x,y,z);
  const box=(color,w,h,d,x,y,z,ma=paint)=>mesh(new T.BoxGeometry(w,h,d),color,x,y,z,ma);
  const panel=(color,w,h,x,y,z,angle=0)=>{const o=mesh(new T.PlaneGeometry(w,h),color,x,y,z,glass);o.rotation.y=angle;return o;};
  function shape(rings){const r=rings.map(r=>r.map(stateLocal)),s=new T.Shape(r[0].slice(0,-1).map(([x,z])=>new T.Vector2(x,-z)));for(const ring of r.slice(1))s.holes.push(new T.Path(ring.slice(0,-1).map(([x,z])=>new T.Vector2(x,-z))));return s;}
  function plate(rings,color,height,y=0){const s=shape(rings),geo=height?new T.ExtrudeGeometry(s,{depth:height,bevelEnabled:false,steps:1}):new T.ShapeGeometry(s);geo.rotateX(-Math.PI/2);return mesh(geo,color,0,y,0);}
  function hipRoof(p,base,rise){const r=p.rings[0].slice(0,-1).map(stateLocal),[a,b,c,d]=r,dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),depth=Math.hypot(d[0]-a[0],d[1]-a[1]),u=[dx/length,dz/length],left=[(a[0]+d[0])/2,(a[1]+d[1])/2],right=[(b[0]+c[0])/2,(b[1]+c[1])/2],r1=[left[0]+u[0]*depth/2,base+rise,left[1]+u[1]*depth/2],r2=[right[0]-u[0]*depth/2,base+rise,right[1]-u[1]*depth/2],v=q=>[q[0],base,q[1]],vertices=[];
    for(const tri of [[v(a),v(b),r2],[v(a),r2,r1],[v(b),v(c),r2],[v(c),v(d),r1],[v(c),r1,r2],[v(d),v(a),r1]])vertices.push(...tri.flat());const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.computeVertexNormals();mesh(g,tile);
  }
  const house=STATE_PLATES.find(p=>p.zone==='state-house');
  plate(house.rings,white,3.6);plate(STATE_UPPER,white,6.2,3.6);plate(house.rings,white,.24,9.8);hipRoof(house,10.04,2.1);
  const hr=house.rings[0].map(stateLocal),frontA=hr[3],frontB=hr[2],hx=frontB[0]-frontA[0],hz=frontB[1]-frontA[1],hLen=Math.hypot(hx,hz),hYaw=-Math.atan2(hz,hx);
  for(let i=0;i<=12;i++){const t=i/12,x=frontA[0]+hx*t,z=frontA[1]+hz*t;const col=mesh(new T.CylinderGeometry(.17,.2,6.1,medium?4:8),white,x,6.65,z-.25);if(!medium)box(white,.5,.15,.5,x,3.75,z-.25);if(i<12){const p=panel(dark,hLen/12*.82,4.35,x+hx/24,6.2,z+hz/24-3.3,hYaw);p.position.z-=.03;}}
  const mid=[(frontA[0]+frontB[0])/2,(frontA[1]+frontB[1])/2];box(white,2.5,6.8,.7,mid[0],3.4,mid[1]+.25);panel(dark,1.65,1.65,mid[0],5.4,mid[1]+.63,hYaw);box(stone,hLen,.22,1.2,mid[0],3.55,mid[1]-.3);
  for(const y of [3.8,4.65])box(grey,hLen,.055,.07,mid[0],y,mid[1]-.12);
  for(let i=0;i<12;i++){const t=(i+.5)/12;if(i===5||i===6)continue;panel(dark,.9,.7,frontA[0]+hx*t,1.5,frontA[1]+hz*t+.045,hYaw);}panel(dark,1.25,2.65,mid[0],1.35,mid[1]+.64,hYaw);
  const tower=STATE_PLATES.find(p=>p.zone==='job-600'),[x0,z0,x1,z1]=tower.bounds;
  plate(tower.rings,white,43.2);plate(tower.rings,grey,.45,43.2);
  const cols=medium?8:34;
  for(const side of [z0-.06,z1+.06])for(let row=0;row<12;row++)for(let j=0;j<cols;j++){const x=x0+(j+.5)*(x1-x0)/cols;if(Math.abs(x+19)<6.8||Math.abs(x-61)<3.9)continue;panel(dark,(x1-x0)/cols*.66,1.55,x,2.5+row*3.3,side);}
  for(const [x,w]of [[-19,13.2],[61,7.2]]){
    for(const z of [z0-.11,z1+.11]){panel(blue,w,42.6,x,21.4,z);if(!medium)for(let y=2;y<43;y+=1.65)box('#72b5bf',w,.045,.06,x,y,z+.03);}
    box(white,w+.9,.35,7,x,44.1,(z0+z1)/2);for(const dx of [-w/2,w/2])box(white,.6,1.1,7,x+dx,44.45,(z0+z1)/2);
  }
  const end=mesh(new T.PlaneGeometry(z1-z0,43.2),grey,x1+.045,21.6,(z0+z1)/2);end.rotation.y=Math.PI/2;
  // Original abstract four-petal end motifs; no copied mural pixels.
  for(const y of [8,20,33]){const s=new T.Shape();for(let i=0;i<16;i++){const a=i*Math.PI/8,r=i%4===0?3.0:1.25,x=Math.cos(a)*r,z=Math.sin(a)*r;if(!i)s.moveTo(x,z);else s.lineTo(x,z);}s.closePath();const o=mesh(new T.ShapeGeometry(s),white,x1+.07,y,(z0+z1)/2);o.rotation.y=Math.PI/2;}
  for(const rings of STATE_CHAMBER_ANNEX)plate(rings,white,7.3);
  for(const rings of STATE_CHAMBER_MAIN){plate(rings,white,12.0);const ps=rings[0].slice(0,-1).map(stateLocal),cx=ps.reduce((n,p)=>n+p[0],0)/ps.length,cz=ps.reduce((n,p)=>n+p[1],0)/ps.length,outer=ps.map(([x,z])=>[cx+(x-cx)*1.07,cz+(z-cz)*1.07]);
    const topShape=new T.Shape(outer.map(([x,z])=>new T.Vector2(x,-z))),top=new T.ShapeGeometry(topShape);top.rotateX(-Math.PI/2);mesh(top,white,0,15.3,0);const vertices=[];for(let i=0;i<ps.length;i++){const j=(i+1)%ps.length,a=[...outer[i]],b=[...outer[j]],c=ps[j],d=ps[i];vertices.push(a[0],15.3,a[1],b[0],15.3,b[1],c[0],12.0,c[1],a[0],15.3,a[1],c[0],12.0,c[1],d[0],12.0,d[1]);}const soffit=new T.BufferGeometry();soffit.setAttribute('position',new T.Float32BufferAttribute(vertices,3));soffit.computeVertexNormals();mesh(soffit,stone);
  }
  // Glazing and pale mullion grid below the cantilevered chamber roof.
  panel(dark,53.8,8.1,98.8,6.6,32.49);for(let x=72;x<126;x+=medium?5.4:2.7)box(white,.13,8.2,.16,x,6.6,32.6);for(const y of [2.5,6.4,10.7])box(white,54,.18,.2,98.8,y,32.65);
  for(let x=73.2;x<126;x+=5.4){mesh(new T.PlaneGeometry(2.15,2.8),white,x,3.9,32.77);mesh(new T.PlaneGeometry(2.15,.6),white,x,7.1,32.77);}
  for(const [y,color]of [[4.4,'#a54239'],[4.22,'#d0bb50'],[4.04,'#46865c']])box(color,8,.16,.12,98.8,y,33.0);
  box(white,8.3,6.0,.3,98.8,7.7,32.8);panel(gold,5.5,3.4,98.8,8.6,33.0); // abstract civic panel, not an exact coat-of-arms replica
  for(const s of PARLIAMENT_NAVIGATION.surfaces){box(stone,s.w,s.y,s.d,s.x+98.8,s.y/2,s.z+4.8);}
  const gate=STATE_PLATES.find(p=>p.zone==='gatehouse');for(const rings of STATE_GATE_WINGS)plate(rings,white,4.4);hipRoof(gate,4.4,1.7);
  const [gx0,gz0,gx1,gz1]=gate.bounds,gx=(gx0+gx1)/2;for(const x of [gx-3.2,gx+3.2])box(white,.26,4.4,.3,x,2.2,(gz0+gz1)/2);box(white,6.65,.3,gz1-gz0,gx,4.25,(gz0+gz1)/2);
  // The historical approach shows a dark security grille, not open admission.
  for(let i=-3;i<=3;i++)box(dark,.07,4.0,.09,gx+i,2.0,gz1+.045);box(dark,6.4,.1,.09,gx,1.7,gz1+.045);
  for(const x of [gx0+2,gx1-2])panel(dark,.3,1.7,x,2.4,gz1+.06);
  // Public-road viewing strip joins the existing AICC pavement; no campus lawn mask.
  box(stone,52,.035,1.5,40,.018,328.7);
  k.finish();group.updateMatrixWorld(true);const rotation=new T.Matrix4().makeRotationY(Math.atan2(STATE_FRAME.axis[1],STATE_FRAME.axis[0]));group.traverse(o=>{if(o.isMesh){o.geometry.applyMatrix4(rotation.clone().multiply(o.matrixWorld));o.position.set(0,0,0);o.rotation.set(0,0,0);o.scale.set(1,1,1);o.updateMatrix();o.castShadow=false;}});
  group.userData.stateHouse={sourceIds:site.sourceIds,exteriorOnly:true,estimatedDimensions:true};return{group};
}
