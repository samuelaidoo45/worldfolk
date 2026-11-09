import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {prepareNativeFlatRoof} from './native-hip-roof.mjs';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
const empty=()=>({positions:[],colors:[],uv:[],indices:[]});

// Original historical facade overlays. The exact native body remains the solid
// obstacle; no window becomes a door and no private guard room is opened.
export function prepareFinanceGuardhouse(seed,building){
 if(seed.sourceId!==1215731864||building.id!==seed.sourceId||seed.frontFace!==2||seed.sideFace!==1||seed.referenceId!=='finance-north-guardhouse-2016')throw Error('Guardhouse source/face binding required');
 if(building.wallHeight!==3||(building.sourceWallHeight??3)!==3)throw Error('Guardhouse retains native3m body height');
 const geometry=empty(),mediumGeometry=empty(),panels=[],frames=[],colliders=[];
 function quad(g,ps,colour,region=style.solid,flip=false){
  const start=g.positions.length/3,c=new T.Color(colour).toArray(),uv=region.length===4?(flip?[[region[2],region[1]],[region[0],region[1]],[region[0],region[3]],[region[2],region[3]]]:[[region[0],region[1]],[region[2],region[1]],[region[2],region[3]],[region[0],region[3]]]):Array(4).fill(region);
  for(const[i,p]of ps.entries()){g.positions.push(...p);g.colors.push(...c);g.uv.push(...uv[i]);}g.indices.push(start,start+1,start+2,start,start+2,start+3);return start;
 }
 function face(index){
  const a=building.rings[0][index],b=building.rings[0][index+1],dx=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(b[1]-a[1])*111320,len=Math.hypot(dx,dy),axis=[dx/len,dy/len];
  if(!Number.isFinite(len)||len<3||len>8)throw Error('Guardhouse native face outside bound');
  let normal=[-axis[1],axis[0]];if(areaInside(offsetMetres(a,...normal),building.rings))normal=normal.map(v=>-v);
  const at=(u,y,out=.02)=>{const p=offsetMetres(a,axis[0]*u+normal[0]*out,axis[1]*u+normal[1]*out);return[p[0],y,p[1]];};
  frames.push({index,a,b,length:len,axis,normal});return{index,len,at};
 }
 function panel(f,kind,u0,u1,bottom,top,colour,out=.02,nearOnly=false,region=style.solid){
  if(u0<0||u1>f.len||u1<=u0||bottom<0||top>3||top<=bottom)throw Error('Guardhouse overlay exceeds bound native face');
  if(kind.startsWith('historic-'))out+=.16;
  const points=[f.at(u0,bottom,out),f.at(u1,bottom,out),f.at(u1,top,out),f.at(u0,top,out)];
  const vertexStart=quad(geometry,points,colour,region,kind.startsWith('historic-letter-'));
  const mediumVertexStart=nearOnly?null:quad(mediumGeometry,points,colour);
  panels.push({kind,face:f.index,vertexStart,mediumVertexStart,bottom,top,u0,u1,out});
 }
 const front=face(seed.frontFace),side=face(seed.sideFace),cream='#c5bead',white='#e0e0d4',glass='#28312e';
 for(const f of[front,side]){
  const u0=.03,u1=f.len-.03,v0=.005,v1=.16,base=2.37,top=2.98;
  const q=(u,y,v)=>f.at(u,y,v);
  const faces=[[[u0,base,v0],[u1,base,v0],[u1,top,v0],[u0,top,v0]],[[u1,base,v1],[u0,base,v1],[u0,top,v1],[u1,top,v1]],[[u0,base,v1],[u0,base,v0],[u0,top,v0],[u0,top,v1]],[[u1,base,v0],[u1,base,v1],[u1,top,v1],[u1,top,v0]],[[u0,top,v0],[u1,top,v0],[u1,top,v1],[u0,top,v1]],[[u0,base,v1],[u1,base,v1],[u1,base,v0],[u0,base,v0]]];
  for(const target of[geometry,mediumGeometry])for(const ps of faces)quad(target,ps.map(p=>q(...p)),cream);
  const ring=[[u0,v0],[u1,v0],[u1,v1],[u0,v1],[u0,v0]].map(([u,v])=>{const p=q(u,base,v);return[p[0],p[2]];});
  colliders.push({id:'finance-guardhouse-fascia-'+f.index,rings:[ring],minHeight:base,height:top,noDoor:true});
 }

 function window(f,w,h,y){
  const middle=f.len/2,lo=middle-w/2,hi=middle+w/2;
  panel(f,'window-frame',lo,hi,y-h/2,y+h/2,white,.025);
  panel(f,'closed-dark-window',lo+.075,hi-.075,y-h/2+.075,y+h/2-.075,glass,.03);
  for(const shift of (f.index===seed.frontFace?[-w*.28,w*.28]:[0]))panel(f,'window-divider',middle+shift-.035,middle+shift+.035,y-h/2+.055,y+h/2-.055,white,.035);
 }
 window(front,2.35,.88,1.58);window(side,1.1,1.36,1.52);
 const width=3.65,lo=(front.len-width)/2,hi=(front.len+width)/2;
 panel(front,'historic-sign-border',lo-.07,hi+.07,2.39,2.97,'#92968e',.03);
 panel(front,'historic-sign-board',lo,hi,2.43,2.93,'#ffffff',.038);
 const text='MINISTRY OF FINANCE',advance=(width-.14)/text.length,letterWidth=advance*.83;
 for(const[charIndex,char]of[...text].entries()){
  if(char===' ')continue;const region=style.financeGuardGlyphs[char];if(!region)throw Error('Guardhouse missing original glyph '+char);
  // The south face's native axis runs east→west. Descending u makes the
  // inscription run west→east, with UVs reversed within each glyph quad.
  const centre=hi-.07-advance*(charIndex+.5);
  panel(front,'historic-letter-'+charIndex,centre-letterWidth/2,centre+letterWidth/2,2.50,2.86,'#ffffff',.042,true,region);
 }
 const nearVertices=geometry.positions.length/3,mediumVertices=mediumGeometry.positions.length/3;
 if(nearVertices>200||mediumVertices>100)throw Error('Guardhouse exceeds bounded overlay allowance');
 const roof={...prepareNativeFlatRoof(building),referenceIds:[seed.referenceId],sourceBodyHeightMetres:3,modelBodyHeightMetres:3,collisionTopMetres:3.1,pitchUnresolved:true,currentAppearanceVerified:false};
 return{...seed,roof,geometry,mediumGeometry,panels,frames,colliders,fasciaOutsetMetresEstimated:.16,counts:{nearVertices,mediumVertices},dimensionsEstimated:true,
  sourceBodyHeightMetres:3,modelBodyHeightMetres:3,currentAppearanceVerified:false,publicAdmissionVerified:false,
  sourceGaps:['January2016 historical capture; independent publication/upload and current condition unknown.','Native contour/3m body retained; exact height, roof/parapet depth, window sizes and offsets are estimated.','Unseen west/north elevations, interior, compound walls/gate returns and current use/admission remain unassigned.','Historic inscription is decorative; it does not enable a current Finance Ministry service.']};
}
