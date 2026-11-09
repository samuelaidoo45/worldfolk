import * as T from './three.module.js';
import {VALCO_NORTH_SHOP as shop} from './valco-north-shops-data.js';

// Original single-stroke lettering. No source imagery, logo files or new atlas.
const glyphs={
 I:[[.1,1,.9,1],[.5,1,.5,0],[.1,0,.9,0]], N:[[0,0,0,1],[0,1,1,0],[1,0,1,1]],
 F:[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5]], X:[[0,0,1,1],[0,1,1,0]],
 C:[[1,1,0,1],[0,1,0,0],[0,0,1,0]], L:[[0,1,0,0],[0,0,1,0]],
 O:[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],
 G:[[1,1,0,1],[0,1,0,0],[0,0,1,0],[1,0,1,.5],[1,.5,.5,.5]],
 S:[[1,1,0,1],[0,1,0,.5],[0,.5,1,.5],[1,.5,1,0],[1,0,0,0]],
 A:[[0,0,.5,1],[.5,1,1,0],[.25,.5,.75,.5]]
};
export function renderValcoNorthShop(building,rings,kit,helpers){
 if(building.id!==shop.sourceId)return false;
 const paint=helpers.material('#d8d5c7','paint');paint.userData.civicFrontagePrepared=true;
 const body=helpers.plate(rings,paint,building.wallHeight);body.userData.civicPaintColour=shop.bodyColour;
 const roof=helpers.plate(rings,paint,shop.roofThicknessEstimated,building.wallHeight-shop.roofThicknessEstimated);
 roof.userData.civicPaintColour=shop.roofColour;
 helpers.faces(rings,face=>{
  if(face.ringIndex!==0||![shop.northFace,shop.westFace].includes(face.faceIndex))return;
  function panel(left,bottom,right,top,colour,out=.015){
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute([face.at(left,bottom,out),face.at(right,bottom,out),face.at(right,top,out),face.at(left,top,out)].flat(),3));
   geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
   const mesh=kit.mesh(geometry,paint);mesh.userData.civicPaintColour=colour;
  }
  function label(text,y,height,colour){
   const advance=Math.min((face.len-.5)/text.length,height*.85),width=advance*.7;
   for(let i=0;i<text.length;i++)for(const [ax,ay,bx,by] of glyphs[text[i]]||[]){
    const x=i*advance-text.length*advance/2,dx=(bx-ax)*width,dy=(by-ay)*height,len=Math.hypot(dx,dy),r=.022;
    const nx=-dy/len*r,ny=dx/len*r,a=[x+ax*width,y+ay*height],b=[x+bx*width,y+by*height];
    const points=[[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]];
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points.map(p=>face.at(-p[0],p[1],.035)).flat(),3));geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
    const mesh=kit.mesh(geometry,paint);mesh.userData.civicPaintColour=colour;
   }
  }
  const half=face.len/2,fascia=building.wallHeight-shop.fasciaHeightEstimated;
  panel(-half,0,half,shop.plinthHeightEstimated,shop.plinthColour);
  if(face.faceIndex===shop.northFace){
   panel(-half,fascia,half,building.wallHeight,'#182323');
   panel(-half+.2,.4,half-.2,fascia-.15,'#273e53');
   // Product-display colour blocks are original approximations, not copied ads.
   for(let i=0;i<4;i++)panel(-half+.35+i*(face.len-.7)/4,.65,-half+.35+(i+.75)*(face.len-.7)/4,1.5,['#5b718b','#996b70','#637f85','#d0c8b4'][i],.025);
   label(shop.frontLabel,fascia+.15,.4,shop.frontLabelColour);
  }else{
   for(let i=1;i<6;i++){const u=-half+i*face.len/6;panel(u-.018,.3,u+.018,fascia-.1,'#536061');}
   panel(-half,fascia,half,building.wallHeight,'#ebeae2');
   label(shop.sideLabel,fascia+.18,.32,shop.sideLabelColour);
  }
 });
 return true;
}
