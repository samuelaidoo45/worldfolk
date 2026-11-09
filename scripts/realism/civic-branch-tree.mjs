import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Original bounded shade tree. Local paths use east/up/south metre coordinates;
// source-specific lean and crown lobes are estimates, not a species/tree census.
export function prepareCivicBranchTree(seed) {
  const wood={positions:[],indices:[]}, colliders=[];
  const append=(target,g)=>{
    const start=target.positions.length/3,p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const q=offsetMetres(seed.position,p.getX(i),-p.getZ(i));
      target.positions.push(q[0],p.getY(i),q[1]);
    }
    target.indices.push(...(g.index?[...g.index.array]:Array.from({length:p.count},(_,i)=>i)).map(i=>i+start));
    g.dispose();
  };
  const hull=points=>{
    const ps=[...new Map(points.map(p=>[p.join(','),p])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const half=ps=>{const out=[];for(const p of ps){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}return out;};
    const ring=[...half(ps).slice(0,-1),...half([...ps].reverse()).slice(0,-1)];return [...ring,ring[0]];
  };
  for(const [i,segment]of seed.branches.entries()){
    const a=new T.Vector3(...segment.a),b=new T.Vector3(...segment.b),delta=b.clone().sub(a),length=delta.length();
    if(length<.01||segment.radius<=0||segment.tipRadius<=0)throw Error('Invalid bound tree segment');
    const g=new T.CylinderGeometry(segment.tipRadius,segment.radius,length,6);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));
    g.translate(...a.add(b).multiplyScalar(.5).toArray());
    const p=g.attributes.position,points=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]);
    // Slice the actual convex shaft into short height bands. One projection of
    // an entire leaning branch would falsely block people/gates underneath it.
    const low=Math.min(...points.map(p=>p[1])),high=Math.max(...points.map(p=>p[1]));
    const faces=[...g.index.array],bands=Math.ceil((high-low)/.75);
    for(let band=0;band<bands;band++){
      const bottom=low+(high-low)*band/bands,top=low+(high-low)*(band+1)/bands;
      const cut=points.filter(p=>p[1]>=bottom&&p[1]<=top);
      for(let k=0;k<faces.length;k+=3)for(let e=0;e<3;e++){
        const a=points[faces[k+e]],b=points[faces[k+(e+1)%3]];
        for(const y of[bottom,top])if((a[1]<y&&b[1]>y)||(b[1]<y&&a[1]>y)){
          const t=(y-a[1])/(b[1]-a[1]);cut.push(a.map((v,j)=>v+(b[j]-v)*t));
        }
      }
      const ring=hull(cut.map(([x,,z])=>offsetMetres(seed.position,x,-z)));
      colliders.push({id:'civic-plant:'+seed.id+':branch:'+i+':band:'+band,rings:[ring],minHeight:bottom,height:top,noDoor:true});
    }
    append(wood,g);
  }
  const crown=count=>{
    const geometry={positions:[],indices:[],colors:[],uv:[]},[u,v,U,V]=style.shadeLeaves;
    for(const [lobeIndex,lobe]of seed.crowns.entries())for(let i=0;i<count;i++){
      const theta=i*2.3999632297+lobeIndex*.8,y=1-2*(i+.5)/count,r=Math.sqrt(1-y*y),center=[Math.cos(theta)*r,y,Math.sin(theta)*r].map((n,k)=>lobe.center[k]+n*lobe.scale[k]*.73);
      // Three crossing twig-cluster cards preserve volume from any approach.
      // Static, bounded, no billboard/frame callbacks and no solid crown hull.
      for(let plane=0;plane<3;plane++){
        const a=theta+plane*Math.PI/3,w=(seed.clusterWidth??3.1)+(i%3)*.22,h=(seed.clusterHeight??2.6)+(i%2)*.18,base=geometry.positions.length/3;
        const colour=new T.Color(i%3?'#4c683a':'#607743').toArray();
        for(const [j,[x,z]]of[[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
          const p=offsetMetres(seed.position,center[0]+Math.cos(a)*x*w/2,-center[2]-Math.sin(a)*x*w/2);
          geometry.positions.push(p[0],center[1]+z*h/2,p[1]);geometry.colors.push(...colour);geometry.uv.push(...[[u,v],[U,v],[U,V],[u,V]][j]);
        }
        // The existing street material is DoubleSide; one winding preserves
        // valid lighting normals instead of cancelling front/back normals.
        geometry.indices.push(base,base+1,base+2,base,base+2,base+3);
      }
    }
    return geometry;
  };
  const leaf={positions:[],indices:[]},coarse={positions:[],indices:[],normals:[]};
  // Shipped distant assets are texture-free. Retain three coarse crown lobes
  // there, never opaque billboard rectangles after the LOD strips UVs/maps.
  for(const lobe of seed.crowns){const g=new T.IcosahedronGeometry(1,0);g.scale(...lobe.scale);g.translate(...lobe.center);coarse.normals.push(...g.attributes.normal.array);append(coarse,g);}
  for(const key of ['clusterWidth','clusterHeight'])if(seed[key]!==undefined&&(!Number.isFinite(seed[key])||seed[key]<.5||seed[key]>5))throw Error('Invalid bounded twig-cluster dimensions');
  const clusters=seed.nearClusters??20;if(!Number.isInteger(clusters)||clusters<4||clusters>20)throw Error('Invalid bounded tree cluster count');
  return {...seed,groups:{wood,leaf},mediumGroups:{wood,leaf:coarse},geometry:crown(clusters),mediumGeometry:{positions:[],indices:[],colors:[],uv:[]},colliders};
}
