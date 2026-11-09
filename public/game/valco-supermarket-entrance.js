import * as T from './three.module.js';
import {VALCO_SUPERMARKET_ENTRANCE as entrance} from './valco-supermarket-entrance-data.js';

export function renderValcoSupermarketEntrance(building,rings,kit,h){
 if(building.id!==entrance.sourceId)return false;
 const paint=h.material('#d8d5c7','paint');paint.userData.civicFrontagePrepared=true;
 h.plate(rings,paint,building.wallHeight);
 function quad(points,colour){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();const mesh=kit.mesh(g,paint);mesh.userData.civicPaintColour=colour;return mesh;
 }
 h.faces(rings,f=>{
  if(f.ringIndex||f.faceIndex!==entrance.frontFace)return;
  for(const opening of entrance.openings){
   const centre=(opening.uFraction-.5)*f.len,left=centre-opening.width/2,right=centre+opening.width/2;
   quad([f.at(left,opening.low,.015),f.at(right,opening.low,.015),f.at(right,opening.high,.015),f.at(left,opening.high,.015)],'#526573');
   for(const u of [centre])quad([f.at(u-.018,opening.low,.025),f.at(u+.018,opening.low,.025),f.at(u+.018,opening.high,.025),f.at(u-.018,opening.high,.025)],'#d8d5c7');
   quad([f.at(left,1.45,.025),f.at(right,1.45,.025),f.at(right,1.485,.025),f.at(left,1.485,.025)],'#d8d5c7');
  }
  const {awning}=entrance,L=-f.len/2-awning.sideOverhang,R=f.len/2+awning.sideOverhang;
  quad([f.at(L,awning.backHeight,0),f.at(R,awning.backHeight,0),f.at(R,awning.frontHeight,awning.projection),f.at(L,awning.frontHeight,awning.projection)],awning.colour);
  quad([f.at(L,awning.backHeight-awning.thickness,0),f.at(R,awning.backHeight-awning.thickness,0),f.at(R,awning.frontHeight-awning.thickness,awning.projection),f.at(L,awning.frontHeight-awning.thickness,awning.projection)],awning.colour);
  quad([f.at(L,awning.frontHeight-awning.thickness,awning.projection),f.at(R,awning.frontHeight-awning.thickness,awning.projection),f.at(R,awning.frontHeight,awning.projection),f.at(L,awning.frontHeight,awning.projection)],awning.colour);
 });
 for(const post of entrance.posts){const ring=post.rings.map(r=>r.map(h.local)),mesh=h.plate(ring,paint,post.height);mesh.userData.civicPaintColour=entrance.postColour;}
 for(const step of entrance.steps){
  const r=step.rings[0].slice(0,-1).map(h.local),top=r.map(([x,z])=>[x,step.elevation,z]);
  quad(top,entrance.stepColour);
  // Exposed riser and side faces, sharing the same top used by navigation.
  for(const [a,b] of [[r[1],r[2]],[r[2],r[3]],[r[3],r[0]]])quad([[a[0],0,a[1]],[b[0],0,b[1]],[b[0],step.elevation,b[1]],[a[0],step.elevation,a[1]]],entrance.stepColour);
 }
 return true;
}
