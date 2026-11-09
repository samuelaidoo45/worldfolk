import * as T from './three.module.js';
import {CIVIC_INTERIOR_FRONTAGE as F,civicInteriorPoint} from './civic-roadside-data.js';

// The full facade reference is historical. Native ownership and the closed
// inner doorway are retained; the estimated veranda is not official admission.
let balusters;
function balusterTexture(){
 if(balusters)return balusters;
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const v=y/size,half=.13+.16*Math.sin(v*Math.PI)**2,spindle=Math.abs(x/size-.5)<half;
  const tone=y<5||y>58||spindle?225:96,i=(y*size+x)*4;
  data[i]=data[i+1]=data[i+2]=tone;data[i+3]=255;
 }
 balusters=new T.DataTexture(data,size,size);balusters.name='worldfolk-original-civic-balusters';
 balusters.colorSpace=T.SRGBColorSpace;balusters.wrapS=balusters.wrapT=T.RepeatWrapping;
 balusters.magFilter=T.LinearFilter;balusters.minFilter=T.LinearMipmapLinearFilter;
 balusters.generateMipmaps=true;balusters.needsUpdate=true;balusters.userData.shared=true;
 return balusters;
}
export function renderInteriorMinistry(b,rings,k,h,detail='near'){
 const near=detail!=='medium',pale=h.material('#d8d5c7','paint'),grey=h.material('#797b72','paint'),dark=h.material('#303e40','glass');
 const rail=h.material('#ded9c7','paint');rail.map=balusterTexture();
 const local=p=>h.local(p),at=(x,y,z)=>{const p=local(civicInteriorPoint(x,z));return[p[0],y,p[1]];};
 const rotation=F.frame.rotation*Math.PI/180;
 const box=(ma,w,height,d,x,y,z)=>{const o=k.box(ma,w,height,d,...at(x,y,z));o.rotation.y=rotation;return o;};
 const panel=(ma,x,y,z,w,height,repeat=1)=>{
  const ps=[at(x-w/2,y-height/2,z),at(x+w/2,y-height/2,z),at(x+w/2,y+height/2,z),at(x-w/2,y+height/2,z)],g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(ps.flat(),3));g.setAttribute('uv',new T.Float32BufferAttribute([repeat,0,0,0,0,1,repeat,1],2));g.setIndex([0,2,1,0,3,2]);g.computeVertexNormals();k.mesh(g,ma);
 };
 h.plate(F.bodyRings.map(r=>r.map(local)),pale,b.wallHeight);
 h.roof(b,rings,h.material('#898d84','roof-metal'),{fascia:false});
 // Native roof contour remains the outer envelope. The recessed solid wall
 // creates a genuine open colonnade rather than a painted doorway on a box.
 for(const s of F.navigation.surfaces)box(pale,s.w,s.y-s.base,s.d,s.x,(s.y+s.base)/2,s.z);
 for(const c of F.columns){
  const profile=[[F.columnBaseRadius,0],[F.columnRadius,.20],[F.columnRadius,F.columnHeight-.20],[F.columnBaseRadius,F.columnHeight]].map(([r,y])=>new T.Vector2(r,y));
  const column=k.mesh(new T.LatheGeometry(profile,5),grey,...at(c.x,F.porchHeight,c.z));column.rotation.y=rotation;
 }
 for(const s of F.navigation.solids){
  box(pale,s.w,.10,.22,s.x,s.base+.05,s.z);
  box(grey,s.w,.12,.24,s.x,s.top-.06,s.z);
  panel(rail,s.x,(s.base+s.top)/2,s.z-.09,s.w,s.top-s.base-.15,Math.max(1,Math.round(s.w/.36)));
 }
 box(grey,F.length,.22,.52,0,b.wallHeight-.12,.22);
 box(pale,F.length,.24,.48,0,b.wallHeight+.11,.22);
 // Upper balustrade and its solid piers follow the long native front edge.
 panel(rail,0,b.wallHeight+.58,.18,F.length-.35,.72,Math.round(F.length/.40));
 for(const x of [-F.length*.48,-F.length*.25,F.length*.25,F.length*.48])box(pale,.65,.95,.38,x,b.wallHeight+.48,.20);
 box(grey,F.length,.12,.5,0,b.wallHeight+1.02,.20);
 const crestFrame=k.mesh(new T.CircleGeometry(1.3,10,0,Math.PI),pale,...at(0,5.3,.09));crestFrame.scale.y=.34;crestFrame.rotation.y=rotation+Math.PI;
 if(near&&typeof document!=='undefined'){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=192;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#315575';ctx.fillRect(0,0,256,192);ctx.fillStyle='#eee9dd';ctx.textAlign='center';ctx.font='bold 43px sans-serif';
  for(const [i,line]of ['MINISTRY','OF THE','INTERIOR'].entries())ctx.fillText(line,128,48+i*57,245);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  panel(new T.MeshStandardMaterial({map:texture,roughness:.9,side:T.DoubleSide}),0,4.96,-.10,2.1,1.0);
 }
 // Closed entry at the rear of the veranda; no unseen room layout.
 panel(dark,0,1.65,F.recess-.08,2.25,2.55);
 for(let i=1;i<F.columns.length-1;i+=2){
  const x=(F.columns[i].x+F.columns[i+1].x)/2;if(Math.abs(x)<F.entryWidth/2)continue;
  panel(dark,x,2.35,F.recess-.08,Math.min(1.7,F.length/F.columnCount*.65),2.65);
  if(near)for(const d of[-.5,0,.5])panel(pale,x+d,2.35,F.recess-.10,.025,2.6);
 }
 // Hidden elevations stay restrained estimates rather than invented wings.
 h.faces(F.bodyRings.map(r=>r.map(local)),f=>{
  const a=f.at(0,0,0),n=f.at(0,0,1),front=at(0,0,-1),center=at(0,0,0);
  if((n[0]-a[0])*(front[0]-center[0])+(n[2]-a[2])*(front[2]-center[2])>.8)return;
  const count=Math.max(1,Math.floor(f.len/5));
  for(let j=0;j<count;j++){
   const x=(j+.5)*f.len/count-f.len/2,ps=[f.at(x-.5,1.1,.035),f.at(x+.5,1.1,.035),f.at(x+.5,2.9,.035),f.at(x-.5,2.9,.035)],g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(ps.flat(),3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();k.mesh(g,dark);
  }
 });
 return true;
}
