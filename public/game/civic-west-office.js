import {renderValcoSupermarketEntrance} from './valco-supermarket-entrance.js';
import {CIVIC_NOTICE_GLYPHS} from './civic-street-elements.js';
import * as T from './three.module.js';
import {CIVIC_WEST_OFFICE as F} from './civic-roadside-map.js';

// Original procedural window pattern. Source photographs are research, not assets.
let windowMap;
export function officeWindowMap(){
 if(windowMap)return windowMap;
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const frame=x<2||x>61||Math.abs(x-32)<1||y<2||y>61,louvre=y%16===0,tone=frame?184:louvre?78:46+Math.floor(x/32)*12;
  const i=(y*size+x)*4;data[i]=tone;data[i+1]=tone+3;data[i+2]=tone+4;data[i+3]=255;
 }
 windowMap=new T.DataTexture(data,size,size);windowMap.name='worldfolk-original-starlets-office-window';
 windowMap.colorSpace=T.SRGBColorSpace;windowMap.wrapS=windowMap.wrapT=T.RepeatWrapping;windowMap.generateMipmaps=true;windowMap.minFilter=T.LinearMipmapLinearFilter;windowMap.magFilter=T.LinearFilter;windowMap.needsUpdate=true;windowMap.userData.shared=true;
 return windowMap;
}
let signMap;
export function frontageSignMap(){
 if(signMap)return signMap;
 const width=256,height=64,data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([232,229,216,255],(y*width+x)*4);
 // Preserve the lower legacy shop line exactly. The only kiosk that used the
 // upper row is now owned by its dated annex renderer; the independent phone
 // shop has its own texture. Reuse that vacant row for the north two-line board.
 const line=(text,base,colour,step=12,scaleX=2,scaleY=2)=>{
  const left=Math.floor((width-(text.length*step-scaleX))/2);
  [...text].forEach((letter,i)=>{if(letter===' ')return;const glyph=CIVIC_NOTICE_GLYPHS[letter];if(!glyph)throw Error('Missing frontage sign glyph '+letter);glyph.forEach((row,y)=>[...row].forEach((v,x)=>{if(v!=='1')return;for(let dy=0;dy<scaleY;dy++)for(let dx=0;dx<scaleX;dx++)data.set(colour,((base+(6-y)*scaleY+dy)*width+left+i*step+x*scaleX+dx)*4);}));});
 };
 line('CLOGSAG SUPERMARKET',11,[135,67,58,255]);
 for(let y=32;y<48;y++)for(let x=0;x<width;x++)data.set([161,41,39,255],(y*width+x)*4);
 line('SUPERMARKET',33,[250,248,235,255],18,3,2);
 line('CLOGSAG',49,[28,32,31,255],18,3,2);
 signMap=new T.DataTexture(data,width,height);signMap.name='worldfolk-original-starlets-dated-lettering';signMap.colorSpace=T.SRGBColorSpace;signMap.magFilter=T.LinearFilter;signMap.minFilter=T.LinearFilter;signMap.generateMipmaps=false;signMap.userData.shared=true;signMap.needsUpdate=true;return signMap;
}
function panel(f,k,material,x,y,w,height,out=.04,repeat=1,region){
 const points=[f.at(x-w/2,y-height/2,out),f.at(x+w/2,y-height/2,out),f.at(x+w/2,y+height/2,out),f.at(x-w/2,y+height/2,out)];
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setAttribute('uv',new T.Float32BufferAttribute(region?[region[2],region[1],region[0],region[1],region[0],region[3],region[2],region[3]]:[0,0,repeat,0,repeat,1,0,1],2));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();k.mesh(g,material);
}
export function renderCivicWestOffice(b,rings,k,h,detail='near'){
 if(!b.family.startsWith('starlets-'))return false;
 if(renderValcoSupermarketEntrance(b,rings,k,h))return true;
 const near=detail!=='medium',pale=h.material('#d8d5c7','paint'),blue=h.material('#224884','paint'),black=h.material('#303e40','paint'),grey=h.material('#aaa79b','paint'),cream=h.material('#b7aa94','paint');
 const glazing=h.material('#607074','glass');glazing.map=officeWindowMap();
 // Preserve every Float32 attribute while sharing identical vertices after batching.
 for(const material of[pale,blue,black,grey,cream,glazing])material.userData.civicFrontagePrepared=true;
 const sign=h.material('#ffffff','paint');sign.map=frontageSignMap();sign.userData.civicFrontagePrepared=true;
 const main=b.id===F.sourceId,kiosk=b.family==='starlets-kiosk',shop=b.family==='starlets-low-shop',booth=b.family==='starlets-gatehouse';
 h.plate(rings,kiosk?black:pale,b.wallHeight);
 if(shop)h.roof(b,rings,h.material(b.roofColor,'roof-metal',true),{fascia:false});
 else if(booth){
  const r=rings[0].slice(0,-1),top=r.map((p,i)=>[p[0],b.wallHeight+(i===0||i===3?b.roofRise:0),p[1]]);
  h.surface([[top[0],top[1],top[2]],[top[0],top[2],top[3]]],blue);
  for(let i=0;i<4;i++){const j=(i+1)%4;h.surface([[[r[i][0],b.wallHeight,r[i][1]],top[i],top[j]],[[r[i][0],b.wallHeight,r[i][1]],top[j],[r[j][0],b.wallHeight,r[j][1]]]],pale);}
 }else h.plate(rings,kiosk?black:pale,0,b.wallHeight);
 h.faces(rings,f=>{
  if(main){
   const observed=f.ringIndex===0&&[F.frontEdgeIndex,1].includes(f.faceIndex),rows=F.floorCount;
   for(let row=0;row<rows;row++){
    const y=F.firstWindowCenter+row*F.floorStep;
    panel(f,k,glazing,0,y,Math.max(.3,f.len-.38),observed?F.windowHeight:1.45,.04,Math.max(1,Math.round(f.len/(observed?2.6:5))));
    if(!observed)continue;
    panel(f,k,pale,0,(row+1)*F.floorStep-.14,f.len,.45,.09);
    const bays=Math.max(1,Math.floor(f.len/F.bayWidth));
    for(let i=0;i<=bays;i++)panel(f,k,blue,i*f.len/bays-f.len/2,(row+1)*F.floorStep-.19,.21,.35,.10);
   }
   if(observed)panel(f,k,grey,0,b.wallHeight-.17,f.len,.25,.05);
   return;
  }
  if(kiosk){
   if(f.ringIndex||f.faceIndex!==3)return;
   panel(f,k,cream,0,1.45,f.len-.25,1.85,.05);panel(f,k,black,0,1.45,f.len-.4,1.65,.06);
   for(const u of[-.3,0,.3])panel(f,k,grey,u*f.len,1.45,.035,1.6,.07);
   for(const u of[-.3,0,.3]){panel(f,k,cream,u*f.len,1.25,.49,.88,.075);panel(f,k,black,u*f.len,1.25,.40,.74,.08);}
   if(near)panel(f,k,sign,0,2.48,f.len-.18,.30,.065,1,[0,.5,1,1]);else panel(f,k,grey,0,2.48,f.len-.18,.30,.06);return;
  }
  const front=f.ringIndex===0&&(booth?f.faceIndex===3:f.faceIndex===1);
  if(!front)return;
  const count=booth?1:Math.max(1,Math.floor(f.len/2.4));
  for(let i=0;i<count;i++){const u=(i+.5)*f.len/count-f.len/2,w=Math.min(booth?1.35:1.55,f.len/count-.18);panel(f,k,cream,u,1.48,w+.12,1.65,.055);panel(f,k,glazing,u,1.48,w,1.5,.065);}
  if(shop){panel(f,k,pale,0,b.wallHeight-.35,f.len,.42,.08);if(near&&f.faceIndex===1)panel(f,k,sign,0,b.wallHeight-.35,Math.min(5,f.len-.2),.38,.085,1,[0,0,1,.5]);}
 });
 if(main)for(const unit of F.units){
  if(!near&&!unit.medium)continue;
  const [x,z]=h.local(unit.position),box=k.box(cream,unit.width,unit.height,unit.depth,x,unit.base+unit.height/2,z);box.rotation.y=-Math.atan2(F.axis[1],F.axis[0]);
  if(near){const q=h.local([unit.position[0]+F.normal[0]*(unit.depth/2+.003)/(111320*Math.cos(unit.position[1]*Math.PI/180)),unit.position[1]+F.normal[1]*(unit.depth/2+.003)/111320]);const fan=k.mesh(new T.CircleGeometry(.16,8),grey,q[0],unit.base+unit.height/2,q[1]);fan.rotation.y=Math.atan2(F.normal[0],-F.normal[1]);}
 }
 return true;
}
// August 2024 B/C views show a shallow arch between the selected fence posts.
// Native-frame dimensions remain estimates: see starlets-drain-and-fence-review.json.
// This replaces the former straight top rail inside the SAME closed barrier.
// Four shared vertices per section retain thickness with bounded near/far detail.
function officeFenceArch(A,B,top,rise,segments){
 const dx=B[0]-A[0],dz=B[1]-A[1],length=Math.hypot(dx,dz),nx=-dz/length,nz=dx/length;
 const positions=[],indices=[],uv=[],thickness=.055,depth=.06;
 for(let i=0;i<=segments;i++){
  const u=i/segments,x=A[0]+dx*u,z=A[1]+dz*u,y=top-rise+4*rise*u*(1-u);
  for(const [v,w]of[[-1,-1],[1,-1],[1,1],[-1,1]]){
   positions.push(x+nx*w*depth/2,y+v*thickness/2,z+nz*w*depth/2);uv.push(u,v===1?1:0);
  }
  if(i)for(let j=0;j<4;j++){const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4,c=i*4+(j+1)%4,d=i*4+j;indices.push(a,b,c,a,c,d);}
 }
 indices.push(0,2,1,0,3,2);const e=segments*4;indices.push(e,e+1,e+2,e,e+2,e+3);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
export function decorateCivicWestOffice(site,k,h,detail='near'){
 if(site.zone!==F.zone)return;
 const pale=h.material('#d8d5c7','paint'),blue=h.material('#224884','paint'),metal=h.material('#aaa79b','paint'),near=detail!=='medium',fence=F.fence;
 for(const p of F.panels){
  const A=h.local(p.a),B=h.local(p.b),length=Math.hypot(B[0]-A[0],B[1]-A[1]),yaw=-Math.atan2(B[1]-A[1],B[0]-A[0]);
  const plank=(ma,height,y,depth)=>{const o=k.box(ma,length,height,depth,(A[0]+B[0])/2,y,(A[1]+B[1])/2);o.rotation.y=yaw;};
  plank(pale,fence.plinthHeight,fence.plinthHeight/2,.16);
  k.mesh(officeFenceArch(A,B,fence.height-.1,.28,near?8:4),metal);
  const count=Math.ceil(length/(near?.24:.6)),dx=(B[0]-A[0])/length,dz=(B[1]-A[1])/length;
  for(let i=1;i<count;i++){const u=i/count,x=A[0]+(B[0]-A[0])*u,z=A[1]+(B[1]-A[1])*u;h.surface([[[x-dx*.012,fence.plinthHeight,z-dz*.012],[x+dx*.012,fence.plinthHeight,z+dz*.012],[x+dx*.012,fence.height-.1,z+dz*.012]],[[x-dx*.012,fence.plinthHeight,z-dz*.012],[x+dx*.012,fence.height-.1,z+dz*.012],[x-dx*.012,fence.height-.1,z-dz*.012]]],metal);}
 }
 for(const post of F.posts){const[x,z]=h.local(post.position);const o=k.box(pale,fence.postWidth,fence.postHeight,fence.postWidth,x,fence.postHeight/2,z);o.rotation.y=-Math.atan2(F.axis[1],F.axis[0]);const cap=k.box(blue,fence.postWidth+.04,.09,fence.postWidth+.04,x,fence.postHeight-.045,z);cap.rotation.y=o.rotation.y;}
}
