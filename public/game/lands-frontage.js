import {indexStaticGeometry} from './indexed-static-geometry.js';
import * as T from './three.module.js';
import {LANDS_FRONTAGE as site,LANDS_FACADE as facade,LANDS_REAR_RINGS,LANDS_PUBLIC_WALK,landsWalkRing} from './lands-frontage-data.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
import {appendLandsBoundary} from './lands-boundary.js';

// Shared original pixel pattern, not source-image pixels. One bounded texture
// gives repeated breeze-block openings without thousands of separate meshes.
let screenMap;
export function landsScreenTexture(){
 if(screenMap)return screenMap;
 const size=64,bytes=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const rim=x<6||x>=58||y<6||y>=58;
  const cross=Math.abs(x-32)<3||Math.abs(y-32)<3;
  const ink=rim||cross;bytes.set([218,217,202,ink?255:0],(y*size+x)*4);
 }
 screenMap=new T.DataTexture(bytes,size,size);screenMap.name='worldfolk-original-lands-screen';
 screenMap.colorSpace=T.SRGBColorSpace;screenMap.wrapS=screenMap.wrapT=T.RepeatWrapping;
 screenMap.magFilter=T.LinearFilter;screenMap.minFilter=T.LinearMipmapLinearFilter;
 screenMap.generateMipmaps=true;screenMap.needsUpdate=true;screenMap.userData.shared=true;
 return screenMap;
}

export function createLandsFrontage(_site=site,{detail='near'}={}){
 const group=new T.Group();group.name=site.id;
 const positions=[],colors=[],screenPositions=[],screenUvs=[];
 const pale=new T.Color('#d9d7c9'),shade=new T.Color('#4d5a54'),trim=new T.Color('#ede9dc');
 const ring=site.rings[0].slice(0,-1).map(p=>areaLocal(site,p));
 const quad=(a,b,c,d,color)=>{for(const p of[a,b,c,a,c,d]){positions.push(...p);colors.push(color.r,color.g,color.b);}};
 const edge=facade.frontFaceIndex,a=ring[site.frontFrameIndices[0]],b=ring[site.frontFrameIndices[1]];
 const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),tx=dx/length,tz=dz/length;
 // Native outer ring is clockwise in geographic x/z; south face outward is right in the north-negative local z frame.
 const nx=tz,nz=-tx;
 const at=(u,y,out=0)=>[a[0]+tx*(length/2+u)+nx*out,y,a[1]+tz*(length/2+u)+nz*out];
 for(let i=0;i<ring.length;i++){
  const p=ring[i],q=ring[(i+1)%ring.length];quad([p[0],0,p[1]],[q[0],0,q[1]],[q[0],facade.height,q[1]],[p[0],facade.height,p[1]],[1,3,5].includes(i)?shade:pale);
 }
 const roof=(r,height)=>{const points=r.map(p=>new T.Vector2(p[0],p[1]));for(const tri of T.ShapeUtils.triangulateShape(points,[])){for(const index of tri){positions.push(r[index][0],height,r[index][1]);colors.push(pale.r,pale.g,pale.b);}}};
 roof(ring,facade.height);
 const rear=LANDS_REAR_RINGS[0].slice(0,-1).map(p=>areaLocal(site,p));
 for(let i=0;i<rear.length;i++){const p=rear[i],q=rear[(i+1)%rear.length];quad([p[0],0,p[1]],[q[0],0,q[1]],[q[0],4.5,q[1]],[p[0],4.5,p[1]],pale);}roof(rear,4.5);
 const panel=(left,right,low,high,out,color)=>quad(at(left,low,out),at(right,low,out),at(right,high,out),at(left,high,out),color);
 const screen=(left,right,low,high)=>{
  const points=[at(left,low,facade.frontOffset+.12),at(right,low,facade.frontOffset+.12),at(right,high,facade.frontOffset+.12),at(left,high,facade.frontOffset+.12)];
  const w=(right-left)/1.3,h=(high-low)/1.3;
  const uv=[[0,0],[w,0],[w,h],[0,h]];
  for(const index of[0,1,2,0,2,3]){screenPositions.push(...points[index]);screenUvs.push(...uv[index]);}
 };
 // Two storeys: pale slab bands, recessed dark bays and repeated permeable screens.
 for(const y of[.4,4.25,8.05])panel(-length/2,length/2,y-.16,y+.16,.12,pale);
 for(const sign of[-1,1]){
  const left=sign<0?-length/2:-facade.portalWidth/2+facade.portalWidth;
  const right=sign<0?-facade.portalWidth/2:length/2;
  const span=right-left,bays=4;
  for(let j=0;j<bays;j++){
   const lo=left+j*span/bays+.14,hi=left+(j+1)*span/bays-.14;
   if(detail!=='medium')screen(lo,hi,facade.screenBottom,facade.screenTop);
   if(detail!=='medium')screen(lo,hi,facade.lowerScreenBottom,facade.lowerScreenTop);
   panel(left+j*span/bays-.10,left+j*span/bays+.10,.4,8.2,.25,pale);
  }
  if(detail==='medium'){
   // Sparse physical ribbons retain real openings when packed LODs omit textures.
   const ribbon=(l,r,low,high)=>{const ps=[at(l,low,.2),at(r,low,.2),at(r,high,.2),at(l,high,.2)];for(const index of[0,1,2,0,2,3]){screenPositions.push(...ps[index]);screenUvs.push(0,0);}};
   for(const y of[facade.screenBottom,facade.screenTop-.12])ribbon(left,right,y,y+.12);
   for(let j=0;j<4;j++){const u=left+j*span/4;ribbon(u,u+.12,facade.screenBottom,facade.screenTop);}
  }
 }
 // Source-visible central pale entrance frame, entirely within the native plate.
 // It reads as a portico but grants no door, new ground surface or roof walking.
 const pa=ring[3],pb=ring[4],portalLength=Math.hypot(pb[0]-pa[0],pb[1]-pa[1]);
 const portalPoint=(u,y)=>[pa[0]+(pb[0]-pa[0])*(u/portalLength+.5)+nx*.03,y,pa[1]+(pb[1]-pa[1])*(u/portalLength+.5)+nz*.03];
 const portal=(left,right,low,high,color)=>quad(portalPoint(left,low),portalPoint(right,low),portalPoint(right,high),portalPoint(left,high),color);
 const half=portalLength/2;
 portal(-half,half,6.6,facade.portalHeight,trim);
 for(const u of[-half+.6,half-.6])portal(u-.5,u+.5,.4,6.6,trim);
 portal(-half+1.2,half-1.2,3.9,4.25,pale);
 // Two triangles for an estimated flat closure; source roof assembly unverified.
 // Fence mesh is added after the original body/screen children to preserve their
 // stable construction indices; opaque fence parts share the existing body draw.
 const fenceGroup=new T.Group();appendLandsBoundary(fenceGroup,quad,detail);
 const walk=landsWalkRing().slice(0,-1).map(p=>{const [x,z]=areaLocal(site,p);return[x,LANDS_PUBLIC_WALK.height,z];});
 quad(...walk,new T.Color('#a39b8a'));
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();indexStaticGeometry(g);
 const bodyMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide});
 const body=new T.Mesh(g,bodyMaterial);body.receiveShadow=true;group.add(body);
 const sg=new T.BufferGeometry();sg.setAttribute('position',new T.Float32BufferAttribute(screenPositions,3));sg.setAttribute('uv',new T.Float32BufferAttribute(screenUvs,2));sg.setIndex(Array.from({length:screenPositions.length/3},(_,i)=>i));sg.computeVertexNormals();indexStaticGeometry(sg);
 const sm=new T.MeshStandardMaterial(detail==='medium'?{color:'#dad9ca',roughness:.9,side:T.DoubleSide}:{map:landsScreenTexture(),alphaTest:.5,roughness:.9,side:T.DoubleSide});
 sm.userData.authoredFacadeScreens=true;
 const screens=new T.Mesh(sg,sm);screens.receiveShadow=true;group.add(screens);for(const mesh of[...fenceGroup.children])group.add(mesh);
 group.userData.selectedBoundary=fenceGroup.userData.selectedBoundary;
 group.userData.selectedPublicWalk={id:LANDS_PUBLIC_WALK.id,partial:true,placementEstimated:true,completeSidewalkAccepted:false};
 group.userData.sourceId=site.sourceId;group.userData.estimated=true;
 group.userData.currentAppearanceAccepted=false;group.userData.publicAdmissionGranted=false;
 group.userData.frontFrame={a,b,normal:[nx,nz],length};
 return {group};
}
