import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Historical gate fragments. Hold a whole conflicting leaf/post; never move a
// native service lane or silently close it from an old photograph.
export function prepareCivicBarGate(seed,obstacles) {
  const geometry={positions:[],colors:[],uv:[],indices:[]},mediumGeometry={positions:[],colors:[],uv:[],indices:[]},colliders=[],heldParts=[];
  const face=(g,points,colour)=>{
    const start=g.positions.length/3,c=new T.Color(colour).toArray();
    for(const p of points){g.positions.push(...p);g.colors.push(...c);g.uv.push(...style.solid);}
    g.indices.push(start,start+1,start+2,start,start+2,start+3);
  };
  const frame=(a,b)=>{
    const dx=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);
    return {L,at:(x,y,z)=>{const p=offsetMetres(a,(dx*x-dy*z)/L,(dy*x+dx*z)/L);return[p[0],y,p[1]];}};
  };
  const box=(g,f,x0,x1,y0,y1,width,colour)=>{
    const z0=-width/2,z1=width/2;
    for(const ps of [
      [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]],[[x1,y0,z1],[x0,y0,z1],[x0,y1,z1],[x1,y1,z1]],
      [[x0,y0,z1],[x0,y0,z0],[x0,y1,z0],[x0,y1,z1]],[[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0]],
      [[x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]],[[x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[x0,y0,z0]]
    ])face(g,ps.map(p=>f.at(...p)),colour);
  };
  const ring=(f,x0,x1,w)=>[[x0,0,-w/2],[x1,0,-w/2],[x1,0,w/2],[x0,0,w/2],[x0,0,-w/2]].map(p=>{const q=f.at(...p);return[q[0],q[2]];});
  const accept=(id,rings,bottom,top)=>{
    if(obstacles.some(p=>p.rings
      ? (p.minHeight??0)<top&&p.height>bottom&&pc.intersection(rings,p.rings).length
      : pc.intersection(rings,p).length)){heldParts.push({id,rings,reason:'native-road-building-or-retained-solid-intersection'});return false;}
    colliders.push({id:seed.id+':'+id,rings,minHeight:bottom,height:top,noDoor:true});return true;
  };
  for(const [i,p]of seed.posts.entries()){
    const f=frame(p,offsetMetres(p,1,0)),w=seed.postWidth/2;
    if(accept('post:'+i,[ring(f,-w,w,seed.postWidth)],0,seed.postHeight))for(const g of[geometry,mediumGeometry])box(g,f,-w,w,0,seed.postHeight,seed.postWidth,seed.postColour);
  }
  for(const leaf of seed.leaves){
    const f=frame(leaf.a,leaf.b);
    if(!accept(leaf.id,[ring(f,0,f.L,seed.depth)],seed.bottom,seed.height))continue;
    for(const g of[geometry,mediumGeometry]){
      for(const y of[seed.bottom,seed.height-.05])box(g,f,0,f.L,y,y+.05,seed.depth,seed.colour);
      const n=Math.ceil(f.L/(g===geometry ? .17 : .45));
      for(let i=0;i<=n;i++)box(g,f,i*f.L/n-.012,i*f.L/n+.012,seed.bottom,seed.height,seed.depth,seed.colour);
    }
  }
  return {...seed,geometry,mediumGeometry,colliders,heldParts,publicAdmissionVerified:false};
}
