import {VALCO_MAIN_TREE} from './valco-main-tree-data.js';
import {CIVIC_FINANCE_WEST_NATURE} from './civic-roadside-map.js';
import * as T from './three.module.js';
import {CIVIC_FINANCE_LOW,CIVIC_PREPARED_ROOFS,CIVIC_VALCO_COMPOUND as F,CIVIC_VALCO_SOUTH_GROUND as S,CIVIC_VALCO_SOUTHWEST_ROADSIDE as SW} from './civic-roadside-map.js';
import {civicLouvreTexture,renderCivicPreparedPlants} from './civic-roadside.js';
const sectionedRoofs=new Map(CIVIC_PREPARED_ROOFS.filter(r=>r.bodySections).map(r=>[r.sourceId,r]));

// Historical public-approach observation, estimated hidden elevations. All
// bodies/roof planes retain their native contours; no official/private entry.
export function renderCivicValcoCompound(b,rings,k,h,detail='near'){
 if(!b.family.startsWith('valco-'))return false;
 const near=detail!=='medium',pale=h.material('#ddd3ac','paint'),green=h.material('#50745f','paint'),window=h.material('#536761','glass');
 window.map=civicLouvreTexture();for(const material of[pale,green,window])material.userData.civicFrontagePrepared=true;
 const sectioned=sectionedRoofs.get(b.id);
 if(sectioned)for(const s of sectioned.bodySections)h.plate(s.rings.map(r=>r.map(h.local)),pale,s.wallHeight);
 else h.plate(rings,pale,b.wallHeight);
 h.roof(b,rings,h.material(b.roofColor,'roof-metal',true),{fascia:false});
 const observation=F.facades.find(f=>f.sourceId===b.id);
 const panel=(f,material,u,y,width,height,out=.04,repeat=1)=>{
  const g=new T.BufferGeometry(),points=[f.at(u-width/2,y-height/2,out),f.at(u+width/2,y-height/2,out),f.at(u+width/2,y+height/2,out),f.at(u-width/2,y+height/2,out)];
  g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,repeat,0,repeat,1,0,1],2));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();k.mesh(g,material);
 };
 h.faces(rings,f=>{
  const observed=f.ringIndex===0&&observation.observedFaces.includes(f.faceIndex),bays=Math.max(1,Math.floor(f.len/(observed?F.bayWidth:5.5)));
  if(!observed&&observation.unobservedFacesNeutral)return;
  // Repeated openings in the observed wings, restrained strips on hidden faces;
  // neither asserts a surveyed room layout or current tenant.
  const frontage=f.ringIndex===0&&observation.frontage?.faceIndex===f.faceIndex?observation.frontage:null;
  if(frontage){
   for(const fraction of frontage.windowFractions){
    const u=(fraction-.5)*f.len,w=frontage.windowWidth,y=frontage.windowCenter,height=frontage.windowHeight;
    panel(f,pale,u,y,w+.16,height+.16,.05);panel(f,window,u,y,w,height,.055);
    if(near){
     // Original grille geometry; no research pixels or per-frame animation.
     for(const t of[-.4,-.2,0,.2,.4])panel(f,observation.neutralFascia?h.material('#303e40','paint'):green,u+t*w,y,.025,height,.075);
     for(const t of[-.25,.25])panel(f,observation.neutralFascia?h.material('#303e40','paint'):green,u,y+t*height,w,.025,.075);
    }
   }
  }else if(observed){
   for(let i=0;i<bays;i++){
    const u=(i+.5)*f.len/bays-f.len/2,w=Math.min(1.65,f.len/bays-.22);
    panel(f,pale,u,F.windowCenter,w+.16,F.windowHeight+.16,.05);
    panel(f,window,u,F.windowCenter,w,F.windowHeight,.055);
   }
   if(near)panel(f,green,0,1.03,f.len,.055,.06);
  }else if(!observation.hiddenFacesNeutral)panel(f,window,0,F.windowCenter,Math.max(.3,f.len-.5),1.15,.035,bays);
  if(sectioned)for(const s of sectioned.wallSpans.filter(s=>s.ringIndex===f.ringIndex&&s.faceIndex===f.faceIndex))panel(f,observation.neutralFascia?pale:green,((s.minFraction+s.maxFraction)/2-.5)*f.len,s.wallHeight-.09,(s.maxFraction-s.minFraction)*f.len,.17,.055);
  else panel(f,observation.neutralFascia?pale:green,0,b.wallHeight-.09,f.len,.17,.055);
 });
 if(observation.frontage)for(const seed of observation.frontage.units||[observation.frontage]){
  const u=seed.unit,[x,z]=h.local(u.position),yaw=Math.atan2(u.axis[1],u.axis[0]),cream=h.material('#b7aa94','paint'),metal=h.material('#303e40','paint');
  for(const material of[cream,metal])material.userData.civicFrontagePrepared=true;
  const part=(ma,w,height,depth,along,y,out=0)=>{const box=k.box(ma,w,height,depth,x+u.axis[0]*along+u.normal[0]*out,y,z-u.axis[1]*along-u.normal[1]*out);box.rotation.y=yaw;return box;};
  part(cream,seed.unitWidth,seed.unitHeight,seed.unitDepth,0,seed.unitBase+seed.unitHeight/2);
  if(near)for(const t of[-.3,-.15,0,.15,.3])part(metal,seed.unitWidth*.72,.012,.006,0,seed.unitBase+seed.unitHeight*(.5+t),seed.unitDepth/2+.004);
  const y=u.base+u.height/2,bar=near?.025:.13,front=u.depth/2-bar/2;
  // Coarse distant frame retains the fixture silhouette. Fine bars are near only.
  if(seed.cage!==false)for(const side of[-1,1]){
   part(metal,u.width,bar,bar,0,y+side*(u.height/2-bar/2),front);
   part(metal,bar,u.height,bar,side*(u.width/2-bar/2),y,front);
   if(near)for(const edge of[-1,1])part(metal,.025,.025,u.depth,side*(u.width/2-.012),y+edge*(u.height/2-.012));
  }
  if(near&&seed.cage!==false){
   for(const t of[-.25,0,.25])part(metal,.018,u.height,.018,t*u.width,y,front);
   for(const t of[-.25,0,.25])part(metal,u.width,.018,.018,0,y+t*u.height,front);
  }
 }
 return true;
}
// Original compact strokes in unit coordinates, across then up.
const gateLetters={
 I:[[.5,0,.5,1]],
 N:[[0,0,0,1],[0,1,1,0],[1,0,1,1]],
 O:[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],
 U:[[0,1,0,0],[0,0,1,0],[1,0,1,1]],
 T:[[0,1,1,1],[.5,1,.5,0]]
};
let boundaryMap;
function boundaryTexture(){
 if(boundaryMap)return boundaryMap;
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const row=Math.floor(y/16),u=(x+(row%2)*8)%16,v=y%16,hole=u>8&&u<14&&v>2&&v<13,tone=hole?74:232+((x+y)%7),i=(y*size+x)*4;
  data[i]=tone;data[i+1]=tone;data[i+2]=tone-4;data[i+3]=255;
 }
 boundaryMap=new T.DataTexture(data,size,size);boundaryMap.name='worldfolk-original-valco-staggered-boundary';boundaryMap.colorSpace=T.SRGBColorSpace;boundaryMap.wrapS=boundaryMap.wrapT=T.RepeatWrapping;boundaryMap.generateMipmaps=true;boundaryMap.minFilter=T.LinearMipmapLinearFilter;boundaryMap.magFilter=T.LinearFilter;boundaryMap.userData.shared=true;boundaryMap.needsUpdate=true;return boundaryMap;
}
function renderGateLeaf(leaf,h,metal,detail){
 const a=h.local(leaf.a),b=h.local(leaf.b),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length,triangles=[];
 const point=(u,y)=>[a[0]+dx*u,y,a[1]+dz*u];
 const panel=(u0,u1,y0,y1)=>{
  const a=point(u0,y0),b=point(u1,y0),c=point(u1,y1),d=point(u0,y1);
  triangles.push([a,b,c],[a,c,d]);
 };
 for(const y of [leaf.minHeight,leaf.height-.05])panel(0,length,y,y+.05);
 const bars=Math.ceil(length/(detail==='medium'?.6:.42));
 for(let i=0;i<=bars;i++){
  const u=i*length/bars;
  panel(Math.max(0,u-.012),Math.min(length,u+.012),leaf.minHeight,leaf.height);
 }
 h.surface(triangles,metal);
}

function renderGateBooth(booth,h,pale,metal){
 const rings=booth.solid.rings.map(r=>r.map(h.local));
 h.plate(rings,pale,booth.wallHeight);
 const [a,b,c,d]=rings[0].map(([x,z],i)=>[x,booth.wallHeight+(i===2||i===3?booth.rise:0),z]);
 h.surface([[a,d,c],[a,c,b]],metal);
 const top=booth.wallHeight,base=(p)=>[p[0],top,p[2]];
 h.surface([[a,base(d),d],[b,c,base(c)],[d,base(d),base(c)],[d,base(c),c]],pale);
 h.faces(rings,face=>{
  if(face.faceIndex!==0)return;
  const w=booth.windowWidth,y=1.34,height=booth.windowHeight;
  const [a,b,c,d]=[face.at(-w/2,y-height/2,.011),face.at(w/2,y-height/2,.011),
   face.at(w/2,y+height/2,.011),face.at(-w/2,y+height/2,.011)];
  h.surface([[a,b,c],[a,c,d]],metal);
 });
}

export function decorateCivicValcoCompound(site,k,h,detail='near'){
 if(site.zone==='west-south')renderCivicPreparedPlants([...CIVIC_FINANCE_LOW.plants,...CIVIC_FINANCE_WEST_NATURE.plants,VALCO_MAIN_TREE],k,h,detail);
 if(site.zone!==F.zone)return;
 renderCivicPreparedPlants([...F.plants,...S.plants,...SW.plants],k,h,detail);
 const pale=h.material('#d8d5c7','paint'),green=h.material('#50745f','paint'),metal=h.material('#303e40','paint'),screen=h.material('#eee4c6','paint');
 screen.map=boundaryTexture();for(const material of[pale,green,metal,screen])material.userData.civicFrontagePrepared=true;
 renderGateBooth(F.gateBooth,h,pale,metal);
 renderGateLeaf(F.pedestrianLeaf,h,metal,detail);
 h.plate(F.pedestrianPier.rings.map(r=>r.map(h.local)),pale,F.pedestrianPier.height);
 for(const B of [F.boundary,F.exitBoundary]){
  for(const wall of B.walls){
   const rings=wall.rings.map(r=>r.map(h.local));h.plate(rings,pale,wall.height);
   h.faces(rings,f=>{
    const y0=.18,y1=wall.height-.12,g=new T.BufferGeometry(),points=[f.at(-f.len/2,y0,.003),f.at(f.len/2,y0,.003),f.at(f.len/2,y1,.003),f.at(-f.len/2,y1,.003)];
    g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,f.len/.6,0,f.len/.6,(y1-y0)/.25,0,(y1-y0)/.25],2));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();k.mesh(g,screen);
   });
  }
  const yaw=(180-B.heading)*Math.PI/180,label=B.role.toUpperCase();
  for(const [index,post] of B.gatePosts.entries()){
   const [x,z]=h.local(post.position);
   const body=k.box(pale,B.postWidth,post.height,B.postWidth,x,post.height/2,z);
   body.rotation.y=yaw;
   const cap=k.box(metal,B.postWidth+.04,.15,B.postWidth+.04,x,post.height-.075,z);
   cap.rotation.y=yaw;
   if(detail==='medium'||index!==1)continue;
   const out=B.postWidth/2+.022;
   const point=(u,v)=>[x-u*Math.cos(yaw)-out*Math.sin(yaw),post.height-.112+v,z+u*Math.sin(yaw)-out*Math.cos(yaw)];
   for(const [letterIndex,char] of [...label].entries()){
    const u=(letterIndex-(label.length-1)/2)*.063-.021;
    for(const [x1,y1,x2,y2] of gateLetters[char]){
     const start=[u+x1*.042,y1*.074],end=[u+x2*.042,y2*.074];
     const dx=end[0]-start[0],dy=end[1]-start[1],width=.006/Math.hypot(dx,dy);
     const edge=([a,b],side)=>point(a-side*dy*width,b+side*dx*width);
     const a=edge(start,-1),b=edge(end,-1),c=edge(end,1),d=edge(start,1);
     h.surface([[a,b,c],[a,c,d]],pale);
    }
   }
  }
  for(const leaf of B.gateLeaves)renderGateLeaf(leaf,h,metal,detail);
 }

}
