import * as T from './three.module.js';
import {createMahamaNeighbourhood} from './mahama-neighbourhood.js';
import {areaInside} from './mahama-neighbourhood-data.js';
import {CASTLE_EAST,CASTLE_EAST_NATIVE,CASTLE_EAST_MASSES,CASTLE_EAST_POSTS} from './castle-east-data.js';
import {CASTLE_EAST_GROUND,CASTLE_EAST_ISLANDS,CASTLE_EAST_WALLS,CASTLE_EAST_TREES} from './castle-east-map.js';
// Original meshes / procedural materials; reference photographs are not textures.
export function createCastleEast(site=CASTLE_EAST){return createMahamaNeighbourhood(site,{masses:CASTLE_EAST_MASSES,baseGround:false,roofSubdivisions:1,
 renderMass(b,rings,k,h){const wall=h.material(b.wallColor,'paint'),roof=h.material(b.roofColor,'roof-metal');
  if(b.roof==='canopy'){h.plate(rings,roof,.16,b.wallHeight);return true;}
  h.plate(rings,wall,b.wallHeight);if(b.roof==='flat')h.plate(rings,roof,.12,b.wallHeight);else h.roof(b,rings,roof);return true;
 },
 decorate(k,h){const white=h.material('#e3e0d3','paint'),shade=h.material('#4e5b54','paint'),soil=h.material('#a6a18d','earth'),grass=h.material('#96967a','grass'),trunk=h.material('#82745f','wood'),leaf=h.material('#657352','foliage');
  for(const g of CASTLE_EAST_GROUND)h.plate(g.rings.map(r=>r.map(h.local)),soil,0,.025);
  for(const g of CASTLE_EAST_ISLANDS){const rings=g.rings.map(r=>r.map(h.local));h.plate(rings,grass,.07,.02);
   for(const ring of rings)for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.05)continue;const p=[a[0],.16,a[1]],q=[b[0],.16,b[1]],r=[a[0],.02,a[1]],s=[b[0],.02,b[1]],n=[-dz/len*.09,dx/len*.09],u=[a[0]+n[0],.16,a[1]+n[1]],v=[b[0]+n[0],.16,b[1]+n[1]];h.surface([[p,r,q],[q,r,s],[p,q,u],[q,v,u]],white);}
  }
  for(const f of CASTLE_EAST_NATIVE.filter(f=>f.properties.class!=='roof')){const masses=CASTLE_EAST_MASSES.filter(b=>(b.sourceId??b.id)===f.id).map(b=>({...b,local:b.rings.map(r=>r.map(h.local))}));h.faces(f.geometry.coordinates.map(r=>r.map(h.local)),face=>{
   const n=Math.floor(face.len/4.5);for(let i=0;i<n;i++){const u=(i+.5)*face.len/n-face.len/2,p=face.at(u,0,-.05),b=masses.find(b=>areaInside([p[0],p[2]],b.local))||masses[0],rows=b.wallHeight>6?2:1;
    for(let row=0;row<rows;row++){const y=1.9+row*3.3,w=rows===2?1.35:1.45;face.part(white,w+.16,1.65,.06,u,y,.035);face.part(shade,w,1.45,.07,u,y,.075);face.part(white,.06,1.45,.04,u,y,.12);if(rows===2){face.part(shade,w+.22,.12,.65,u,y+.72,.3);for(let j=0;j<4;j++)face.part(white,w,.035,.03,u,y-.48+j*.32,.12);}}
   }
  });}
  for(const post of CASTLE_EAST_POSTS){const [x,z]=h.local(post.position);k.box(white,.24,post.height,.24,x,post.height/2,z);}
  // Perforations remain actual visible holes. Collision protects the whole low
  // panel because the narrow slots are too small for a person to pass through.
  for(const w of CASTLE_EAST_WALLS){const A=h.local(w.a),B=h.local(w.b),len=Math.hypot(B[0]-A[0],B[1]-A[1]),s=new T.Shape([new T.Vector2(-len/2,0),new T.Vector2(len/2,0),new T.Vector2(len/2,w.height),new T.Vector2(-len/2,w.height)]);
   for(let row=0;row<2;row++)for(let i=0;i<3;i++){const x=(i-1)*len/4+(row?len/10:0),y=.65+row*.48;s.holes.push(new T.Path([new T.Vector2(x-.055,y),new T.Vector2(x+.055,y),new T.Vector2(x+.055,y+.28),new T.Vector2(x-.055,y+.28)]));}
   const mesh=k.mesh(new T.ShapeGeometry(s),white,(A[0]+B[0])/2,.02,(A[1]+B[1])/2);mesh.rotation.y=-Math.atan2(B[1]-A[1],B[0]-A[0]);const post=k.box(white,.22,w.height+.12,.22,A[0],w.height/2,A[1]);post.rotation.y=mesh.rotation.y;
  }
  // Low-cost palms instead of a sphere for every leaf. No update callback.
  for(const [i,p] of CASTLE_EAST_TREES.entries()){const [x,z]=h.local(p),height=6.5+(i%3)*.4;k.mesh(new T.CylinderGeometry(.14,.23,height,5),trunk,x,height/2,z);for(let j=0;j<8;j++){const a=j*Math.PI/4,at=(r,y,t=0)=>[x+Math.cos(a)*r+Math.sin(a)*t,y,z+Math.sin(a)*r-Math.cos(a)*t];h.surface([[at(0,height),at(1.8,height+.2,.27),at(3.2,height-.55)],[at(0,height),at(3.2,height-.55),at(1.8,height+.2,-.27)]],leaf);}}
 }
});}
