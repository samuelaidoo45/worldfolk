import * as T from './three.module.js';
import {tagSurface} from './graphics-materials.js';
import {createMahamaNeighbourhood} from './mahama-neighbourhood.js';
import {GEESE_FRONTAGE,geesePoint} from './geese-frontage-data.js';
import {GEESE_PAVEMENTS,GEESE_FENCE_SPANS,GEESE_FENCE,GEESE_FRAME,GEESE_TREES} from './geese-frontage-map.js';
// Geometry only: opaque wire ribbons avoid alpha overdraw/texture downloads.
// Existing trees are reused; a capped set fills the observed canopy rhythm.
// No NPCs, lights, alpha blending, animation or new shadow casters.
export function createGeeseFrontage(site=GEESE_FRONTAGE,{detail='near'}={}){const medium=detail==='medium';const model=createMahamaNeighbourhood(site,{masses:[],baseGround:false,decorate(k,h){
 const paving=h.material('#a9a69a','paving'),edge=h.material('#bdb7a5','paint'),iron=h.material('#48564a','paint');
 for(const ring of GEESE_PAVEMENTS)h.plate([ring.map(h.local)],paving,0,.065);
 const at=(x,y,z)=>{const [X,Z]=h.local(geesePoint(x,z));return[X,y,Z];};
 function ribbon(a,b,width,ma=iron){const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz),n=[dy*GEESE_FRAME.axis[0],dz*GEESE_FRAME.axis[1]-dx*GEESE_FRAME.axis[0],-dy*GEESE_FRAME.axis[1]],length=Math.hypot(...n)||len,v=n.map(v=>v/length*width/2),p=a.map((n,i)=>n-v[i]),q=a.map((n,i)=>n+v[i]),r=b.map((n,i)=>n-v[i]),s=b.map((n,i)=>n+v[i]);h.surface([[p,q,r],[q,s,r]],ma);}
 for(const [start,end] of GEESE_FENCE_SPANS){
 for(const z of [5.4,8])ribbon(at(start,.071,z),at(end,.071,z),.065,edge);
 for(const y of [.3,GEESE_FENCE.height])ribbon(at(start,y,9.2),at(end,y,9.2),.035);
 // Near wire forms open diagonal diamonds, with no alpha-cutout texture.
 // Clip only these bounded line endpoints; no polygon clipping in rendering.
 const low=.25,high=GEESE_FENCE.height,span=high-low;
 if(medium){for(let x=start;x<=end;x+=5.5)ribbon(at(x,low,9.2),at(x,high,9.2),.045);}
 else for(let x=start-span;x<=end+span;x+=1.1)for(const side of [-1,1]){const finish=x+side*span,t0=Math.max(0,Math.min((start-x)/(finish-x),(end-x)/(finish-x))),t1=Math.min(1,Math.max((start-x)/(finish-x),(end-x)/(finish-x)));if(t1<=t0)continue;ribbon(at(x+side*span*t0,low+span*t0,9.2),at(x+side*span*t1,low+span*t1,9.2),.012);}
 if(!medium)for(let x=start;x<=end;x+=5.5){const [X,,Z]=at(x,0,9.2),post=k.box(iron,.065,GEESE_FENCE.height,.065,X,GEESE_FENCE.height/2,Z);post.rotation.y=Math.atan2(GEESE_FRAME.axis[1],GEESE_FRAME.axis[0]);}
 }
 // Trunk and crown use one vertex-coloured material / one batched draw.
 const treeMaterial=tagSurface(new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide}),'paint');
 const coloured=(geometry,color,x,y,z,scale)=>{const rgb=new T.Color(color),count=geometry.attributes.position.count,a=new Float32Array(count*3);for(let i=0;i<count;i++)a.set(rgb.toArray(),i*3);geometry.setAttribute('color',new T.BufferAttribute(a,3));const o=k.mesh(geometry,treeMaterial,x,y,z);if(scale)o.scale.set(...scale);return o;};
 for(const [i,t] of GEESE_TREES.entries()){const [x,z]=h.local(t.position);coloured(new T.CylinderGeometry(.12,.23,t.height,medium?3:4),i%2?'#776b53':'#71634e',x,t.height/2,z);if(!medium){coloured(new T.IcosahedronGeometry(1,0),'#64724b',x+1,t.height-.8,z+.4,[t.radius*.8,1.9,t.radius*.85]);}coloured(medium?new T.OctahedronGeometry(1,0):new T.IcosahedronGeometry(1,0),i%2?'#596b45':'#68744d',x,t.height,z,[t.radius,medium?1.9:2.3,t.radius]);}
 }});model.group.traverse(o=>{if(o.isMesh)o.castShadow=false;});return model;}
