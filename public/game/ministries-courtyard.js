import {appendMinistriesRoadside} from './ministries-roadside.js';
import * as T from './three.module.js';
import {MINISTRIES_COURTYARD as site,courtyardWestPoint} from './ministries-courtyard-data.js';
import {areaLocal} from './mahama-neighbourhood-data.js';

let timberScreenMap;
export function courtyardTimberTexture(){
 if(timberScreenMap)return timberScreenMap;
 const size=64,bytes=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const mullion=x<3||x>60,slat=y%8<2;
  const color=mullion?[152,140,108]:slat?[104,94,71]:[56,58,46];
  bytes.set([...color,255],(y*size+x)*4);
 }
 timberScreenMap=new T.DataTexture(bytes,size,size);timberScreenMap.name='worldfolk-original-courtyard-timber-louvers';
 timberScreenMap.colorSpace=T.SRGBColorSpace;timberScreenMap.wrapS=timberScreenMap.wrapT=T.RepeatWrapping;
 timberScreenMap.minFilter=T.LinearMipmapLinearFilter;timberScreenMap.magFilter=T.LinearFilter;
 timberScreenMap.generateMipmaps=true;timberScreenMap.needsUpdate=true;timberScreenMap.userData.shared=true;return timberScreenMap;
}

export function createMinistriesCourtyard(_site=site,{detail='near'}={}){
 const group=new T.Group();group.name=site.id;
 const positions=[],colors=[],indices=[];
 const timber=new T.Color('#74654d'),roof=new T.Color('#6c6d61'),pier=new T.Color('#d6d5c5'),shade=new T.Color('#3b4039');
 const add=(p,color)=>{const i=positions.length/3;positions.push(...p);colors.push(color.r,color.g,color.b);return i;};
 const quad=(a,b,c,d,color)=>{const ids=[a,b,c,d].map(p=>add(p,color));indices.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);};
 const rings=site.rings.map(r=>r.slice(0,-1).map(p=>areaLocal(site,p)));
 // Walls retain both complete native contours; the courtyard is never filled.
 for(const ring of rings)for(let i=0;i<ring.length;i++){
  const a=ring[i],b=ring[(i+1)%ring.length];quad([a[0],site.floorBase,a[1]],[b[0],site.floorBase,b[1]],[b[0],site.height,b[1]],[a[0],site.height,a[1]],timber);
 }
 const contour=rings[0].map(p=>new T.Vector2(...p)),holes=rings.slice(1).map(r=>r.map(p=>new T.Vector2(...p)));
 const triangles=T.ShapeUtils.triangulateShape(contour,holes),flat=rings.flat();
 for(const y of[site.floorBase,site.height]){
  const ids=flat.map(p=>add([p[0],y,p[1]],y===site.height?roof:timber));
  for(const tri of triangles)indices.push(...tri.map(i=>ids[i]));
 }
 // Six selected visible pale piers use indexed closed boxes. Hidden supports,
 // stairs/entry and full structural support layout remain unverified, not filled.
 for(const t of site.selectedPierFractions){
  const [x,z]=areaLocal(site,courtyardWestPoint(t)),r=site.pierWidth/2;
  const corners=[[-r,0,-r],[r,0,-r],[r,0,r],[-r,0,r],[-r,site.floorBase,-r],[r,site.floorBase,-r],[r,site.floorBase,r],[-r,site.floorBase,r]].map(([dx,y,dz])=>add([x+dx,y,z+dz],pier));
  for(const [a,b,c,d] of[[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7],[3,2,1,0]])indices.push(corners[a],corners[b],corners[c],corners[a],corners[c],corners[d]);
 }
 // The observed west side is a long shaded timber/louver treatment, not a
 // row of invented square windows. This original pattern uses no source pixels.
 const a=areaLocal(site,courtyardWestPoint(.015,.04)),b=areaLocal(site,courtyardWestPoint(.985,.04));
 quad([a[0],site.floorBase-.12,a[1]],[b[0],site.floorBase-.12,b[1]],[b[0],site.floorBase+.1,b[1]],[a[0],site.floorBase+.1,a[1]],pier);
 quad([a[0],site.height-.22,a[1]],[b[0],site.height-.22,b[1]],[b[0],site.height,b[1]],[a[0],site.height,a[1]],shade);
 const screenGeometry=new T.BufferGeometry(),screenPositions=[a[0],site.floorBase+.15,a[1],b[0],site.floorBase+.15,b[1],b[0],site.height-.25,b[1],a[0],site.height-.25,a[1]];
 screenGeometry.setAttribute('position',new T.Float32BufferAttribute(screenPositions,3));
 const repeats=Math.hypot(b[0]-a[0],b[1]-a[1])/1.5;
 screenGeometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,repeats,0,repeats,1,0,1],2));screenGeometry.setIndex([0,1,2,0,2,3]);screenGeometry.computeVertexNormals();
 const screenMaterial=new T.MeshStandardMaterial({color:'#746c50',map:courtyardTimberTexture(),roughness:.95,side:T.DoubleSide});
 screenMaterial.userData.authoredFacadeScreens=true;
 const screenMesh=new T.Mesh(screenGeometry,screenMaterial);screenMesh.receiveShadow=true;
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide});
 material.userData.nativeCourtyardTopology=true;
 const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh,screenMesh);
 group.userData={sourceId:site.sourceId,estimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false,selectedPiersOnly:true,roofAssemblyUnverified:true};
 appendMinistriesRoadside(group,{detail});
 return{group};
}
