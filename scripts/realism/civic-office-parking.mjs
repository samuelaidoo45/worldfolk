import * as T from '../../public/game/three.module.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Offline native-frame estimate of selected blue fabric parking shades visible
// in August2024 B/C panoramas. Quantity, placement and hidden undersides are
// estimates, not a surveyed full car park or permission to enter the compound.
export function prepareOfficeParkingCanopies(seed, frame) {
 if(seed.ownerSourceId!==23967999||frame.sourceId!==seed.ownerSourceId
   ||seed.referenceId!=='starlets-west-office-2024'||seed.zone!=='west-south'
   ||JSON.stringify(seed.centerFractions)!=='[0.125,0.375,0.625,0.875]')throw Error('Parking canopy requires its selected native/source binding');
 for(const [key,low,high] of [['width',5,7.5],['depth',1.5,2.2],['outset',1.2,1.4],['eaves',2.3,2.6],['rise',.25,.5],['skinThickness',.025,.05],['postWidth',.05,.08]]){
  if(!Number.isFinite(seed[key])||seed[key]<low||seed[key]>high)throw Error('Parking canopy exceeds bounded '+key);
 }
 const geometry={positions:[],colors:[],uv:[],indices:[],normalOverrides:[{vertexStart:0,coordinateFrame:'east-up-south',normals:[]}]},canopies=[],colliders=[];
 const face=(points,colour)=>{
  const start=geometry.positions.length/3,rgb=new T.Color(colour).toArray();
  // Plane normals come from metre-space coordinates, before geographic
  // Float32 rounding can make identical thin supports shade differently.
  const metre=([u,v,y])=>new T.Vector3(frame.axis[0]*u+frame.normal[0]*v,y,-frame.axis[1]*u-frame.normal[1]*v),a=metre(points[0]),b=metre(points[1]),c=metre(points[2]),n=b.sub(a).cross(c.sub(a)).normalize().toArray();
  for(const [u,v,y]of points){const p=frame.at(u,v);geometry.positions.push(p[0],y,p[1]);geometry.colors.push(...rgb);geometry.uv.push(...style.solid);geometry.normalOverrides[0].normals.push(...n);}
  geometry.indices.push(start,start+1,start+2);if(points.length===4)geometry.indices.push(start,start+2,start+3);
 };
 const closed=points=>[...points,points[0]];
 for(const [i,fraction]of seed.centerFractions.entries()){
  const u=fraction*frame.length,w=seed.width/2,d=seed.depth/2,v=seed.outset,bottom=seed.eaves-seed.skinThickness;
  if(u-w<.15||u+w>frame.length-.15)throw Error('Selected canopy exceeds the retained face');
  const corners=[[u-w,v-d],[u+w,v-d],[u+w,v+d],[u-w,v+d]],ring=closed(corners.map(p=>frame.at(...p))),peak=[u,v,seed.eaves+seed.rise],id=seed.id+':'+i;
  for(let j=0;j<4;j++){
   const k=(j+1)%4;face([[...corners[j],seed.eaves],[...corners[k],seed.eaves],peak],seed.colour);
   face([[...corners[k],bottom],[...corners[j],bottom],[...corners[j],seed.eaves],[...corners[k],seed.eaves]],seed.colour);
  }
  // Neutral opaque lower closure retains a real head-clearance plane. Its
  // unseen construction is explicitly estimated, not a copied hidden interior.
  face([...corners].reverse().map(p=>[...p,bottom]),seed.undersideColour);
  const posts=[];
  for(const [j,x]of[-1,1].entries()){
   const U=u+x*(w-.12),V=v+d-.12,h=seed.postWidth/2,ps=[[U-h,V-h],[U+h,V-h],[U+h,V+h],[U-h,V+h]];
   for(let k=0;k<4;k++){const n=(k+1)%4;face([[...ps[k],0],[...ps[n],0],[...ps[n],bottom],[...ps[k],bottom]],seed.postColour);}
   // The opaque roof underside closes this support. Omit the buried
   // coplanar cap to avoid duplicate faces and z-fighting.
   posts.push({id:id+':post:'+j,position:frame.at(U,V),rings:[closed(ps.map(p=>frame.at(...p)))],minHeight:0,height:bottom,noDoor:true});
  }
  const roofCollider={id:id+':roof',rings:[ring],minHeight:bottom,height:peak[2],noDoor:true};
  canopies.push({id,position:frame.at(u,v),rings:[ring],peak:[frame.at(u,v)[0],peak[2],frame.at(u,v)[1]],eaves:seed.eaves,underside:bottom,top:peak[2],posts,roofCollider,frontSupportsOnly:true,hiddenRearStructureVerified:false,dimensionsEstimated:true});
  colliders.push(...posts,roofCollider);
 }
 if(geometry.positions.length/3>320)throw Error('Selected canopy geometry exceeds its fixed allowance');
 return {...seed,canopies,geometry,mediumGeometry:structuredClone(geometry),colliders,dimensionsEstimated:true,quantityEstimated:true,currentAppearanceVerified:false,publicAdmissionVerified:false,roofWalkable:false};
}
