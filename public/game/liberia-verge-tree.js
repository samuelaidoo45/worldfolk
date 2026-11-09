import * as T from './three.module.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
import {civicStreetAtlas} from './civic-street-elements.js';
// Prepared east/up/south metre geometry; no frame callbacks or broad crown collider.
export function createLiberiaTree(site){
 const group=new T.Group();
 for(const [kind,spec]of [['wood',site.wood],['crown',site.crown]]){
  const positions=[];for(let i=0;i<spec.positions.length;i+=3){const[x,z]=areaLocal(site,[spec.positions[i],spec.positions[i+2]]);positions.push(x,spec.positions[i+1],z);}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(spec.indices);geometry.computeVertexNormals();
  const crown=kind==='crown';if(crown){geometry.setAttribute('color',new T.Float32BufferAttribute(spec.colors,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(spec.uv,2));}
  const material=new T.MeshStandardMaterial(crown?{vertexColors:true,map:civicStreetAtlas(),alphaTest:.45,side:T.DoubleSide,roughness:1}:{color:site.woodColour,roughness:1});material.userData.nativeContourTopology=true;
  const mesh=new T.Mesh(geometry,material);mesh.name=site.id+':'+kind;mesh.receiveShadow=true;group.add(mesh);
 }
 group.name=site.id;group.userData={sourceIds:[],estimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false};return{group};
}
