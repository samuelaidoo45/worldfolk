import {CIVIC_STREET_STYLE} from '../../public/game/civic-street-style.js';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';

// Small immutable street elements, prepared off the gameplay thread. Coordinates
// are [longitude, height metres, latitude]; x is across / z along lamp heading.
export function prepareCivicSolarLamp(seed){
  const positions=[],colors=[],uv=[],indices=[],colliders=[],heading=seed.heading*Math.PI/180;
  const point=([x,y,z])=>{const p=offsetMetres(seed.position,x*Math.cos(heading)+z*Math.sin(heading),-x*Math.sin(heading)+z*Math.cos(heading));return[p[0],y,p[1]];};
  const hull=points=>{
    const ps=[...new Map(points.map(([x,,z])=>[x+','+z,[x,z]])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),half=ps=>{const out=[];for(const p of ps){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out;};
    const ring=[...half(ps).slice(0,-1),...half([...ps].reverse()).slice(0,-1)];return[...ring,ring[0]].map(([x,z])=>{const p=point([x,0,z]);return[p[0],p[2]];});
  };
  function part(id,points,triangles,color,textured=false){
    const start=positions.length/3,c=new T.Color(color).toArray();
    points.forEach((p,i)=>{positions.push(...point(p));colors.push(...c);const [u,v,U,V]=CIVIC_STREET_STYLE.solar;uv.push(...(textured?[[u,v],[U,v],[U,V],[u,V]][i]:CIVIC_STREET_STYLE.solid));});
    indices.push(...triangles.map(i=>i+start));
    colliders.push({id:'civic-solar:'+seed.id+':'+id,rings:[hull(points)],minHeight:Math.min(...points.map(p=>p[1])),height:Math.max(...points.map(p=>p[1])),noDoor:true});
  }
  const radius=seed.radius,H=seed.height,pole=[];
  for(const y of [0,H])for(let i=0;i<6;i++)pole.push([Math.sin(i*Math.PI/3)*radius,y,Math.cos(i*Math.PI/3)*radius]);
  const sides=[];for(let i=0;i<6;i++){const j=(i+1)%6;sides.push(i,j,i+6,j,j+6,i+6);}for(let i=1;i<5;i++)sides.push(0,i+1,i,6,6+i,7+i);
  part('pole',pole,sides,'#9ba19a');
  const boxIndices=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
  const prism=(a,b,width,depth)=>{
    const d=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize(),u=new T.Vector3(width/2,0,0),v=new T.Vector3().crossVectors(d,u).normalize().multiplyScalar(depth/2);
    return[a,b].flatMap(p=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>new T.Vector3(...p).addScaledVector(u,x).addScaledVector(v,z).toArray()));
  };
  const end=[0,seed.armHeight+.3,seed.armLength];
  part('arm',prism([0,seed.armHeight,0],end,.055,.055),boxIndices,'#9ba19a');
  const head=[[-.24,end[1]-.08,end[2]-.11],[.24,end[1]-.08,end[2]-.11],[.24,end[1]-.08,end[2]+.11],[-.24,end[1]-.08,end[2]+.11],[-.24,end[1],end[2]-.11],[.24,end[1],end[2]-.11],[.24,end[1],end[2]+.11],[-.24,end[1],end[2]+.11]];
  part('head',head,boxIndices,'#d5d5c7');
  const panel=[[-seed.panelWidth/2,-seed.panelDepth/2],[seed.panelWidth/2,-seed.panelDepth/2],[seed.panelWidth/2,seed.panelDepth/2],[-seed.panelWidth/2,seed.panelDepth/2]].map(([x,z])=>[x,H+z*Math.sin(seed.panelTilt*Math.PI/180),z*Math.cos(seed.panelTilt*Math.PI/180)]);
  part('panel-top',panel,[0,1,2,0,2,3],'#284759',true);
  // A separate grey back preserves the photographed thin panel from below.
  // Its collision is the same envelope as the visible top and back together.
  part('panel-back',panel.map(([x,y,z])=>[x,y-.025,z]),[0,2,1,0,3,2],'#737c79');
  const top=colliders.find(c=>c.id.endsWith(':panel-top')),back=colliders.pop();top.minHeight=back.minHeight;
  return {...seed,geometry:{positions,colors,uv,indices},colliders};
}

// Historical roadside notice, not a route/access rule. The pole and elevated
// board use the same envelopes as their visible geometry; no solid box below.
export function prepareCivicAccessBoard(seed){
  const positions=[],colors=[],uv=[],indices=[],heading=seed.heading*Math.PI/180;
  const point=([x,y,z])=>{const p=offsetMetres(seed.position,x*Math.cos(heading)+z*Math.sin(heading),-x*Math.sin(heading)+z*Math.cos(heading));return[p[0],y,p[1]];};
  const append=(points,triangles,color,tex)=>{
    const start=positions.length/3,c=new T.Color(color).toArray();
    points.forEach((p,i)=>{positions.push(...point(p));colors.push(...c);uv.push(...(tex?.[i]||CIVIC_STREET_STYLE.solid));});
    indices.push(...triangles.map(i=>i+start));
  };
  const levels=[0,.5,1,1.5,2,seed.poleHeight];
  for(let band=1;band<levels.length;band++){
    const p=[];for(const y of [levels[band-1],levels[band]])for(let i=0;i<6;i++)p.push([Math.sin(i*Math.PI/3)*seed.poleRadius,y,Math.cos(i*Math.PI/3)*seed.poleRadius]);
    const faces=[];for(let i=0;i<6;i++){const j=(i+1)%6;faces.push(i,i+6,j,j,i+6,j+6);}
    append(p,faces,band%2?'#424d4b':'#ffffff');
  }
  const w=seed.width/2,bottom=seed.centerHeight-seed.height/2,top=seed.centerHeight+seed.height/2;
  // Mount ahead of the post so it cannot cover the lettering at the centre.
  const board=[[-w,bottom,.025],[w,bottom,.025],[w,top,.025],[-w,top,.025],[-w,bottom,.07],[w,bottom,.07],[w,top,.07],[-w,top,.07]];
  append(board,[0,1,2,0,2,3,0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0],'#737c79');
  const [u,v,U,V]=CIVIC_STREET_STYLE.notice;
  // Geographic north becomes negative render-z. Reverse U so the viewer on
  // the signed approach reads left-to-right after that frame reflection.
  append(board.slice(4),[0,2,1,0,3,2],'#ffffff',[[U,v],[u,v],[u,V],[U,V]]);
  const ring=points=>{const r=points.map(([x,z])=>{const p=point([x,0,z]);return[p[0],p[2]];});return[...r,r[0]];};
  const pole=Array.from({length:6},(_,i)=>[Math.sin(i*Math.PI/3)*seed.poleRadius,Math.cos(i*Math.PI/3)*seed.poleRadius]);
  return {...seed,geometry:{positions,colors,uv,indices,noticeVertexStart:positions.length/3-4},colliders:[
    {id:'civic-access:'+seed.id+':pole',rings:[ring(pole)],minHeight:0,height:seed.poleHeight,noDoor:true},
    {id:'civic-access:'+seed.id+':board',rings:[ring([[-w,.025],[w,.025],[w,.07],[-w,.07]])],minHeight:bottom,height:top,noDoor:true}
  ]};
}

// Dated two-post compound name board. Its original lettering occupies unused
// street-atlas space; the same component envelopes feed renderer and physics.
export function prepareCivicCompoundSign(seed){
 const positions=[],colors=[],uv=[],indices=[],colliders=[],angle=seed.heading*Math.PI/180;
 const point=([x,y,z])=>{const p=offsetMetres(seed.position,x*Math.cos(angle)+z*Math.sin(angle),-x*Math.sin(angle)+z*Math.cos(angle));return[p[0],y,p[1]];};
 const append=(points,faces,color,tex)=>{
  const start=positions.length/3,c=new T.Color(color).toArray();
  points.forEach((p,i)=>{positions.push(...point(p));colors.push(...c);uv.push(...(tex?.[i]||CIVIC_STREET_STYLE.solid));});indices.push(...faces.map(i=>i+start));
 };
 const box=(id,width,height,depth,x,y,z,color)=>{
  const corners=[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]].map(([a,b,c])=>[x+a*width/2,y+b*height/2,z+c*depth/2]);
  append(corners,[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7],color);
  const ring=corners.slice(0,4).map(p=>{const q=point(p);return[q[0],q[2]];});ring.push(ring[0]);
  colliders.push({id:seed.id+':'+id,rings:[ring],minHeight:y-height/2,height:y+height/2,noDoor:true});
 };
 for(const side of[-1,1])box('post:'+side,seed.postWidth,seed.postHeight,seed.postWidth,side*seed.postSpacing/2,seed.postHeight/2,0,'#d8d5c7');
 box('board',seed.width,seed.height,seed.depth,0,seed.centerHeight,.02,seed.colour);
 const w=seed.width/2,b=seed.centerHeight-seed.height/2,t=b+seed.height,z=.02+seed.depth/2+.002,[u,v,U,V]=CIVIC_STREET_STYLE.valcoSign;
 append([[-w,b,z],[w,b,z],[w,t,z],[-w,t,z]],[0,2,1,0,3,2],'#ffffff',[[U,v],[u,v],[u,V],[U,V]]);
 return {...seed,geometry:{positions,colors,uv,indices,labelVertexStart:positions.length/3-4},colliders};
}

// A bound historical utility mast, not an invented live electrical network.
// Six-sided tapered shaft and two clamp bands share one street material. The
// conservative ground envelope also covers its small attached junction case.
export function prepareCivicUtilityPole(seed){
 const geometry={positions:[],colors:[],uv:[],indices:[]};
 const point=([x,y,z])=>{const p=offsetMetres(seed.position,x,z);return[p[0],y,p[1]];};
 const append=(points,triangles,colour)=>{
  const start=geometry.positions.length/3,c=new T.Color(colour).toArray();
  for(const p of points){geometry.positions.push(...point(p));geometry.colors.push(...c);geometry.uv.push(...CIVIC_STREET_STYLE.solid);}
  geometry.indices.push(...triangles.map(i=>i+start));
 };
 const cylinder=(bottom,top,r0,r1,colour)=>{
  const points=[bottom,top].flatMap((y,j)=>Array.from({length:6},(_,i)=>[Math.sin(i*Math.PI/3)*(j?r1:r0),y,Math.cos(i*Math.PI/3)*(j?r1:r0)])),faces=[];
  for(let i=0;i<6;i++){const j=(i+1)%6;faces.push(i,j,i+6,j,j+6,i+6);}
  for(let i=1;i<5;i++)faces.push(0,i+1,i,6,6+i,7+i);
  append(points,faces,colour);
 };
 cylinder(seed.base,seed.base+seed.height,seed.radius,seed.topRadius,'#8f9998');
 const mediumGeometry=Object.fromEntries(Object.entries(geometry).map(([key,value])=>[key,[...value]]));
 for(const height of seed.clampHeights)cylinder(seed.base+height-.035,seed.base+height+.035,seed.radius+.018,seed.radius+.018,'#d4d7d0');
 const c=seed.case,w=c.width/2,d=c.depth/2,z=-seed.radius-d;
 const box=[[-w,c.bottom,z-d],[w,c.bottom,z-d],[w,c.bottom,z+d],[-w,c.bottom,z+d],[-w,c.top,z-d],[w,c.top,z-d],[w,c.top,z+d],[-w,c.top,z+d]].map(([x,y,z])=>[x,y+seed.base,z]);
 append(box,[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7],'#76817f');
 const r=Math.max(seed.radius+.018,w),south=-seed.radius-c.depth;
 const ring=[[-r,south],[r,south],[r,r],[-r,r],[-r,south]].map(([x,z])=>offsetMetres(seed.position,x,z));
 return {...seed,geometry,mediumGeometry,colliders:[{id:seed.id+':mast',rings:[ring],minHeight:seed.base,height:seed.base+seed.height,noDoor:true}]};
}
