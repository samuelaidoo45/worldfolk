import * as T from './three.module.js';
import {MINISTRIES_COURTYARD as site,MINISTRIES_ROADSIDE as seed,ministriesRoadsidePoint} from './ministries-courtyard-data.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
let chainlinkMap;
export function ministriesChainlinkTexture(){
 if(chainlinkMap)return chainlinkMap;
 const width=128,height=64,bytes=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const diamond=(x+y)%8===0||(x-y+height)%8===0,pole=x<2;
  bytes.set([70,77,62,pole||diamond?255:0],(y*width+x)*4);
 }
 chainlinkMap=new T.DataTexture(bytes,width,height);chainlinkMap.name='worldfolk-original-ministries-chainlink';
 chainlinkMap.colorSpace=T.SRGBColorSpace;chainlinkMap.wrapS=chainlinkMap.wrapT=T.RepeatWrapping;
 chainlinkMap.minFilter=T.LinearMipmapLinearFilter;chainlinkMap.magFilter=T.LinearFilter;
 chainlinkMap.generateMipmaps=true;chainlinkMap.needsUpdate=true;chainlinkMap.userData.shared=true;return chainlinkMap;
}
export function appendMinistriesRoadside(group,{detail='near'}={}){
 // A thin mesh fence is omitted at distance rather than packed as an opaque
 // wall after texture/UV removal. The raised office silhouette remains intact.
 if(detail==='medium'){group.userData.distantThinFenceOmitted=true;return;}
 const [lo,hi]=seed.span,a=areaLocal(site,ministriesRoadsidePoint(lo)),b=areaLocal(site,ministriesRoadsidePoint(hi));
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([a[0],0,a[1],b[0],0,b[1],b[0],seed.height,b[1],a[0],seed.height,a[1]],3));
 const repeat=(hi-lo)/seed.poleSpacing;geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,repeat,0,repeat,1,0,1],2));geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
 const material=new T.MeshStandardMaterial({map:ministriesChainlinkTexture(),alphaTest:.5,roughness:.95,side:T.DoubleSide});
 const mesh=new T.Mesh(geometry,material);mesh.name=seed.id;mesh.receiveShadow=true;group.add(mesh);
 group.userData.selectedRoadsideBoundary={id:seed.id,partial:true,placementEstimated:true,currentAppearanceAccepted:false,completePerimeterAccepted:false};
}
