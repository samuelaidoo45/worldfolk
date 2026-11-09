import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {prepareCivicPavement} from './civic-frontage-geometry.mjs';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

const empty = () => ({positions:[],colors:[],uv:[],indices:[]});
const validId = value => typeof value==='string'&&/^[a-z0-9][a-z0-9-]{0,100}$/.test(value);
const colour = value => typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
const finitePositive = (value,label) => {
  if(!Number.isFinite(value)||value<=0)throw Error('Western environment invalid '+label);
  return value;
};
const squareMetres = polygons => polygons.reduce((sum,rings)=>sum+rings.reduce((n,r,i)=>{
  const o=r[0];return n+(i?-1:1)*Math.abs(r.slice(1).reduce((s,p,j)=>s+(r[j][0]-o[0])*(p[1]-o[1])-(p[0]-o[0])*(r[j][1]-o[1]),0)/2);
},0),0)*111320*111320*Math.cos(polygons[0]?.[0]?.[0]?.[1]*Math.PI/180||0);
function validateRings(rings) {
  if(!Array.isArray(rings)||!rings.length||rings.length>32)throw Error('Western environment invalid polygon rings');
  for(const r of rings){
    if(!Array.isArray(r)||r.length<4||r.length>2000||r.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))throw Error('Western environment invalid polygon ring');
    if(r[0][0]!==r.at(-1)[0]||r[0][1]!==r.at(-1)[1])throw Error('Western environment polygon is not closed');
  }
}
function bounds(rings) {
  const ps=rings.flat();return[Math.min(...ps.map(p=>p[0])),Math.min(...ps.map(p=>p[1])),Math.max(...ps.map(p=>p[0])),Math.max(...ps.map(p=>p[1]))];
}
const intersectsBounds = (a,b) => a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];

// Source-bound roadside wall, separate chain-link and selected ground only.
// This prepares immutable geometry/shared floors offline; it does not create a
// gate, tree, tank, private admission, drainage network or current-condition proof.
export function prepareFinanceWesternEnvironment(seed, obstacles, earlierSurfaces) {
  if(!validId(seed.id)||!validId(seed.zone)||!validId(seed.referenceId))throw Error('Western environment needs stable source IDs');
  for(const p of[seed.a,seed.b])if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>=85)throw Error('Western environment invalid frame');
  const dx=(seed.b[0]-seed.a[0])*111320*Math.cos(seed.a[1]*Math.PI/180),dy=(seed.b[1]-seed.a[1])*111320;
  const length=finitePositive(Math.hypot(dx,dy),'frame length'),axis=[dx/length,dy/length];
  if(length>100)throw Error('Western environment selected run exceeds100m');
  if(!Array.isArray(seed.normal)||seed.normal.length!==2||!seed.normal.every(Number.isFinite)
    ||Math.abs(Math.hypot(...seed.normal)-1)>.005||Math.abs(seed.normal[0]*axis[0]+seed.normal[1]*axis[1])>.005)throw Error('Western environment needs explicit unit perpendicular normal');
  const normal=[...seed.normal],wall=seed.whiteWall,chain=seed.chain;
  for(const[key,object]of[['wall',wall],['chain',chain]])if(!object||!colour(object.colour))throw Error('Western environment '+key+' needs explicit RGB colour');
  for(const[key,value]of Object.entries({wallWidth:wall.width,wallHeight:wall.height,chainOutset:chain.outset,chainPostWidth:chain.postWidth,chainHeight:chain.height,chainSpacing:chain.spacing}))finitePositive(value,key);
  if(wall.width>.5||wall.height>3||chain.postWidth>.3||chain.height>2.5||chain.outset>10||chain.spacing<.5||chain.spacing>5)throw Error('Western environment boundary dimensions exceed small bounded scope');
  const bayCount=Math.ceil(length/chain.spacing);
  if(bayCount>40)throw Error('Western environment too many selected boundary bays');
  if(!Array.isArray(seed.ground)||!seed.ground.length||seed.ground.length>8)throw Error('Western environment needs bounded ground list');
  if(!Array.isArray(obstacles)||!Array.isArray(earlierSurfaces))throw Error('Western environment needs retained exclusion lists');

  const geometry=empty(),mediumGeometry=empty(),colliders=[],surfaces=[],walks=[],heldParts=[],parts=[],alphaRanges=[];
  const at=(u,v)=>offsetMetres(seed.a,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
  const point=(u,y,v)=>{const p=at(u,v);return[p[0],y,p[1]];};
  const rect=(u0,u1,v0,v1)=>[[u0,v0],[u1,v0],[u1,v1],[u0,v1],[u0,v0]].map(p=>at(...p));
  const exclusions=[];
  const addExclusion=(value,kind,id)=>{
    const rings=value.rings||value;validateRings(rings);exclusions.push({id:value.id||id,kind,rings,bounds:bounds(rings)});
  };
  obstacles.forEach((o,i)=>addExclusion(o,'native-or-retained-solid','obstacle-'+i));
  earlierSurfaces.forEach((s,i)=>addExclusion(s,'earlier-surface','surface-'+i));
  function quad(g,coords,tint,region=style.solid) {
    const start=g.positions.length/3,c=new T.Color(tint).toArray();
    const uv=region.length===4?[[region[0],region[1]],[region[2],region[1]],[region[2],region[3]],[region[0],region[3]]]:Array(4).fill(region);
    for(const[i,p]of coords.entries()){g.positions.push(...point(...p));g.colors.push(...c);g.uv.push(...uv[i]);}
    g.indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function box(g,u0,u1,v0,v1,base,top,tint) {
    quad(g,[[u0,base,v0],[u1,base,v0],[u1,top,v0],[u0,top,v0]],tint);
    quad(g,[[u1,base,v1],[u0,base,v1],[u0,top,v1],[u1,top,v1]],tint);
    quad(g,[[u0,base,v1],[u0,base,v0],[u0,top,v0],[u0,top,v1]],tint);
    quad(g,[[u1,base,v0],[u1,base,v1],[u1,top,v1],[u1,top,v0]],tint);
    quad(g,[[u0,top,v0],[u1,top,v0],[u1,top,v1],[u0,top,v1]],tint);
  }
  const retainCollider=(id,rings,top,kind)=>{
    const c={id,rings,minHeight:0,height:top,noDoor:true};colliders.push(c);parts.push({id,kind,rings,height:top});addExclusion(c,'new-boundary',id);
  };
  const hold=(id,kind,rings,cut)=>heldParts.push({id,kind,rings,reason:'whole-boundary-bay-conflicts-with-'+cut.kind,exclusionId:cut.id,referenceId:seed.referenceId});
  // Boundaries only test the pre-existing exclusions. Adding a neighboring wall
  // bay cannot manufacture a conflict from a shared endpoint or duplicate post.
  const initialExclusions=exclusions.length;
  const boundaryConflict=rings=>{
    const b=bounds(rings);return exclusions.slice(0,initialExclusions).find(e=>intersectsBounds(b,e.bounds)&&squareMetres(pc.intersection(rings,e.rings))>1e-6);
  };
  const postNodes=new Set(),bayLength=length/bayCount;
  const region=style.westernChain||[896.5/style.width,24.5/style.height,919.5/style.width,31.5/style.height];
  for(let i=0;i<bayCount;i++){
    const u0=i*bayLength,u1=(i+1)*bayLength,wallRings=[rect(u0,u1,-wall.width/2,wall.width/2)],wallId=seed.id+'-white-wall-'+i;
    const wallCut=boundaryConflict(wallRings);
    if(wallCut)hold(wallId,'white-wall',wallRings,wallCut);
    else{
      for(const g of[geometry,mediumGeometry])box(g,u0,u1,-wall.width/2,wall.width/2,0,wall.height,wall.colour);
      retainCollider(wallId,wallRings,wall.height,'white-wall');
    }
    const chainRings=[rect(u0,u1,chain.outset-.0125,chain.outset+.0125)],chainId=seed.id+'-chain-bay-'+i;
    const endpointRings=[u0,u1].map(u=>[rect(u-chain.postWidth/2,u+chain.postWidth/2,chain.outset-chain.postWidth/2,chain.outset+chain.postWidth/2)]);
    const chainCut=boundaryConflict(chainRings)||endpointRings.map(boundaryConflict).find(Boolean);
    if(chainCut){hold(chainId,'chain-link',chainRings,chainCut);continue;}
    postNodes.add(i);postNodes.add(i+1);
    // Fine estimated wire spacing relative to the concrete post width in the
    // source. Keep the original atlas and existing hard geometry allowance.
    const columns=Math.ceil(bayLength/.75),rows=Math.ceil(chain.height/.25),start=geometry.positions.length/3;
    for(let c=0;c<columns;c++)for(let r=0;r<rows;r++){
      const lo=u0+bayLength*c/columns,hi=u0+bayLength*(c+1)/columns,bottom=chain.height*r/rows,top=chain.height*(r+1)/rows;
      quad(geometry,[[lo,bottom,chain.outset],[hi,bottom,chain.outset],[hi,top,chain.outset],[lo,top,chain.outset]],chain.colour,region);
    }
    alphaRanges.push({id:chainId,vertexStart:start,vertexEnd:geometry.positions.length/3});
    // Distant assets strip textures: retain actual thin rails/posts, never an
    // opaque rectangle in place of the alpha mesh. No separate material/draw.
    for(const g of[geometry,mediumGeometry])for(const y of[.10,chain.height-.10]){
      quad(g,[[u0,y-.012,chain.outset],[u1,y-.012,chain.outset],[u1,y+.012,chain.outset],[u0,y+.012,chain.outset]],chain.colour);
    }
    retainCollider(chainId,chainRings,chain.height,'chain-link');
  }
  for(const i of [...postNodes].sort((a,b)=>a-b)){
    const u=i*bayLength,w=chain.postWidth/2,rings=[rect(u-w,u+w,chain.outset-w,chain.outset+w)],id=seed.id+'-chain-post-'+i;
    for(const g of[geometry,mediumGeometry])box(g,u-w,u+w,chain.outset-w,chain.outset+w,0,chain.height,chain.colour);
    retainCollider(id,rings,chain.height,'chain-post');
  }

  const seen=new Set();
  for(const g of seed.ground){
    if(!validId(g.id)||seen.has(g.id))throw Error('Western environment duplicate/invalid ground ID');seen.add(g.id);
    if(!['earth','paving','planting'].includes(g.kind)||!colour(g.colour)||!Number.isFinite(g.inner)||!Number.isFinite(g.outer)||g.inner<0||g.outer<=g.inner||g.outer>12)throw Error('Western environment invalid ground strip');
    if(!Number.isFinite(g.height)||g.height<=0||g.height>.245)throw Error('Western environment ground height must be positive/reachable');
    const from=g.startMetres??0,to=g.endMetres??length;
    if(!Number.isFinite(from)||!Number.isFinite(to)||from<0||to>length||to<=from)throw Error('Western environment ground exceeds selected source run');
    const pattern=g.pavingPattern||(g.kind==='planting'?'planting':g.kind==='paving'?'block':'plain');
    if(!['plain','block','planting'].includes(pattern))throw Error('Western environment unsupported ground pattern');
    let pieces=[[rect(from,to,g.inner,g.outer)]];
    // One obstacle at a time avoids overlapping-rail sweep degeneracies and
    // retains exact holes. Earlier new pieces win even if their heights differ.
    for(const cut of exclusions){
      const next=[];
      for(const rings of pieces){
        if(!intersectsBounds(bounds(rings),cut.bounds)){next.push(rings);continue;}
        const removed=pc.intersection(rings,cut.rings);
        if(squareMetres(removed)>0){heldParts.push({id:seed.id+'-'+g.id+'-excluded-'+heldParts.length,kind:g.kind,rings:removed,reason:'ground-clipped-against-'+cut.kind,exclusionId:cut.id,referenceId:seed.referenceId});next.push(...pc.difference(rings,cut.rings));}
        else next.push(rings);
      }
      pieces=next;if(!pieces.length)break;
    }
    for(const[i,rings]of pieces.entries()){
      const id=seed.id+'-'+g.id+'-'+i;
      if(squareMetres([rings])<.01){heldParts.push({id,kind:g.kind,rings,reason:'tiny-ground-remnant-below0.01m2',referenceId:seed.referenceId});continue;}
      const surface={id,zone:seed.zone,kind:g.kind,rings,floorHeight:g.height,color:g.colour,referenceId:seed.referenceId,dimensionsEstimated:true};
      const walk=prepareCivicPavement(surface,{a:seed.a,b:seed.b,pavingPattern:pattern,colour:g.colour,name:'Historical western roadside '+g.kind},g.height,seed.referenceId);
      // Authored/packed medium keeps physical topology but no near texture.
      walk.mediumGeometry={...walk.geometry,uv:Array(walk.geometry.positions.length/3).fill(style.solid).flat()};
      surfaces.push(surface);walks.push(walk);addExclusion(surface,'earlier-new-ground',id);
    }
  }
  const groundVertices=walks.reduce((n,w)=>n+w.geometry.positions.length/3,0);
  const counts={nearVertices:geometry.positions.length/3,mediumVertices:mediumGeometry.positions.length/3,groundVertices,totalNearVertices:geometry.positions.length/3+groundVertices,totalMediumVertices:mediumGeometry.positions.length/3+groundVertices,wallBays:parts.filter(p=>p.kind==='white-wall').length,chainBays:parts.filter(p=>p.kind==='chain-link').length,chainPosts:postNodes.size,surfaces:surfaces.length,colliders:colliders.length};
  if(counts.nearVertices>1400||counts.mediumVertices>700||counts.totalNearVertices>2200)throw Error('Western environment actual geometry exceeds1400/700boundary or2200combined vertex allowance');
  const retainedRings=[...colliders,...surfaces].flatMap(c=>c.rings);
  return{...seed,length,axis,normal,bounds:retainedRings.length?bounds(retainedRings):null,geometry,mediumGeometry,colliders,surfaces,walks,surfaceIds:surfaces.map(s=>s.id),parts,alphaRanges,counts,heldParts,retainedGroundAreaM2:surfaces.reduce((n,s)=>n+squareMetres([s.rings]),0),dimensionsEstimated:true,currentAppearanceVerified:false,publicAdmissionVerified:false,sourceGaps:[
    'September 2024 street context only; exact selected wall/fence/pavement/soil/grass extents, heights and current condition remain estimated.',
    'White wall and front chain-link are separate boundaries; held conflicts are not verified gates or new private admission.',
    'No barbwire, trees, forecourt tanks, drainage capacity or blanket under-canopy ground is created by this component.',
  ]};
}
