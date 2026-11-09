import {indexStaticGeometry} from './indexed-static-geometry.js';
import * as T from './three.module.js';
import {LANDS_FRONTAGE,LANDS_BOUNDARY as seed,landsBoundaryFrame} from './lands-frontage-data.js';
import {areaLocal} from './mahama-neighbourhood-data.js';

let fenceMap;
export function landsFenceTexture(){
 if(fenceMap)return fenceMap;
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x-32)/22,v=(y-32)/25;
  const oval=Math.abs(u*u+v*v-1)<.14;
  const ink=x<3||x>60||y<2||y>61||oval;
  data.set([181,188,172,ink?255:0],(y*size+x)*4);
 }
 fenceMap=new T.DataTexture(data,size,size);fenceMap.name='worldfolk-original-lands-fence';
 fenceMap.colorSpace=T.SRGBColorSpace;fenceMap.wrapS=fenceMap.wrapT=T.RepeatWrapping;
 fenceMap.minFilter=T.LinearMipmapLinearFilter;fenceMap.magFilter=T.LinearFilter;
 fenceMap.generateMipmaps=true;fenceMap.needsUpdate=true;fenceMap.userData.shared=true;return fenceMap;
}

export function appendLandsBoundary(group,quad,detail){
 const f=landsBoundaryFrame(),[lo,hi]=seed.span;
 const at=(u,y,d=seed.outwardOffset)=>{const p=areaLocal(LANDS_FRONTAGE,f.at(u,d));return[p[0],y,p[1]];};
 const pale=new T.Color('#c8cdb8'),rail=new T.Color('#aebaa5');
 const box=(left,right,low,high,depth,color)=>{
  const front=seed.outwardOffset+depth/2,back=seed.outwardOffset-depth/2;
  const a=at(left,low,front),b=at(right,low,front),c=at(right,high,front),d=at(left,high,front),
   e=at(left,low,back),g=at(right,low,back),h=at(right,high,back),i=at(left,high,back);
  for(const ps of[[a,b,c,d],[g,e,i,h],[e,a,d,i],[b,g,h,c],[d,c,h,i],[e,g,b,a]])quad(...ps,color);
 };
 box(lo,hi,0,seed.plinthHeight,seed.thickness,pale);
 for(let j=0;j<seed.posts;j++){
  const u=lo+j*(hi-lo)/(seed.posts-1);box(u-seed.postWidth/2,u+seed.postWidth/2,0,seed.postHeight,seed.postWidth,pale);
 }
 const strip=(left,right,low,high)=>quad(at(left,low),at(right,low),at(right,high),at(left,high),rail);
 for(const y of[seed.plinthHeight+.07,seed.fenceHeight-.1])strip(lo,hi,y,y+.08);
 if(detail==='medium'){
  for(let j=0;j<4;j++){const u=lo+(j+.5)*(hi-lo)/4;strip(u-.06,u+.06,seed.plinthHeight,seed.fenceHeight);}
 }else{
  const ps=[at(lo,seed.plinthHeight),at(hi,seed.plinthHeight),at(hi,seed.fenceHeight),at(lo,seed.fenceHeight)],positions=[],uv=[],repeat=(hi-lo)/.45;
  const tex=[[0,0],[repeat,0],[repeat,1],[0,1]];
  for(const index of[0,1,2,0,2,3]){positions.push(...ps[index]);uv.push(...tex[index]);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.computeVertexNormals();indexStaticGeometry(geometry);
  const material=new T.MeshStandardMaterial({map:landsFenceTexture(),alphaTest:.5,roughness:.9,side:T.DoubleSide});
  const mesh=new T.Mesh(geometry,material);mesh.name=seed.id;mesh.receiveShadow=true;group.add(mesh);
 }
 group.userData.selectedBoundary={id:seed.id,sourceId:seed.sourceId,partial:true,placementEstimated:true,completePerimeterAccepted:false};
}
