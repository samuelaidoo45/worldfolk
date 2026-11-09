import {VALCO_ROADSIDE_PAVING} from './valco-roadside-paving-data.js';
import {CIVIC_NOTICE_GLYPHS,renderCivicStreetElements} from './civic-street-elements.js';
import {renderInteriorMinistry} from './civic-interior.js';
import * as T from './three.module.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
import {MALAM_AWUDU_SURFACES} from './malam-awudu-data.js';
import {MALAM_AWUDU_BOUNDARY} from './malam-awudu-boundary-data.js';
import {KINBU_STARLETS} from './kinbu-starlets-data.js';
import {KINBU_NEIGHBOUR} from './kinbu-neighbour-data.js';
import {KINBU_BEND} from './kinbu-bend-data.js';
import {STARLETS_WEST_PASSAGE} from './starlets-west-passage-data.js';
import {STARLETS_JUNCTION} from './starlets-junction-data.js';
import {VALCO_CLOGSAG} from './valco-clogsag-data.js';
import {VALCO_PWD_LINK} from './valco-pwd-link-data.js';
import {VALCO_MAIN_FORECOURT} from './valco-main-forecourt-data.js';
import {CIVIC_ROADSIDE_SURFACES,CIVIC_ROADSIDE_DRAINS,CIVIC_ROADSIDE_TREE,CIVIC_ROADSIDE_TURRET,CIVIC_SOUTH_FRONTAGE,CIVIC_PARKING_SHADES,CIVIC_REAR_TREES,CIVIC_RAISED_WALKS,CIVIC_WEST_COMPOUND,CIVIC_WEST_STREET} from './civic-roadside-data.js';

// Original geometry from the August2024 Starlets road-mouth panoramas.
// Native labels conflict with visible signs; this renderer assigns no tenant.
let screenTexture;
function breezeTexture(){
  if(screenTexture)return screenTexture;
  const data=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const u=x%16,v=y%16,hole=u>3&&u<12&&v>3&&v<12;
    const tone=hole?62+(u>8?12:0):218+((x*13+y*7)%17);
    const i=(y*64+x)*4;data[i]=data[i+1]=data[i+2]=tone;data[i+3]=255;
  }
  screenTexture=new T.DataTexture(data,64,64);screenTexture.name='worldfolk-civic-breeze-screen';
  screenTexture.colorSpace=T.SRGBColorSpace;screenTexture.wrapS=screenTexture.wrapT=T.RepeatWrapping;
  screenTexture.magFilter=T.LinearFilter;screenTexture.minFilter=T.LinearMipmapLinearFilter;
  screenTexture.generateMipmaps=true;screenTexture.userData.shared=true;screenTexture.needsUpdate=true;
  return screenTexture;
}
let louvreTexture;
function windowTexture(){
  if(louvreTexture)return louvreTexture;
  const data=new Uint8Array(64*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const frame=x<3||x>60||y<2||y>61,mullion=x>30&&x<33,louvre=y%16<2;
    const tone=frame||mullion?232:louvre?139:75+Math.round(y/8);
    const i=(y*64+x)*4;data[i]=data[i+1]=data[i+2]=tone;data[i+3]=255;
  }
  louvreTexture=new T.DataTexture(data,64,64);louvreTexture.name='worldfolk-civic-louvre-window';
  louvreTexture.colorSpace=T.SRGBColorSpace;louvreTexture.wrapS=louvreTexture.wrapT=T.RepeatWrapping;
  louvreTexture.magFilter=T.LinearFilter;louvreTexture.minFilter=T.LinearMipmapLinearFilter;
  louvreTexture.generateMipmaps=true;louvreTexture.userData.shared=true;louvreTexture.needsUpdate=true;
  return louvreTexture;
}
export {windowTexture as civicLouvreTexture};
function facadePanel(f,k,ma,x,y,width,height,out=.045,textured=false){
  const points=[f.at(x-width/2,y-height/2,out),f.at(x+width/2,y-height/2,out),f.at(x+width/2,y+height/2,out),f.at(x-width/2,y+height/2,out)];
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
  const U=Array.isArray(textured)?textured[0]:textured?width/.55:1,V=Array.isArray(textured)?textured[1]:textured?height/.55:1;
  geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,U,0,U,V,0,V],2));
  geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();return k.mesh(geometry,ma);
}
function tintMalamMesh(mesh,hex){
  const geometry=mesh.geometry,count=geometry.attributes.position.count;
  const colours=new Float32Array(count*3),rgb=new T.Color(hex);
  for(let i=0;i<count;i++)rgb.toArray(colours,i*3);
  geometry.setAttribute('color',new T.BufferAttribute(colours,3));
}
// The street edge has repeated white-framed windows between red piers.
function renderMalamAwuduMass(b,rings,k,h,detail){
  const paint=h.material('#ffffff','paint'),roof=h.material(b.roofColor,'roof-metal',true);
  paint.vertexColors=true;
  for(const material of [paint,roof])material.userData.civicFrontagePrepared=true;
  tintMalamMesh(h.plate(rings,paint,b.wallHeight),'#d8d2c0');
  h.plate(rings,roof,b.roofRise,b.wallHeight);
  if(b.family==='malam-awudu-court-link')return true;

  const red='#974e43',frame='#e9e5d6',glass='#737f7b',equipment='#b8b6a6';
  h.faces(rings,f=>{
    if(f.ringIndex!==0||![13,16].includes(f.faceIndex))return;
    const panel=(hex,x,y,w,ht,out)=>tintMalamMesh(facadePanel(f,k,paint,x,y,w,ht,out),hex);
    const plinth=.54;
    panel(red,0,plinth/2,f.len,plinth,.028);
    panel(red,0,b.wallHeight-.11,f.len,.22,.035);
    const bays=f.faceIndex===16?Math.max(1,Math.round(f.len/4.25)):1;
    const pitch=f.len/bays;
    for(let j=0;j<=bays;j++)panel(red,Math.min(f.len/2-.12,Math.max(-f.len/2+.12,j*pitch-f.len/2)),b.wallHeight/2,.24,b.wallHeight,.045);
    if(f.faceIndex!==16)return;
    for(let j=0;j<bays;j++){
      const u=(j+.5)*pitch-f.len/2,w=pitch*.78;
      for(const y of [1.32,4.23,7.04]){
        panel(frame,u,y,w,1.16,.05);
        const pane=(w-.20)/4;
        for(let i=0;i<4;i++)panel(glass,u+(i-1.5)*pane,y,pane-.045,.99,.065);
      }
      if(detail!=='medium')for(const x of [-.31,.31]){
        tintMalamMesh(f.part(paint,.58,.40,.27,u+x*w,3.19,.145),equipment);
        panel(glass,u+x*w,3.19,.32,.25,.287);
      }
    }
  });
  return true;
}
let kinbuLouvreMap;
function kinbuLouvreTexture(){
  if(kinbuLouvreMap)return kinbuLouvreMap;
  const width=32,height=128,pixels=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const bar=x<2||x>29||y<2||y>125;
    const tone=bar?208:y%6<2?75:y%6<4?201:157;
    const i=(y*width+x)*4;
    pixels.set([tone,tone,tone,255],i);
  }
  kinbuLouvreMap=new T.DataTexture(pixels,width,height);
  kinbuLouvreMap.name='worldfolk-kinbu-louvre';
  kinbuLouvreMap.colorSpace=T.SRGBColorSpace;
  kinbuLouvreMap.magFilter=T.LinearFilter;
  kinbuLouvreMap.minFilter=T.LinearMipmapLinearFilter;
  kinbuLouvreMap.generateMipmaps=true;
  kinbuLouvreMap.userData.shared=true;
  kinbuLouvreMap.needsUpdate=true;
  return kinbuLouvreMap;
}
function renderKinbuStarlets(b,rings,k,h,detail){
  const {frontFace,returnFace,roofTriangles,roofBar,roofReturns,capHeight,streetBays,shortReturnBays}=KINBU_STARLETS;
  const pale=h.material('#d8ceb7','paint'),eave=h.material('#54584c','paint');
  const roof=h.material(b.roofColor,'roof-metal',true),rear=h.material('#979588','roof-metal',true);
  const louvres=h.material('#354146','paint');
  if(detail!=='medium')louvres.map=kinbuLouvreTexture();
  for(const material of [pale,eave,roof,rear,louvres])material.userData.civicFrontagePrepared=true;
  h.plate(rings,pale,b.wallHeight);
  h.plate([roofBar.map(h.local)],eave,capHeight,b.wallHeight);
  for(const ring of roofReturns)h.plate([ring.map(h.local)],rear,capHeight,b.wallHeight);
  h.surface(roofTriangles.map(tri=>tri.map(([lng,y,lat])=>{
    const [x,z]=h.local([lng,lat]);
    return [x,y,z];
  })),roof);
  h.faces(rings,f=>{
    if(f.ringIndex!==0)return;
    const bays=f.faceIndex===frontFace?streetBays:f.faceIndex===returnFace?shortReturnBays:null;
    if(!bays)return;
    for(const [start,end] of bays){
      const blades=end-start>2.65?3:end-start>1.42?2:1;
      const pitch=(end-start)/blades;
      for(let i=0;i<blades;i++){
        const centre=start+(i+.5)*pitch-f.len/2;
        facadePanel(f,k,louvres,centre,1.3,pitch-.018,2.28,.031);
      }
    }
  });
  return true;
}
function kinbuNeighbourPaint(h){
  const paint=h.material('#ffffff','paint');
  paint.vertexColors=true;
  paint.userData.civicFrontagePrepared=true;
  return paint;
}
function kinbuRoof(h,triangles,colour){
  const material=h.material('#ffffff','roof-metal',true);
  material.vertexColors=true;
  material.userData.civicFrontagePrepared=true;
  const surface=h.surface(triangles.map(triangle=>triangle.map(([lng,y,lat])=>{
    const [x,z]=h.local([lng,lat]);return [x,y,z];
  })),material);
  tintMalamMesh(surface,colour);
}
function renderKinbuNeighbour(b,rings,k,h){
  const front=b.id===KINBU_NEIGHBOUR.frontId;
  const paint=kinbuNeighbourPaint(h),wall=front?'#cec19e':'#bdb399';
  tintMalamMesh(h.plate(rings,paint,b.wallHeight),wall);
  kinbuRoof(h,front?KINBU_NEIGHBOUR.frontRoof:KINBU_NEIGHBOUR.rearRoof,b.roofColor);
  if(!front)return true;

  h.faces(rings,f=>{
    if(f.ringIndex!==0||f.faceIndex!==KINBU_NEIGHBOUR.streetFace)return;
    const bays=KINBU_NEIGHBOUR.streetBays;
    const first=bays[0][0],last=bays.at(-1)[1];
    const panel=(colour,u,y,w,height,out)=>tintMalamMesh(facadePanel(f,k,paint,u,y,w,height,out),colour);
    panel('#503d36',(first+last-f.len)/2,.25,last-first,.50,.023);
    for(const [start,end] of bays){
      const u=(start+end-f.len)/2,w=end-start;
      panel('#312d24',u,2.19,w,.95,.029);
      for(const y of [1.81,2.00,2.19,2.38,2.57])panel(wall,u,y,w,.045,.039);
      for(const dx of [-w/4,0,w/4])panel(wall,u+dx,2.19,.032,.95,.041);
    }
  });
  return true;
}
function renderKinbuGrate(grate,h,paint){
  const overlay=(rings,colour,y)=>{
    const mesh=h.plate(rings.map(ring=>ring.map(h.local)),paint||h.material(colour,'paint'),0,y);
    if(paint)tintMalamMesh(mesh,colour);
  };
  overlay(grate.rings,'#3c3c37',.052);
  for(const ring of grate.bars)overlay([ring],'#72716a',.053);
}
function renderKinbuTrees(k,h,paint,trees,base,detail,tint=tintMalamMesh){
  const shaft=(a,b,r)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b),delta=end.clone().sub(start),length=delta.length();
    const mesh=k.mesh(new T.CylinderGeometry(r*.66,r,length,7),paint,...start.lerp(end,.5).toArray());
    tint(mesh,'#615547');
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.divideScalar(length));
  };
  for(const {position,radius,height,crownRadius} of trees){
    const [x,z]=h.local(position),fork=[x,height*.40,z],spread=crownRadius*.48;
    shaft([x,base,z],fork,radius*.77);
    for(const [dx,dz,y] of [[-spread,-.32,.71],[spread,.22,.77]]){
      const top=[x+dx,height*y,z+dz];
      shaft(fork,top,radius*.53);
      const crown=k.mesh(new T.IcosahedronGeometry(1,detail==='medium'?0:1),paint,...top);
      tint(crown,dx<0?'#56653e':'#657548');
      crown.scale.set(crownRadius*.72,height*.20,crownRadius*.66);
    }
  }
}
function decorateKinbuNeighbour(k,h,detail){
  const {walk,trees,grate}=KINBU_NEIGHBOUR,paint=kinbuNeighbourPaint(h);
  h.plate(walk.rings.map(r=>r.map(h.local)),h.material('#aaa79b','paving'),walk.elevation);
  renderKinbuTrees(k,h,paint,trees,walk.elevation,detail);
  if(detail!=='medium')renderKinbuGrate(grate,h,paint);
}
const kinbuBendMasses=new Map([KINBU_BEND.main,KINBU_BEND.wing,KINBU_BEND.rear].map(b=>[b.id,b]));
function renderKinbuBendMass(b,rings,k,h,spec,detail){
  const main=b.id===KINBU_BEND.main.id,paint=kinbuNeighbourPaint(h);
  const wall=main?'#d2c29f':b.id===KINBU_BEND.wing.id?'#c8b896':'#baa98c';
  tintMalamMesh(h.plate(rings,paint,b.wallHeight),wall);
  kinbuRoof(h,spec.triangles,b.roofColor);
  if(spec.caps.length)tintMalamMesh(h.surface(spec.caps.map(triangle=>triangle.map(([lng,y,lat])=>{
    const [x,z]=h.local([lng,lat]);return [x,y,z];
  })),paint),wall);
  if(spec.face===null)return true;
  h.faces(rings,f=>{
    if(f.ringIndex!==0)return;
    const panel=(colour,u,y,w,height,out=.04)=>tintMalamMesh(facadePanel(f,k,paint,u,y,w,height,out),colour);
    if(main){
      if(f.faceIndex===2){
        panel('#b6a78d',-f.len/2+1.56,.97,3,1.73);
        if(detail!=='medium')for(let y=.3;y<1.72;y+=.22)for(let dx=0;dx<9;dx++)panel('#736452',-f.len/2+.23+dx*.33,y,.14,.062,.053);
      }
      if(f.faceIndex!==spec.face)return;
      panel('#665446',0,.24,f.len,.48);
      panel('#42577b',.9,2.94,Math.min(f.len*.48,4.8),.47,.055);
      for(const u of [-1.52,1.52]){
        panel('#403c32',u,3.93,1.19,.72);
        if(detail!=='medium')for(const x of [-.4,-.2,0,.2,.4])panel('#726e5b',u+x,3.93,.038,.71,.056);
      }
      return;
    }
    if(f.faceIndex!==spec.face)return;
    tintMalamMesh(f.part(paint,f.len,.12,.52,0,2.61,.19),'#70624d');
    const bays=7,pitch=f.len/bays;
    for(let i=0;i<bays;i++){
      const u=(i+.5)*pitch-f.len/2;
      panel(i%3===1?'#50463a':'#35494a',u,1.42,pitch*.61,i%3===1?2.05:1.16);
      panel('#c2b390',u,1.21,pitch*.69,.055,.055);
      panel('#665344',u-pitch/2+.08,1.29,.12,2.57,.057);
    }
  });
  return true;
}
function decorateKinbuBend(k,h,detail){
  const {walks,tree,fixtures,grate}=KINBU_BEND,paint=kinbuNeighbourPaint(h),base=walks[0].elevation;
  const paving=h.material('#aaa79b','paving');
  for(const walk of walks)h.plate(walk.rings.map(r=>r.map(h.local)),paving,base);
  renderKinbuTrees(k,h,paint,[tree],base,detail);
  for(const {type,a,b,rings,width,height} of fixtures){
    const localRings=rings.map(r=>r.map(h.local));
    if(type==='post'){
      tintMalamMesh(h.plate(localRings,paint,height),'#cbb78f');
      continue;
    }
    const fence=type==='fence',low=fence?.72:.14;
    if(fence)tintMalamMesh(h.plate(localRings,paint,low),'#c1aa83');
    const A=h.local(a),B=h.local(b),length=Math.hypot(B[0]-A[0],B[1]-A[1]);
    const yaw=-Math.atan2(B[1]-A[1],B[0]-A[0]);
    const bar=(t,y,w,ht)=>{
      const mesh=k.box(paint,w,ht,width*.60,A[0]+(B[0]-A[0])*t,y,A[1]+(B[1]-A[1])*t);
      mesh.rotation.y=yaw;tintMalamMesh(mesh,'#36342e');
    };
    for(const y of [low,height-.04])bar(.5,y,length,.08);
    const count=Math.ceil(length/(fence?.47:.24));
    for(let i=0;i<=count;i++)bar(i/count,(height+low)/2,.052,height-low);
  }
  if(detail!=='medium')renderKinbuGrate(grate,h,paint);
}
function decorateStarletsWestPassage(k,h,detail){
  const {walk,fixtures,tree,grate}=STARLETS_WEST_PASSAGE,paint=kinbuNeighbourPaint(h);
  h.plate(walk.rings.map(r=>r.map(h.local)),h.material('#aaa79b','paving'),walk.elevation);
  renderKinbuTrees(k,h,paint,[tree],0,detail);
  for(const {kind,rings,a,b,height} of fixtures){
    const pickets=kind==='pickets',plinth=pickets?.77:height;
    tintMalamMesh(h.plate(rings.map(r=>r.map(h.local)),paint,plinth),kind==='pier'?'#d5ccb5':'#c7bda4');
    if(!pickets)continue;
    const A=h.local(a),B=h.local(b),length=Math.hypot(B[0]-A[0],B[1]-A[1]);
    const yaw=-Math.atan2(B[1]-A[1],B[0]-A[0]);
    const top=k.box(paint,length,.06,.062,(A[0]+B[0])/2,height-.045,(A[1]+B[1])/2);
    top.rotation.y=yaw;tintMalamMesh(top,'#55433a');
    const count=Math.ceil(length/(detail==='medium'?1.18:.33)),triangles=[];
    for(let i=1;i<count;i++){
      const t=i/count,x=A[0]+(B[0]-A[0])*t,z=A[1]+(B[1]-A[1])*t;
      if(detail==='medium'){
        // Sparse bars survive the packed model's thin-component filter.
        const bar=k.box(paint,.145,height-plinth,.145,x,(plinth+height)/2,z);
        bar.rotation.y=yaw;tintMalamMesh(bar,'#55433a');
        continue;
      }
      const dx=(B[0]-A[0])*.025/length,dz=(B[1]-A[1])*.025/length;
      const lowerLeft=[x-dx,plinth,z-dz],lowerRight=[x+dx,plinth,z+dz];
      const upperLeft=[x-dx,height,z-dz],upperRight=[x+dx,height,z+dz];
      triangles.push([lowerLeft,lowerRight,upperLeft],[lowerRight,upperRight,upperLeft],
        [lowerRight,lowerLeft,upperLeft],[upperRight,lowerRight,upperLeft]);
    }
    if(triangles.length)tintMalamMesh(h.surface(triangles,paint),'#55433a');
  }
  if(detail!=='medium')renderKinbuGrate(grate,h,paint);
}
function decorateStarletsJunction(h,pale,detail){
  const {walks,crossArms,plants}=STARLETS_JUNCTION;
  const paving=h.material('#aaa79b','paving'),soil=h.material('#9d937c','soil');
  for(const walk of walks){
    const rings=walk.rings.map(r=>r.map(h.local)),bed=walk.material==='soil';
    h.plate(rings,bed?soil:paving,walk.elevation);
  }
  for(const arm of crossArms)for(const stripe of arm.rings){
    h.plate(stripe.map(r=>r.map(h.local)),pale,0,.046);
  }
  if(detail==='medium')return;
  const leaves=[];
  for(const {position,height,radius,elevation} of plants){
    const [x,z]=h.local(position);
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3,dx=Math.cos(angle),dz=Math.sin(angle);
      const left=[x-dz*.035,elevation,z+dx*.035],right=[x+dz*.035,elevation,z-dx*.035];
      const tip=[x+dx*radius,elevation+height*(i%2?.68:1),z+dz*radius];
      leaves.push([left,right,tip],[right,left,tip]);
    }
  }
  h.surface(leaves,h.material('#5c6d48','foliage'));
}
const clogsagMasses=new Map([VALCO_CLOGSAG.head,VALCO_CLOGSAG.wing,VALCO_CLOGSAG.rear].map(s=>[s.id,s]));
// Original lettering in the same pale-material draw as the office structure.
function addClogsagLettering(h,face,material,line,centre,y,cell,colour){
  const triangles=[],left=centre+line.length*cell*3;
  const at=(x,z)=>face.at(x,z,.116);
  for(const [i,char] of [...line].entries()){
    if(char===' ')continue;
    const glyph=char==='Q'?['01110','10001','10001','10001','10101','10010','01101']:CIVIC_NOTICE_GLYPHS[char];
    for(const [j,row] of glyph.entries())for(const match of row.matchAll(/1+/g)){
      const right=left-(i*6+match.index)*cell,bottom=y+(2.5-j)*cell;
      const a=at(right,bottom),b=at(right-match[0].length*cell,bottom);
      const c=at(right-match[0].length*cell,bottom+cell),d=at(right,bottom+cell);
      triangles.push([b,a,c],[a,d,c]);
    }
  }
  h.surface(triangles,material).userData.civicPaintColour=colour;
}
function renderClogsagMass(b,rings,k,h,spec,detail){
  const pale=h.material('#d8d5c7','paint'),window=h.glass;
  const near=detail!=='medium',head=b.id===VALCO_CLOGSAG.head.id;
  pale.userData.civicFrontagePrepared=true;
  h.plate(rings,pale,b.wallHeight);
  if(head){
    for(const band of spec.roof){
      const mesh=h.plate(band.rings.map(r=>r.map(h.local)),pale,b.roofRise,b.wallHeight);
      mesh.userData.civicPaintColour=band.colour;
    }
    const cover=spec.cover,outline=cover.rings[0].slice(0,4).map(h.local);
    const canopy=h.plate([cover.rings[0].map(h.local)],pale,cover.height,cover.base);
    canopy.userData.civicPaintColour='#776f5d';
    const gap=cover.base-b.wallHeight-b.roofRise;
    for(const [x,z] of outline){
      const upright=k.box(pale,near?.15:.24,gap,near?.15:.24,x,cover.base-gap/2,z);
      upright.userData.civicPaintColour='#7a7368';
    }
    if(near){
      const [a,c,d,e]=outline;
      for(const t of [.2,.4,.6,.8]){
        const point=(u,v)=>[u[0]+(v[0]-u[0])*t,cover.base-.08,u[1]+(v[1]-u[1])*t];
        const rail=k.beam(pale,point(a,c),point(e,d),.11);
        if(rail)rail.userData.civicPaintColour='#807664';
      }
    }
  }else{
    const local=([lng,y,lat])=>{const [x,z]=h.local([lng,lat]);return [x,y,z];};
    h.surface(spec.triangles.map(t=>t.map(local)),pale).userData.civicPaintColour=b.roofColor;
    if(spec.caps.length)h.surface(spec.caps.map(t=>t.map(local)),pale);
  }
  if(spec.face===null)return true;
  h.faces(rings,f=>{
    if(f.ringIndex!==0)return;
    const front=f.faceIndex===spec.face,side=head&&f.faceIndex===spec.side;
    if(!front&&!side)return;
    const panel=(ma,u,y,w,ht,out=.045)=>facadePanel(f,k,ma,u,y,w,ht,out);
    if(!head){
      for(const offset of [-.27,.18])panel(window,offset*f.len,1.44,f.len*.28,1.02);
      panel(pale,0,2.48,f.len,.19,.065);
      return;
    }
    const tiers=[1.8,4.78,7.84,10.92];
    if(near){
      const bays=front?7:3,pitch=f.len/bays;
      for(let i=0;i<bays;i++){
        const u=(i+.5)*pitch-f.len/2;
        for(const y of tiers)for(const s of front?[-1,1]:[0])
          panel(window,u+s*pitch*.26,y,Math.min(front?.98:1.28,pitch*.32),y<2?1.72:1.48);
        if(front)panel(pale,u+pitch*.49,6.68,.22,12.2,.075);
      }
    }else{
      for(const y of tiers)panel(window,0,y,f.len-.72,.9);
    }
    if(front){
      const signAt=-f.len*.245,signY=b.wallHeight-.58;
      panel(pale,signAt,signY,12.8,1.05,.10);
      if(near){
        const [name,subtitle]=spec.sign.split(' NATIONAL ');
        addClogsagLettering(h,f,pale,name,signAt,signY+.17,.079,'#344143');
        addClogsagLettering(h,f,pale,'NATIONAL '+subtitle,signAt,signY-.29,.042,'#854d44');
      }
    }
  });
  return true;
}
export function renderCivicRoadsideMass(b,rings,k,h,detail='near'){
  const clogsag=clogsagMasses.get(b.id);
  if(clogsag)return renderClogsagMass(b,rings,k,h,clogsag,detail);
  if(b.id===KINBU_STARLETS.sourceId)return renderKinbuStarlets(b,rings,k,h,detail);
  if(b.id===KINBU_NEIGHBOUR.frontId||b.id===KINBU_NEIGHBOUR.rearId)return renderKinbuNeighbour(b,rings,k,h);
  const bend=kinbuBendMasses.get(b.id);
  if(bend)return renderKinbuBendMass(b,rings,k,h,bend,detail);
  if(b.family==='malam-awudu-street-wing'||b.family==='malam-awudu-court-link')return renderMalamAwuduMass(b,rings,k,h,detail);
  if(!b.family.startsWith('civic-'))return false;
  if(b.family==='civic-interior-ministry')return renderInteriorMinistry(b,rings,k,h,detail);
  const medium=detail==='medium',south=b.family==='civic-south-office',annex=b.family==='civic-screen-annex',employment=b.family==='civic-employment-wing';
  const pale=h.material('#d8d5c7','paint'),dark=h.material('#a9b1ac','glass'),blue=h.material('#66878f','paint');
  blue.userData.civicFrontagePrepared=true;
  dark.userData.civicFrontagePrepared=true;
  const screen=h.material('#ded9c7','paint');screen.userData.civicFrontagePrepared=true;screen.map=breezeTexture();dark.map=windowTexture();
  if(b.family==='civic-parking-shade'){
    const shade=CIVIC_PARKING_SHADES.find(s=>s.sourceId===b.id),metal=h.material('#797b72','roof-metal');
    h.plate(rings,metal,b.roofRise,b.wallHeight);
    for(const p of shade.posts){const[x,z]=h.local(p);k.box(h.material('#424d4b','metal'),shade.postWidth,b.wallHeight,shade.postWidth,x,b.wallHeight/2,z);}
    return true;
  }
  const roofMaterial=h.material(south?'#985d54':annex?'#665e50':'#86877b','roof-metal');roofMaterial.userData.civicFrontagePrepared=true;
  h.plate(rings,pale,b.wallHeight);h.roof(b,rings,roofMaterial,{fascia:false});
  const turret=b.id===CIVIC_ROADSIDE_TURRET.sourceId?CIVIC_ROADSIDE_TURRET:null;
  const turretLocal=turret?h.local(turret.position):null;
  if(turret){
    k.mesh(new T.CylinderGeometry(turret.radius,turret.radius,turret.height,12),pale,turretLocal[0],turret.height/2,turretLocal[1]);
    for(const band of turret.screenBands){
      const geometry=new T.CylinderGeometry(turret.radius+.015,turret.radius+.015,band.height,12,1,true);
      const uv=geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*Math.PI*2*turret.radius/.55,uv.getY(i)*band.height/.55);
      k.mesh(geometry,screen,turretLocal[0],band.base+band.height/2,turretLocal[1]);
    }
  }
  h.faces(rings,f=>{
    const panel=(ma,x,y,w,ht,out=.045,pattern=false)=>facadePanel(f,k,ma,x,y,w,ht,out,pattern);
    if(annex){
      const a=CIVIC_WEST_COMPOUND.annex;
      if(f.ringIndex===0&&f.faceIndex===a.roadFaceIndex){panel(screen,0,1.65,Math.max(.3,f.len-.35),2.15,.05,true);panel(pale,0,.25,f.len,.3,.07);}
      if(f.ringIndex===0&&f.faceIndex===a.endFaceIndex)panel(h.material('#424d4b','metal'),(a.endDoorFraction-.5)*f.len,a.endDoorHeight/2+.08,a.endDoorWidth,a.endDoorHeight,.06);
      return;
    }
    const faceMid=f.at(0,0,0);if(turretLocal&&Math.hypot(faceMid[0]-turretLocal[0],faceMid[2]-turretLocal[1])<5&&f.len<12)return;
    const floors=south||b.family==='civic-service-east'?2:3,step=b.wallHeight/floors,bays=Math.max(1,Math.floor(f.len/(medium?9:4.6)));
    for(let floor=0;floor<floors;floor++){
      const y=.8+floor*step,windowHeight=floor===0?1.3:1.65;
      // One original louvred window strip per tier retains the photographed
      // opening rhythm; hidden individual room divisions are not asserted.
      panel(dark,0,y+windowHeight/2,Math.max(.35,f.len-.6),windowHeight,.045,[bays,1]);
      panel(pale,0,(floor+1)*step-.2,f.len,.25,.075);
    }
    if(south){
      const a=f.at(0,0,0),n=f.at(0,0,1);if(n[2]-a[2]<-.7&&f.len>20){
        const red=h.material('#aa6553','paint');
        for(let j=0;j<=bays;j++)f.part(red,.23,b.wallHeight,.17,j*f.len/bays-f.len/2,b.wallHeight/2,.09);
        if(!medium)for(let j=0;j<Math.min(6,bays);j++){const u=(j+.5)*f.len/Math.min(6,bays)-f.len/2;f.part(pale,.62,.45,.32,u,3.15,.23);}
        if(!medium&&typeof document!=='undefined'){
          const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=96;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,1024,96);ctx.fillStyle='#a65543';ctx.font='600 68px sans-serif';ctx.textAlign='center';ctx.fillText(CIVIC_SOUTH_FRONTAGE.signText,512,72,1000);
          const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
          const sign=k.mesh(new T.PlaneGeometry(17,.72),new T.MeshStandardMaterial({map,transparent:true,roughness:.85,side:T.DoubleSide}),...f.at(0,b.wallHeight-.3,.14));sign.rotation.y=Math.atan2(n[0]-a[0],n[2]-a[2]);
        }
      }
    }
    if(b.family==='civic-service-east'){
      const a=f.at(0,0,0),n=f.at(0,0,1);
      if(f.len<13&&n[2]>a[2]){const grey=h.material('#424d4b','metal');panel(grey,-f.len*.1,b.wallHeight/2,f.len*.27,b.wallHeight+.2,.13);}
      panel(pale,0,b.wallHeight-.15,f.len,.22,.12);
    }
    if(employment){
      panel(blue,0,b.wallHeight-.5,f.len,.5,.07);
      // The road-facing narrow end has a screen, not an invented entrance room.
      const a=f.at(0,0,0),out=f.at(0,0,1);
      if(f.len<14&&out[2]>a[2])panel(screen,0,b.wallHeight*.55,f.len*.32,b.wallHeight*.7,.09,true);
    }
  });
  return true;
}
function decorateMalamAwuduBoundary(k,h,detail){
  const paint=h.material('#ffffff','paint'),pale='#dfdbcb',blue='#304966';
  paint.vertexColors=true;
  paint.userData.civicFrontagePrepared=true;
  const plate=(rings,material,height)=>h.plate(rings.map(ring=>ring.map(h.local)),material,height);
  const {segments,foot}=MALAM_AWUDU_BOUNDARY;
  plate(foot.rings,h.material('#aaa79b','paving'),foot.elevation);
  for(const segment of segments){
    const {kind,rings,a,b,height,thickness}=segment;
    if(kind==='post'){tintMalamMesh(plate(rings,paint,height),pale);continue;}
    const [ax,az]=h.local(a),[bx,bz]=h.local(b),length=Math.hypot(bx-ax,bz-az);
    const at=(u,y)=>new T.Vector3(ax+(bx-ax)*u/length,y,az+(bz-az)*u/length);
    const rod=(u,y,v,Y,size)=>{
      const p=at(u,y),q=at(v,Y),direction=q.clone().sub(p);
      const o=k.box(paint,direction.length(),size,Math.min(size,thickness),...p.add(q).multiplyScalar(.5).toArray());
      o.quaternion.setFromUnitVectors(new T.Vector3(1,0,0),direction.normalize());
      tintMalamMesh(o,blue);
    };
    const rail=kind==='rail',bottom=rail?.57:.075,top=height-.038;
    if(rail)tintMalamMesh(plate(rings,paint,bottom),pale);
    const leaves=kind==='double'?2:1;
    for(let leaf=0;leaf<leaves;leaf++){
      const lo=length*leaf/leaves+.027,hi=length*(leaf+1)/leaves-.027;
      rod(lo,bottom+.025,hi,bottom+.025,.055);
      rod(lo,top,hi,top,.067);
      const bars=Math.max(1,Math.round((hi-lo)/(detail==='medium'?.53:.31)));
      for(let i=0;i<=bars;i++){
        const u=lo+(hi-lo)*i/bars;
        rod(u,bottom,u,top,i===0||i===bars?.057:.029);
      }
      if(rail)rod(lo,(top+bottom)/2,hi,(top+bottom)/2,.035);
      else{
        rod(lo,bottom+.06,hi,top-.05,.044);
        rod(lo,top-.05,hi,bottom+.06,.044);
      }
    }
  }
}
function decorateMainShopForecourt(h,paint){
  for(const f of [VALCO_MAIN_FORECOURT,...VALCO_ROADSIDE_PAVING.surfaces]){
  const mesh=h.plate(f.rings.map(r=>r.map(h.local)),paint,0,f.visualOffsetMetres);
  mesh.userData.civicPaintColour=f.colour;
  // Original texture spans this selected inner scope. Its far edge is not a kerb.
  const [A,B,,D]=(f.uvFrame||f.rings[0]).map(h.local),u=[B[0]-A[0],B[1]-A[1]],v=[D[0]-A[0],D[1]-A[1]],det=u[0]*v[1]-u[1]*v[0],p=mesh.geometry.attributes.position,uv=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i)-A[0],z=p.getZ(i)-A[1];uv.push((x*v[1]-z*v[0])/det*(f.textureScale?.[0]??1),(u[0]*z-u[1]*x)/det*(f.textureScale?.[1]??1));}
  mesh.userData.civicForecourtUV=uv;
  }
}
function decorateValcoPwdLink(k,h,paint,detail){
  const {surfaces,bed,covers,boundary,trees}=VALCO_PWD_LINK;
  const tint=(mesh,colour)=>{mesh.userData.civicPaintColour=colour;};
  const ground=(rings,colour,y)=>tint(h.plate(rings.map(r=>r.map(h.local)),paint,0,y),colour);
  for(const s of surfaces)ground(s.rings,s.colour,.016);
  ground(bed,'#58534a',.024);
  for(const rings of covers)ground(rings,'#a9a69b',.030);

  const [ax,az]=h.local(boundary.a),[bx,bz]=h.local(boundary.b);
  const length=Math.hypot(bx-ax,bz-az),yaw=-Math.atan2(bz-az,bx-ax);
  const wallBox=(start,end,base,height,depth,colour)=>{
    const t=(start+end)/(2*length);
    const block=k.box(paint,end-start,height,depth,ax+(bx-ax)*t,base+height/2,az+(bz-az)*t);
    block.rotation.y=yaw;
    tint(block,colour);
  };
  const {height}=boundary;
  if(detail==='medium')wallBox(0,length,0,height,.23,'#c3b9a2');
  else{
    // The slots are smaller than a player. The shared wall envelope stays solid.
    const rowHeight=height/4;
    for(let row=0;row<4;row++){
      const base=row*rowHeight;
      wallBox(0,length,base,.10,.23,'#b9af97');
      let start=0;
      for(let at=.58+(row%2)*.32;at<length-.25;at+=.64){
        wallBox(start,at,base+.10,rowHeight-.10,.23,'#b9af97');
        start=at+.12;
      }
      wallBox(start,length,base+.10,rowHeight-.10,.23,'#b9af97');
    }
  }
  wallBox(0,length,height,.045,.28,'#c9c1ad');
  renderKinbuTrees(k,h,paint,trees,0,detail,tint);
}
function decorateValcoForecourt(k,h,paint,detail){
  const {surfaces,kiosk,wall,shrub}=VALCO_CLOGSAG.forecourt;
  const plate=(rings,colour,height,y=0)=>{
    h.plate(rings.map(ring=>ring.map(h.local)),paint,height,y).userData.civicPaintColour=colour;
  };
  for(const surface of surfaces)plate(surface.rings,surface.colour,0,.017);
  plate(wall.rings,'#b2a788',wall.height-.05);
  plate(wall.rings,'#c1b69c',.05,wall.height-.05);
  const [x,z]=h.local(kiosk.position),angle=kiosk.yaw,cos=Math.cos(angle),sin=Math.sin(angle);
  const box=(colour,width,height,depth,u,y,v)=>{
    const mesh=k.box(paint,width,height,depth,x+u*cos-v*sin,y,z-u*sin-v*cos);
    mesh.rotation.y=angle;
    mesh.userData.civicPaintColour=colour;
  };
  // The pale shell and blue fascia are visible from both Starlets cameras.
  // The narrow dark recess depicts the kiosk face while its collider stays closed.
  const {width,depth,height}=kiosk;
  plate(kiosk.rings,'#b8b59c',.11);
  box('#ccc9a5',width,2.26,depth-.25,0,1.23,-.125);
  box('#4e5652',1.31,1.86,.018,-.35,1.17,depth/2-.232);
  box('#d9d2ac',.15,2.18,.20,-1.14,1.22,depth/2-.02);
  box('#d9d2ac',.30,2.18,.20,.69,1.22,depth/2-.02);
  box('#dfd9b7',width+.26,.19,depth+.39,0,height-.095,.06);
  box('#4d6d91',width+.12,.28,.06,0,height-.31,depth/2+.245);
  if(detail!=='medium'){
    box('#8b8b77',.60,.67,.12,-.35,1.35,depth/2-.15);
    box('#303935',.44,.24,.015,-.35,1.47,depth/2-.08);
  }
  const [sx,sz]=h.local(shrub.position);
  for(const [dx,dz,s] of [[0,0,1],[-.31,.19,.73],[.31,-.10,.68]]){
    const crown=k.mesh(new T.IcosahedronGeometry(1,0),paint,sx+dx,shrub.height*.53,sz+dz);
    crown.scale.set(shrub.radius*s,shrub.height*.52*s,shrub.radius*.83*s);
    crown.userData.civicPaintColour=s===1?'#526145':'#637050';
  }
}
export function decorateCivicRoadside(site,k,h,detail='near'){
  if(site.zone==='east-south'){
    const {walk,grate}=KINBU_STARLETS;
    h.plate(walk.rings.map(ring=>ring.map(h.local)),h.material('#aaa79b','paving'),walk.elevation);
    // A surface marking over the road mesh. The grate neither raises the road nor blocks traffic.
    if(detail!=='medium')renderKinbuGrate(grate,h);
  }
  if(!['west-north','east-north','west-south','finance'].includes(site.zone))return;
  const local=p=>areaLocal(site,p),pale=h.material('#d8d5c7','paint');
  if(site.zone==='east-north'){
    decorateMalamAwuduBoundary(k,h,detail);
    decorateKinbuNeighbour(k,h,detail);
    decorateKinbuBend(k,h,detail);
    decorateStarletsWestPassage(k,h,detail);
  }
  if(site.zone==='east-north')for(const s of MALAM_AWUDU_SURFACES){
    const colors={grass:'#7e865e',paving:'#aaa79b',soil:'#9d937c'};
    const paved=s.kind==='paving';
    h.plate(s.rings.map(r=>r.map(local)),h.material(colors[s.kind],s.kind),paved?s.elevation:0,paved?0:s.elevation);
  }
  const raisedIds=new Set(CIVIC_RAISED_WALKS.filter(w=>!w.renderAsphalt&&!w.renderGroundMaterial).map(w=>w.id));
  for(const s of CIVIC_ROADSIDE_SURFACES.filter(s=>s.zone===site.zone&&!raisedIds.has(s.id))){
    const kind=s.materialKind||(s.kind==='paving'?'paving':s.kind==='grass'?'grass':'soil');
    const color=s.color||(s.kind==='paving'?'#aaa79b':s.kind==='grass'?'#7e865e':'#9d937c');
    const material=h.material(color,kind);if(s.materialKind==='asphalt'||s.materialKind==='soil')material.userData.civicFrontagePrepared=true;
    if(s.materialKind==='soil'&&s.floorHeight!==undefined)material.userData.civicStreetExactTopology=true;
    h.plate(s.rings.map(r=>r.map(local)),material,0,s.floorHeight??.035);
  }
  for(const tree of CIVIC_REAR_TREES.filter(t=>t.zone===site.zone)){
    const[x,z]=local(tree.position),trunkHeight=tree.height*.75;
    k.mesh(new T.CylinderGeometry(tree.trunkRadius*.55,tree.trunkRadius,trunkHeight,6),h.material('#71604d','wood'),x,trunkHeight/2,z);
    const crown=k.mesh(new T.IcosahedronGeometry(1,detail==='medium'?0:1),h.material('#5c6d48','foliage'),x,tree.height*.73,z);
    crown.scale.set(tree.radius,tree.height*.27,tree.radius*.85);
  }
  if(site.zone==='west-north')decorateStarletsJunction(h,pale,detail);
  if(site.zone==='west-south'){
    for(const walk of VALCO_CLOGSAG.walks){
      h.plate(walk.rings.map(r=>r.map(h.local)),pale,walk.elevation).userData.civicPaintColour='#aaa79b';
    }
    decorateValcoForecourt(k,h,pale,detail);
    decorateMainShopForecourt(h,pale);
    decorateValcoPwdLink(k,h,pale,detail);
  }
  if(site.zone!=='west-north'){if(site.zone==='west-south'||site.zone==='finance')renderCivicStreetElements(k,h,detail,site.zone);return;}
  const medium=detail==='medium';
  const dark=h.material('#424d4b','metal');
  dark.userData.civicFrontagePrepared=true;
  for(const drain of medium?[]:CIVIC_ROADSIDE_DRAINS){
    const [x,z]=local(drain.position),yaw=drain.heading*Math.PI/180;
    const at=(dx,dz)=>[x+dx*Math.cos(yaw)+dz*Math.sin(yaw),.025,z-dx*Math.sin(yaw)+dz*Math.cos(yaw)];
    const p=at(0,0),base=k.box(dark,drain.width,.02,drain.depth,...p);base.rotation.y=yaw;
    for(let i=0;i<5;i++){
      const q=at(-drain.width/2+(i+.5)*drain.width/5,0),bar=k.box(pale,.025,.012,drain.depth*.9,q[0],.041,q[2]);bar.rotation.y=yaw;
    }
  }
  const frontage={...CIVIC_SOUTH_FRONTAGE,...STARLETS_JUNCTION.southFence},A=local(frontage.a),B=local(frontage.b),len=Math.hypot(B[0]-A[0],B[1]-A[1]),ux=(B[0]-A[0])/len,uz=(B[1]-A[1])/len;
  const line=(ma,width,height,y)=>{const o=k.box(ma,len,height,width,(A[0]+B[0])/2,y,(A[1]+B[1])/2);o.rotation.y=-Math.atan2(uz,ux);};
  line(pale,.28,frontage.plinthHeight,frontage.plinthHeight/2);
  line(dark,.06,.045,frontage.fenceHeight-.1);
  for(let j=0;j<=Math.ceil(len/(medium?2:.5));j++){
    const t=j/Math.ceil(len/(medium?2:.5)),x=A[0]+(B[0]-A[0])*t,z=A[1]+(B[1]-A[1])*t,w=.025;
    h.surface([[[x-ux*w,.7,z-uz*w],[x+ux*w,.7,z+uz*w],[x-ux*w,frontage.fenceHeight,z-uz*w]],[[x+ux*w,.7,z+uz*w],[x+ux*w,frontage.fenceHeight,z+uz*w],[x-ux*w,frontage.fenceHeight,z-uz*w]]],dark);
  }
  for(const p of frontage.posts){const [x,z]=local(p);k.box(pale,frontage.postWidth,frontage.postHeight,frontage.postWidth,x,frontage.postHeight/2,z);}
  const tree=CIVIC_ROADSIDE_TREE,[x,z]=local(tree.position),wood=h.material('#71604d','wood'),leaf=h.material('#5c6d48','foliage');
  k.mesh(new T.CylinderGeometry(tree.trunkRadius*.55,tree.trunkRadius,tree.height*.7,6),wood,x,tree.height*.35,z);
  for(const [dx,dy,dz,scale] of [[0,.5,0,1]]){
    const crown=k.mesh(new T.IcosahedronGeometry(1,medium?0:1),leaf,x+dx,tree.height*.75+dy,z+dz);
    crown.scale.set(tree.radius*scale,tree.radius*.65*scale,tree.radius*.85*scale);
  }
  renderWesternCompound(k,h,detail);
  renderCivicStreetElements(k,h,detail);
}

export function renderCivicPreparedPlants(seeds,k,h,detail){
  const colours={wood:['#71604d','wood'],leaf:['#5c6d48','foliage']};
  for(const kind of ['wood','leaf']){
    const positions=[],indices=[],normalPatches=[];
    for(const plant of seeds){const g=(detail==='medium'&&plant.mediumGroups?plant.mediumGroups:plant.groups)[kind],base=positions.length/3;
      for(let i=0;i<g.positions.length;i+=3){const[x,z]=h.local([g.positions[i],g.positions[i+2]]);positions.push(x,g.positions[i+1],z);}indices.push(...g.indices.map(i=>i+base));
      if(g.normals)normalPatches.push({base,normals:g.normals});
    }
    const uv=[];for(let i=0;i<positions.length;i+=3)uv.push(positions[i]/2.5,positions[i+2]/2.5);
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
    // Preserve rounded crown normals from the metre-space source mesh. Normal
    // calculation on the geographic coordinates would flatten/warp the canopy.
    for(const patch of normalPatches)geometry.attributes.normal.array.set(patch.normals,patch.base*3);
    const material=h.material(...colours[kind]);material.userData.civicFrontagePrepared=true;k.mesh(geometry,material);
  }
}

function renderWesternCompound(k,h,detail){
  renderCivicPreparedPlants([...CIVIC_WEST_COMPOUND.plants,...CIVIC_WEST_STREET.plants],k,h,detail);
  const rail=CIVIC_WEST_COMPOUND.rail,A=h.local(rail.a),B=h.local(rail.b),length=Math.hypot(B[0]-A[0],B[1]-A[1]),yaw=-Math.atan2(B[1]-A[1],B[0]-A[0]),red=h.material('#aa6553','paint');
  red.userData.civicFrontagePrepared=true;
  for(const y of rail.barHeights){const bar=k.box(red,length,rail.width,rail.width,(A[0]+B[0])/2,y,(A[1]+B[1])/2);bar.rotation.y=yaw;}
  for(const [x,z]of[A,B])k.box(red,rail.width,rail.height,rail.width,x,rail.height/2,z);
}
