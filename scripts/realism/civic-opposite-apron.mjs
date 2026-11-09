import pc from 'polygon-clipping';
import {offsetMetres} from '../../public/game/motion.js';
import {prepareCivicPavement} from './civic-frontage-geometry.mjs';

const fail=message=>{throw Error('Finance office apron: '+message)};
const label=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,100}$/.test(id);

// Selected visible concrete only. Whole conflicting pieces are held; no new
// continuous pavement, entrance, hidden channel, soil/grass extent or excavation.
export function prepareOppositeApron(seed,boundary,obstacles,earlierSurfaces=[]){
  if(!boundary||seed.sourceId!==boundary.sourceId||seed.referenceId!==boundary.referenceId||
    !label(seed.id)||seed.currentAppearanceVerified!==false||seed.publicAdmissionVerified!==false||
    !Number.isInteger(seed.maxVertices)||seed.maxVertices<1||seed.maxVertices>160||
    !Array.isArray(seed.pieces)||!seed.pieces.length||seed.pieces.length>6)
    fail('bounded source-bound historical pieces required');
  const dx=(boundary.b[0]-boundary.a[0])*111320*Math.cos(boundary.a[1]*Math.PI/180),dy=(boundary.b[1]-boundary.a[1])*111320,L=Math.hypot(dx,dy);
  const axis=[dx/L,dy/L],normal=[-axis[1],axis[0]],surfaces=[],walks=[],held=[],ids=new Set();let area=0,vertices=0;
  const at=([u,v])=>offsetMetres(boundary.a,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
  const exclusions=[...obstacles,...boundary.colliders.map(c=>c.rings),...earlierSurfaces.map(s=>s.rings)];
  for(const piece of seed.pieces){
    const ring=piece.localRing;
    if(!label(piece.id)||ids.has(piece.id)||!Number.isFinite(piece.height)||piece.height<.025||piece.height>.18||
      !Array.isArray(ring)||ring.length<4||ring.length>12||
      ring.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<0||p[0]>L||p[1]<.18||p[1]>1.4)||
      ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1])fail('invalid selected slab');
    ids.add(piece.id);
    const squareMetres=Math.abs(ring.slice(1).reduce((n,p,i)=>n+ring[i][0]*p[1]-p[0]*ring[i][1],0))/2;
    if(squareMetres<.2||squareMetres>8||typeof piece.colour!=='string'||!/^#[0-9a-f]{6}$/i.test(piece.colour))fail('invalid slab area/colour');
    const rings=[ring.map(at)],id=seed.id+'-'+piece.id;
    if([...exclusions,...surfaces.map(s=>s.rings)].some(mask=>pc.intersection(rings,mask).length)){
      held.push({id,rings,reason:'whole-selected-piece-conflicts-with-retained-geometry'});continue;
    }
    const surface={id,zone:boundary.zone,sourceId:seed.sourceId,kind:'paving',rings,color:piece.colour,floorHeight:piece.height,referenceId:seed.referenceId,dimensionsEstimated:true,currentAppearanceVerified:false};
    const walk=prepareCivicPavement(surface,{a:boundary.a,b:boundary.b,pavingPattern:'plain',colour:piece.colour,name:'Estimated Finance Drive concrete slab'},piece.height,seed.referenceId);
    vertices+=walk.geometry.positions.length/3;if(vertices>seed.maxVertices)fail('declared geometry allowance exceeded');
    surfaces.push(surface);walks.push(walk);area+=squareMetres;
  }
  return {...seed,surfaces,walks,held,surfaceIds:surfaces.map(s=>s.id),rawVertices:vertices,retainedAreaM2:Number(area.toFixed(6)),noDrainInvertOrNetworkInferred:true};
}
