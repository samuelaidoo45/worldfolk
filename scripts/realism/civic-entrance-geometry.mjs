import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Dated street observations, estimated dimensions. Build immutable geometry and
// the same solid-part envelopes offline; no private admission or interior.
// x is across the frontage, +z points out along heading (degrees from north).
export function prepareCivicEntrance(seed){
  const positions=[],colors=[],uv=[],indices=[],colliders=[],a=seed.heading*Math.PI/180;
  const point=([x,y,z])=>{const q=offsetMetres(seed.position,x*Math.cos(a)+z*Math.sin(a),-x*Math.sin(a)+z*Math.cos(a));return[q[0],y,q[1]];};
  const face=(points,color,texture)=>{
    const base=positions.length/3,c=new T.Color(color).toArray();
    points.forEach((p,i)=>{positions.push(...point(p));colors.push(...c);uv.push(...(texture?.[i]||style.solid));});
    indices.push(base,base+1,base+2,base,base+2,base+3);
  };
  const box=(id,x0,x1,y0,y1,z0,z1,color,solid=true)=>{
    face([[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]],color);
    face([[x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1]],color);
    face([[x0,y0,z1],[x0,y0,z0],[x0,y1,z0],[x0,y1,z1]],color);
    face([[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0]],color);
    face([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],color);
    face([[x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0]],color);
    if(solid){const ring=[[x0,0,z0],[x1,0,z0],[x1,0,z1],[x0,0,z1],[x0,0,z0]].map(p=>{const q=point(p);return[q[0],q[2]];});colliders.push({id:seed.id+':'+id,rings:[ring],minHeight:y0,height:y1,noDoor:true});}
  };
  const w=seed.width/2,d=seed.depth/2,j=seed.jambWidth,recess=d-seed.windowRecess;
  box('rear',-w,w,0,seed.bodyHeight,-d,recess,'#d8d5c7');
  box('counter',-w,w,0,seed.sill,recess,d,'#d8d5c7');
  box('left-jamb',-w,-w+j,seed.sill,seed.windowTop,recess,d,'#d8d5c7');
  box('right-jamb',w-j,w,seed.sill,seed.windowTop,recess,d,'#d8d5c7');
  box('lintel',-w,w,seed.windowTop,seed.bodyHeight,recess,d,'#d8d5c7');
  // A dark, closed recessed window, not a doorway into invented rooms.
  box('window',-w+j,w-j,seed.sill,seed.windowTop,recess,recess+.015,'#424d4b');
  box('window-divider',-.018,.018,seed.sill,seed.windowTop,recess+.015,recess+.035,'#aaa79b',false);
  box('base',-w-.04,w+.04,0,.10,-d-.04,d+.04,'#50745f');
  box('yellow-stripe',-w-.012,w+.012,.10,.17,-d-.012,d+.012,'#b7a465',false);
  box('canopy',-seed.canopyWidth/2,seed.canopyWidth/2,seed.bodyHeight,seed.bodyHeight+seed.canopyThickness,-seed.canopyDepth/2,seed.canopyDepth/2,'#d8d5c7');
  // The side visible in the western panorama is closed. Original panel seams
  // communicate the shutter; source logos/pixels are not redistributed.
  // +x is the south-west side for this native heading; the opposite side is
  // behind the planted rail. Do not mirror the observed shutter across it.
  const side=w+.012;
  face([[side,.38,-.56],[side,.38,.42],[side,1.79,.42],[side,1.79,-.56]],'#aaa79b');
  for(const z of [-.32,-.08,.16])face([[side+.002,.40,z],[side+.002,.40,z+.012],[side+.002,1.77,z+.012],[side+.002,1.77,z]],'#737c79');
  const [u,v,U,V]=style.boothSign,y0=seed.bodyHeight+.015,y1=seed.bodyHeight+seed.canopyThickness-.015,z=seed.canopyDepth/2+.002;
  face([[-seed.canopyWidth/2,y0,z],[seed.canopyWidth/2,y0,z],[seed.canopyWidth/2,y1,z],[-seed.canopyWidth/2,y1,z]],'#ffffff',[[U,v],[u,v],[u,V],[U,V]]);
  return {...seed,geometry:{positions,colors,uv,indices},colliders,publicAdmission:false};
}

export function prepareCivicFence(seed){
  const east=(seed.b[0]-seed.a[0])*111320*Math.cos(seed.a[1]*Math.PI/180),north=(seed.b[1]-seed.a[1])*111320,length=Math.hypot(east,north);
  const positions=[],colors=[],uv=[],indices=[],colliders=[];
  const point=([x,y,z])=>{const q=offsetMetres(seed.a,x*east/length-z*north/length,x*north/length+z*east/length);return[q[0],y,q[1]];};
  const face=(points,color)=>{const base=positions.length/3,c=new T.Color(color).toArray();points.forEach(p=>{positions.push(...point(p));colors.push(...c);uv.push(...style.solid);});indices.push(base,base+1,base+2,base,base+2,base+3);};
  const box=(x0,x1,y0,y1,z0,z1,color)=>{
    face([[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]],color);face([[x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1]],color);
    face([[x0,y0,z1],[x0,y0,z0],[x0,y1,z0],[x0,y1,z1]],color);face([[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0]],color);face([[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],color);
    const ring=[[x0,0,z0],[x1,0,z0],[x1,0,z1],[x0,0,z1],[x0,0,z0]].map(p=>{const q=point(p);return[q[0],q[2]];});
    colliders.push({id:seed.id+':'+colliders.length,rings:[ring],minHeight:y0,height:y1,noDoor:true});
  };
  box(0,length,0,seed.plinthHeight,-seed.width/2,seed.width/2,'#d8d5c7');
  // Closely spaced bars are impenetrable to a human capsule. One narrow solid
  // envelope replaces hundreds of collision candidates without closing a gate.
  for(const y of [seed.plinthHeight+.10,seed.height-.15])face([[0,y,0],[length,y,0],[length,y+.035,0],[0,y+.035,0]],'#50745f');
  const bars=Math.ceil(length/seed.barSpacing);
  for(let i=0;i<=bars;i++){const x=length*i/bars,w=.025;face([[x-w,seed.plinthHeight,0],[x+w,seed.plinthHeight,0],[x+w,seed.height,0],[x-w,seed.height,0]],'#50745f');}
  const ring=[[0,0,-.026],[length,0,-.026],[length,0,.026],[0,0,.026],[0,0,-.026]].map(p=>{const q=point(p);return[q[0],q[2]];});
  colliders.push({id:seed.id+':bars',rings:[ring],minHeight:seed.plinthHeight,height:seed.height,noDoor:true});
  const posts=Math.ceil(length/seed.postSpacing);
  for(let i=0;i<=posts;i++){const x=length*i/posts,w=seed.postWidth/2;box(x-w,x+w,0,seed.height+.12,-w,w,'#d8d5c7');}
  return {...seed,length,geometry:{positions,colors,uv,indices},colliders,remainingExtentVerified:false};
}
