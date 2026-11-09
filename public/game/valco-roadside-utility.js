import * as T from './three.module.js';
import {VALCO_ROADSIDE_UTILITY as utility} from './valco-roadside-utility-data.js';

export function decorateValcoRoadsideUtility(site,k,h,signMap,detail='near'){
 if(site.zone!=='west-south')return;
 const paint=h.material('#d8d5c7','paint');paint.userData.civicFrontagePrepared=true;
 const mesh=(points,indices,material,region)=>{
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p=>{const[x,z]=h.local([p[0],p[2]]);return[x,p[1],z];}),3));
  if(region)geometry.setAttribute('uv',new T.Float32BufferAttribute([region[0],region[1],region[2],region[1],region[2],region[3],region[0],region[3]],2));
  geometry.setIndex(indices);geometry.computeVertexNormals();return k.mesh(geometry,material);
 };
 mesh(utility.positions,utility.indices,paint).userData.civicPaintColour=utility.shaftColour;
 const ring=utility.colliders[1].rings[0],halfDepth=(Math.max(...ring.map(p=>p[1]))-Math.min(...ring.map(p=>p[1])))/2;
 const front=utility.boardPositions.map(p=>[p[0],p[1],p[2]+halfDepth]);
 if(detail==='medium')mesh(front,utility.boardIndices,paint).userData.civicPaintColour=utility.boardColour;
 else{const back=utility.boardPositions.map(p=>[p[0],p[1],p[2]-halfDepth]);mesh(back,[0,1,2,0,2,3],paint).userData.civicPaintColour=utility.boardColour;const lettering=h.material('#ffffff','paint');lettering.map=signMap();lettering.userData.civicFrontagePrepared=true;mesh(front,utility.boardIndices,lettering,[144/256,80/64,112/256,112/64]);}
}
