import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Original storage tank and support tower. All construction/collider preparation
// happens offline. Local x follows the native frontage; z points out from it.
export function prepareCivicWaterTower(seed){
  const point=([x,y,z])=>{const p=offsetMetres(seed.position,seed.axis[0]*x+seed.normal[0]*z,seed.axis[1]*x+seed.normal[1]*z);return [p[0],y,p[1]];};
  const deckTop=seed.frameHeight+seed.deckThickness,height=deckTop+seed.tankHeight;
  const hull=points=>{
    const ps=[...new Map(points.map(([x,,z])=>[x+','+z,[x,z]])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const half=values=>{const out=[];for(const p of values){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out;};
    const ring=[...half(ps).slice(0,-1),...half([...ps].reverse()).slice(0,-1)];return [...ring,ring[0]].map(([x,z])=>{const p=point([x,0,z]);return [p[0],p[2]];});
  };
  const box=(w,h,d,x,y,z)=>{const g=new T.BoxGeometry(w,h,d);g.translate(x,y,z);return g;};
  const beam=(a,b,width)=>{
    const from=new T.Vector3(...a),to=new T.Vector3(...b),delta=to.clone().sub(from);
    const g=new T.BoxGeometry(width,delta.length(),width);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));g.translate(...from.add(to).multiplyScalar(.5).toArray());return g;
  };
  const build=medium=>{
    const positions=[],colors=[],uv=[],indices=[],colliders=[];
    const obstacle=(id,points)=>colliders.push({id:seed.id+':'+id,rings:[hull(points)],minHeight:Math.max(0,Math.min(...points.map(p=>p[1]))),height:Math.max(...points.map(p=>p[1])),noDoor:true});
    const vertices=g=>{const p=g.attributes.position;return Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]);};
    const append=(id,g,color,solid=true)=>{
      const points=vertices(g),base=positions.length/3,c=new T.Color(color).toArray();
      for(const p of points){positions.push(...point(p));colors.push(...c);uv.push(...style.solid);}
      indices.push(...Array.from(g.index.array,i=>i+base));if(solid)obstacle(id,points);g.dispose();
    };
    for(const x of [-seed.frameWidth/2,seed.frameWidth/2])for(const z of [-seed.frameDepth/2,seed.frameDepth/2]){
      const id=(x<0?'left':'right')+'-'+(z<0?'back':'front');
      append('foot-'+id,box(seed.footWidth,seed.footHeight,seed.footWidth,x,seed.footHeight/2,z),'#737c79');
      append('leg-'+id,box(seed.postWidth,seed.frameHeight,seed.postWidth,x,seed.frameHeight/2,z),'#737c79');
    }
    for(const [i,y] of seed.railHeights.entries()){
      for(const side of [-1,1]){
        append('band-x-'+i+'-'+side,box(seed.frameWidth,seed.railWidth,seed.railWidth,0,y,side*seed.frameDepth/2),'#737c79');
        append('band-z-'+i+'-'+side,box(seed.railWidth,seed.railWidth,seed.frameDepth,side*seed.frameWidth/2,y,0),'#737c79');
      }
    }
    // Segment only collision along the inclined members, rather than enclosing
    // the complete tower in an invisible solid box. The front remains open.
    for(const side of [-1,1]){
      const a=[-side*seed.frameWidth/2,.4,-seed.frameDepth/2],b=[side*seed.frameWidth/2,seed.frameHeight,-seed.frameDepth/2];
      append('brace-'+side,beam(a,b,seed.braceWidth),'#737c79',false);
      for(let i=0;i<8;i++){
        const at=t=>a.map((v,k)=>v+(b[k]-v)*t),g=beam(at(i/8),at((i+1)/8),seed.braceWidth);
        obstacle('brace-'+side+'-'+i,vertices(g));g.dispose();
      }
    }
    append('deck',box(seed.deckWidth,seed.deckThickness,seed.deckDepth,0,seed.frameHeight+seed.deckThickness/2,0),'#737c79');
    const radius=seed.tankRadius,H=seed.tankHeight,profile=[[0,0],[radius*.9,0],[radius,.06]];
    if(!medium)for(let i=0;i<6;i++){const y=.2+i*.18;profile.push([radius,y-.025],[radius+.025,y],[radius,y+.025]);}
    profile.push([radius,H-.18],[radius*.74,H-.10],[radius*.74,H],[0,H]);
    const tank=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),medium?6:12);tank.translate(0,deckTop,0);
    append('tank',tank,'#262b28',false);
    const collisionRadius=radius+(medium?0:.025),ring=Array.from({length:13},(_,i)=>{const a=i*Math.PI/6,p=point([Math.sin(a)*collisionRadius,0,Math.cos(a)*collisionRadius]);return [p[0],p[2]];});
    colliders.push({id:seed.id+':tank',rings:[ring],minHeight:deckTop,height,noDoor:true});
    return {geometry:{positions,colors,uv,indices},colliders};
  };
  const near=build(false),medium=build(true);
  return {...seed,height,deckTop,geometry:near.geometry,mediumGeometry:medium.geometry,colliders:near.colliders};
}
