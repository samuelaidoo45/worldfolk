import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Offline parking paint on already-clipped court polygons. Complete estimated
// bays must fit the retained ground: never paint half a stall across a native
// building or service lane. Coordinates are [longitude, height, latitude].
export function prepareCivicCourtMarkings(seed, surfaces){
  const origin=seed.rings[0][0],sx=111320*Math.cos(origin[1]*Math.PI/180),sy=111320;
  const local=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*sy];
  const geographic=p=>[origin[0]+p[0]/sx,origin[1]+p[1]/sy];
  const ground=surfaces.map(s=>s.rings.map(r=>r.map(local)));
  const area=polys=>polys.reduce((sum,rings)=>sum+rings.reduce((total,r,i)=>total+(i?-1:1)*Math.abs(r.slice(1).reduce((a,p,j)=>a+r[j][0]*p[1]-p[0]*r[j][1],0))/2,0),0);
  const bays=[],held=[],lines=[];
  const strip=(a,b,width)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),x=-dy/length*width/2,y=dx/length*width/2;
    return [[a[0]+x,a[1]+y],[b[0]+x,b[1]+y],[b[0]-x,b[1]-y],[a[0]-x,a[1]-y],[a[0]+x,a[1]+y]];
  };
  for(const row of seed.rows){
    const a=local(row.a),b=local(row.b),dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
    if(length<1||!Number.isInteger(row.bayCount)||row.bayCount<1||row.bayCount>40||row.depth<2)throw Error('Invalid court row: '+row.id);
    const u=[dx/length,dy/length],n=[u[1]*row.side,-u[0]*row.side],width=length/row.bayCount;
    const point=(x,y)=>[a[0]+u[0]*x+n[0]*y,a[1]+u[1]*x+n[1]*y];
    for(let i=0;i<row.bayCount;i++){
      const x=i*width,ring=[point(x,0),point(x+width,0),point(x+width,row.depth),point(x,row.depth),point(x,0)];
      // The small margin also keeps the complete paint width off masked edges.
      const margin=row.lineWidth,guard=[point(x-margin,-margin),point(x+width+margin,-margin),point(x+width+margin,row.depth+margin),point(x-margin,row.depth+margin),point(x-margin,-margin)];
      const id=row.id+':'+i;
      if(area(pc.difference([guard],...ground))>.001){held.push({id,reason:'complete-bay-does-not-fit-native-clipped-ground'});continue;}
      bays.push({id,width,depth:row.depth,rings:[ring.map(geographic)]});
      // Three sides of the observed parking row, shared dividers unioned below.
      for(const [a,b] of [[point(x,0),point(x,row.depth)],[point(x+width,0),point(x+width,row.depth)],[point(x,0),point(x+width,0)]])lines.push([strip(a,b,row.lineWidth)]);
    }
  }
  const polygons=lines.length?pc.union(...lines):[],positions=[],colors=[],uv=[],indices=[],colour=new T.Color('#d7d1b9').toArray();
  for(const rings of polygons){
    const shape=new T.Shape(rings[0].slice(0,-1).map(p=>new T.Vector2(...p)));
    for(const hole of rings.slice(1))shape.holes.push(new T.Path(hole.slice(0,-1).map(p=>new T.Vector2(...p))));
    const geometry=new T.ShapeGeometry(shape),p=geometry.attributes.position,base=positions.length/3;
    for(let i=0;i<p.count;i++){const q=geographic([p.getX(i),p.getY(i)]);positions.push(q[0],.043,q[1]);colors.push(...colour);uv.push(...style.solid);}
    indices.push(...Array.from(geometry.index.array,i=>i+base));geometry.dispose();
  }
  return {id:seed.id,referenceId:seed.referenceId,publicAdmissionVerified:false,dimensionsEstimated:true,bays,held,paintRings:polygons.map(rs=>rs.map(r=>r.map(geographic))),geometry:{positions,colors,uv,indices}};
}
