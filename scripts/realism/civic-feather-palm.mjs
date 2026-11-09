import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

const empty=()=>({positions:[],indices:[],colors:[],uv:[],normalOverrides:[]});

// Original static feather palm. East/up/south metre coordinates are converted
// offline. Flexible blades are porous, non-solid scenery; only the shaft has
// finite collision. No per-frame billboarding, wind callback or new texture.
export function prepareCivicFeatherPalm(seed){
  if(!/^[a-z0-9-]+$/.test(seed.id)||!Array.isArray(seed.position)||seed.position.length!==2||!seed.position.every(Number.isFinite)
    ||Math.abs(seed.position[0])>180||Math.abs(seed.position[1])>=85
    ||!Number.isFinite(seed.shaftHeight)||seed.shaftHeight<5||seed.shaftHeight>20
    ||!Number.isFinite(seed.height)||seed.height<=seed.shaftHeight||seed.height>25
    ||!Number.isFinite(seed.radius)||seed.radius<.15||seed.radius>.5
    ||!Number.isFinite(seed.crownRadius)||seed.crownRadius<2||seed.crownRadius>5
    ||!Number.isFinite(seed.heading)||!Number.isInteger(seed.fronds)||seed.fronds<6||seed.fronds>12)throw Error('Invalid bounded source palm');
  const paint=(g,points,colour,faces,normals)=>{
    const start=g.positions.length/3,c=new T.Color(colour).toArray();
    for(const[x,y,z]of points){const p=offsetMetres(seed.position,x,-z);g.positions.push(p[0],y,p[1]);g.colors.push(...c);g.uv.push(...style.solid);}
    g.indices.push(...faces.map(i=>i+start));
    if(normals)g.normalOverrides.push({vertexStart:start,normals:normals.flat()});
  };
  const geometry=empty(),mediumGeometry=empty(),H=seed.shaftHeight,r=seed.radius;
  const profile=[[0,r],[.35,r*1.05],[1.2,r*.91],[H*.56,r*.75],[H*.81,r*.69],[H,r*.93]];
  const shaft=(g,sides)=>{
    for(let level=1;level<profile.length;level++)for(let i=0;i<sides;i++){
      const [lo,a]=profile[level-1],[hi,b]=profile[level],t=i*Math.PI*2/sides,endAngle=(i+1)*Math.PI*2/sides;
      const colour=level===profile.length-1?'#78815b':'#a1a297';
      const normal=angle=>new T.Vector3(Math.sin(angle),-(b-a)/(hi-lo),Math.cos(angle)).normalize().toArray();
      paint(g,[[Math.sin(t)*a,lo,Math.cos(t)*a],[Math.sin(endAngle)*a,lo,Math.cos(endAngle)*a],
        [Math.sin(endAngle)*b,hi,Math.cos(endAngle)*b],[Math.sin(t)*b,hi,Math.cos(t)*b]],colour,[0,1,2,0,2,3],[normal(t),normal(endAngle),normal(endAngle),normal(t)]);
    }
    for(let i=0;i<sides;i++){
      const a=i*Math.PI*2/sides,b=(i+1)*Math.PI*2/sides,R=profile.at(-1)[1];
      paint(g,[[0,H,0],[Math.sin(a)*R,H,Math.cos(a)*R],[Math.sin(b)*R,H,Math.cos(b)*R]],'#78815b',[0,1,2]);
    }
  };
  const fronds=(g,stations)=>{
    for(let i=0;i<seed.fronds;i++){
      const angle=seed.heading*Math.PI/180+i*Math.PI*2/seed.fronds,up=i%3===0;
      const length=seed.crownRadius*(up?.63:1),root=H-.3+(i%2)*.15;
      const center=t=>[Math.sin(angle)*length*t,root+(seed.height-root)*Math.sin(t*Math.PI*.82)-(up?.2:2.8)*t*t,Math.cos(angle)*length*t];
      const side=[Math.cos(angle),0,-Math.sin(angle)];
      // A narrow connected rachis joins the leaflet pairs to the crown shaft.
      for(let j=0;j<stations;j++){
        const a=center(j/stations),b=center((j+1)/stations),w=.032*(1-j/stations*.8);
        paint(g,[a.map((v,k)=>v-side[k]*w),a.map((v,k)=>v+side[k]*w),b.map((v,k)=>v+side[k]*w*.8),b.map((v,k)=>v-side[k]*w*.8)],'#607148',[0,1,2,0,2,3]);
      }
      const leaflets=stations===9?21:stations;
      for(let j=1;j<=leaflets;j++)for(const sign of [-1,1]){
        const halfWidth=stations===9?.012:.07,t=j/(leaflets+1),a=center(Math.max(.02,t-halfWidth)),b=center(Math.min(1,t+halfWidth)),c=center(Math.min(1,t+.12));
        const reach=(.25+.7*Math.sin(t*Math.PI))*(up?.7:1),tip=c.map((v,k)=>v+side[k]*sign*reach);tip[1]-=.2+.3*t;
        paint(g,[a,b,tip],i%2?'#506637':'#637a43',[0,1,2]);
      }
    }
    // Four brown hanging fronds visible below the live crown; not a solid skirt.
    for(let i=0;i<4;i++){
      const angle=seed.heading*Math.PI/180+i*Math.PI/2,a=[Math.sin(angle)*.12,H-.5,Math.cos(angle)*.12],b=[Math.sin(angle)*.8,H-1.8,Math.cos(angle)*.8],tip=[Math.sin(angle)*1.1,H-4.1,Math.cos(angle)*1.1],side=[Math.cos(angle)*.22,0,-Math.sin(angle)*.22];
      paint(g,[a,b.map((v,k)=>v+side[k]),tip,b.map((v,k)=>v-side[k])],'#81734c',[0,1,2,0,2,3]);
    }
  };
  shaft(geometry,8);fronds(geometry,9);shaft(mediumGeometry,6);fronds(mediumGeometry,4);
  const colliders=[];
  for(let i=1;i<profile.length;i++){
    const[bottom,a]=profile[i-1],[top,b]=profile[i],radius=Math.max(a,b)/Math.cos(Math.PI/8);
    const ring=Array.from({length:9},(_,j)=>offsetMetres(seed.position,Math.sin(j*Math.PI/4)*radius,Math.cos(j*Math.PI/4)*radius));ring[8]=[...ring[0]];
    colliders.push({id:seed.id+'-shaft-'+i,rings:[ring],minHeight:bottom,height:top,noDoor:true});
  }
  if(geometry.positions.length/3>1800||mediumGeometry.positions.length/3>750)throw Error('Source palm exceeds bounded geometry allowance');
  return {...seed,geometry,mediumGeometry,profile,colliders,dimensionsEstimated:true,currentAppearanceVerified:false,flexibleFoliageSolid:false};
}
