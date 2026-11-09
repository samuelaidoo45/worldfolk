import * as T from './three.module.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
// East X, south Z, metres Y. Native L/recess is never replaced by its box.
export function createStarletsLAnnex(site){
 const group=new T.Group(),positions=[],colors=[],indices=[],vertices=new Map();
 const add=(p,color)=>{const key=p.join(',')+color;if(vertices.has(key))return vertices.get(key);const id=positions.length/3,c=new T.Color(color);positions.push(...p);colors.push(c.r,c.g,c.b);vertices.set(key,id);return id;};
 const ring=site.rings[0].slice(0,-1).map(p=>areaLocal(site,p)),bottom=ring.map(p=>add([p[0],0,p[1]],site.wallColor)),top=ring.map(p=>add([p[0],site.wallHeight-(site.fasciaColor?site.fasciaHeight:0),p[1]],site.wallColor));
 for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;indices.push(bottom[i],bottom[j],top[j],bottom[i],top[j],top[i]);}
 if(site.fasciaColor){const low=ring.map(p=>add([p[0],site.wallHeight-site.fasciaHeight,p[1]],site.fasciaColor)),high=ring.map(p=>add([p[0],site.wallHeight,p[1]],site.fasciaColor));for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;indices.push(low[i],low[j],high[j],low[i],high[j],high[i]);}}
 for(const tri of T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(...p)),[]))indices.push(...tri.map(i=>bottom[i]));
 for(const tri of[...site.roof.surfaceTriangles,...site.roof.capTriangles])indices.push(...tri.map(([lon,y,lat])=>{const[x,z]=areaLocal(site,[lon,lat]);return add([x,y,z],site.roofColor);}));
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.95,side:T.DoubleSide});material.userData.nativeContourTopology=true;
 const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh);group.name=site.id;group.userData={sourceIds:site.sourceIds,estimated:true,hiddenFacadesNeutral:true,currentAppearanceAccepted:false,publicAdmissionGranted:false};return{group};
}
