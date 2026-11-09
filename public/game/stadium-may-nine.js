import * as T from './three.module.js';
import {MAY_NINE_MEMORIAL as memorial,spacePoint} from './independence-public-space-data.js';

// Original interpretive sculpture. The entwined upright silhouettes and the
// red stepped plinth follow the visible memorial; dimensions are estimates.
export function decorateMayNineMemorial({local,material},{mesh,box,paving,detail}){
 const angle=memorial.rotation*Math.PI/180;
 const at=(x,y,z)=>{
  const [east,south]=local(spacePoint(memorial,x,z));
  return new T.Vector3(east,y,south);
 };
 const placeBox=(mat,spec,w,h,d,x,y,z)=>{
  const [east,south]=local(spacePoint(spec,x,z));
  const part=box(mat,w,h,d,east,y,south);
  part.rotation.y=spec.rotation*Math.PI/180;
 };
 const stone=material('#88534a','paint'),cap=material('#a16d61','paint'),rim=material('#a8a59b','paint');
 const bronze=material('#9d8151','paint'),shadowedBronze=material('#8c7147','paint');
 const {gardenPad,viewingApron,wall,base,plinth}=memorial;
 placeBox(paving,memorial,gardenPad.width,.025,gardenPad.depth,gardenPad.x,.022,gardenPad.z);
 placeBox(paving,viewingApron,viewingApron.width,.025,viewingApron.depth,0,.022,0);
 // The two small planted margins follow the paving edge seen in the photos.
 // The full garden surface and any temporary ceremony turf stay separate.
 for(const [index,ring] of memorial.lawnMargins.entries()){
  const shape=new T.Shape(ring.map(([x,z])=>{const p=at(x,0,z);return new T.Vector2(p.x,-p.z);}));
  const surface=new T.ShapeGeometry(shape);
  surface.rotateX(-Math.PI/2);
  mesh(surface,material(index?'#7d854e':'#72804c','paint'),0,.019,0);
 }
 placeBox(rim,wall,wall.width,wall.height,wall.depth,0,wall.height/2,0);
 placeBox(cap,memorial,base.width,base.height,base.depth,0,base.height/2,0);
 const capHeight=.085,bodyHeight=plinth.height-base.height-capHeight;
 placeBox(stone,memorial,plinth.width-.08,bodyHeight,plinth.depth-.06,0,base.height+bodyHeight/2,0);
 placeBox(cap,memorial,plinth.width,capHeight,plinth.depth,0,plinth.height-capHeight/2,0);
 if(detail!=='medium'){
  const front=(plinth.depth-.06)/2;
  placeBox(cap,memorial,1.04,.71,.012,0,.61,front+.005);
  placeBox(stone,memorial,1,.66,.012,0,.61,front+.011);
  const icon=mesh(new T.CircleGeometry(.155,12),rim,...at(0,.37,front+.019).toArray());
  icon.rotation.y=angle;
  const centre=mesh(new T.CircleGeometry(.071,5),stone,...at(0,.37,front+.020).toArray());
  centre.rotation.y=angle;
 }
 const segments=detail==='medium'?5:7;
 const joint=(start,end,r1,r2,color=bronze)=>{
  const a=at(start[0],plinth.height+start[1],start[2]);
  const b=at(end[0],plinth.height+end[1],end[2]);
  const axis=b.clone().sub(a),center=a.clone().lerp(b,.5);
  const part=mesh(new T.CylinderGeometry(r2,r1,axis.length(),segments),color,...center.toArray());
  part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
 };
 const head=(x,y,z,color)=>{
  const part=mesh(new T.SphereGeometry(1,segments,4),color,...at(x,plinth.height+y,z).toArray());
  part.scale.set(.103,.138,.113);
  part.rotation.set(0,angle,.22);
 };
 // Standing bearer, with feet spaced on the upper stone and a slight lean.
 for(const side of [-1,1]){
  const x=.11+side*.14;
  placeBox(bronze,memorial,.17,.105,.25,x,plinth.height+.0525,.025);
  joint([x,.08,-.005],[x+side*.014,.49,-.025],.068,.078);
  joint([x+side*.014,.47,-.025],[.11+side*.13,.98,0],.078,.115);
 }
 joint([.11,.88,.0],[.08,1.43,-.035],.215,.247);
 joint([.08,1.37,-.035],[.067,1.58,-.027],.247,.125);
 joint([.067,1.54,-.026],[.044,1.69,.001],.084,.071);
 head(.035,1.755,.004,bronze);
 // The second figure is upright but slumps into the bearer. The raised
 // trailing foot and the arm across the chest remain visible at medium detail.
 joint([-.246,1.04,-.055],[-.224,1.53,-.106],.151,.166,shadowedBronze);
 joint([-.224,1.49,-.106],[-.158,1.72,-.04],.163,.083,shadowedBronze);
 head(-.174,1.782,-.012,shadowedBronze);
 joint([-.26,1.15,-.028],[-.30,.74,-.10],.106,.071,shadowedBronze);
 joint([-.30,.74,-.10],[-.34,.41,-.22],.071,.049,shadowedBronze);
 joint([-.19,1.07,.04],[-.085,.80,.136],.102,.064,shadowedBronze);
 joint([-.085,.80,.136],[.207,.73,.22],.064,.050,shadowedBronze);
 joint([-.29,1.53,-.02],[-.11,1.43,.177],.075,.061,shadowedBronze);
 joint([-.11,1.43,.177],[.198,1.32,.184],.061,.042,shadowedBronze);
 joint([.279,1.52,-.024],[.404,1.33,.08],.09,.066);
 joint([.404,1.33,.08],[.251,1.16,.19],.066,.052);
 joint([-.06,1.46,-.056],[-.249,1.28,.067],.079,.062);
 joint([-.249,1.28,.067],[-.29,1.09,.135],.062,.049);
}
