import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
import {prepareCivicFeatherPalm} from './civic-feather-palm.mjs';
import {prepareCivicBranchTree} from './civic-branch-tree.mjs';

const empty=()=>({positions:[],indices:[],colors:[],uv:[],normalOverrides:[]});
function append(to,from,colour){
  const start=to.positions.length/3,c=colour&&new T.Color(colour).toArray();
  to.positions.push(...from.positions);to.indices.push(...from.indices.map(i=>i+start));
  to.colors.push(...(from.colors||Array.from({length:from.positions.length/3},()=>c).flat()));
  to.uv.push(...(from.uv||Array.from({length:from.positions.length/3},()=>style.solid).flat()));
  for(const patch of from.normalOverrides||[])to.normalOverrides.push({...patch,vertexStart:patch.vertexStart+start});
}
// Only two observed street trees. No inferred row, grass rectangle, species
// certification or private-compound landscaping is introduced by this batch.
export function prepareFinanceBoundaryNature(seed,wall){
  if(seed.id!=='finance-boundary-nature'||seed.zone!=='finance'||seed.referenceId!=='finance-wall-trees-2016'
    ||wall.ownerSourceId!==16546541||!Array.isArray(seed.shade.branches)||seed.shade.branches.length>8
    ||!Array.isArray(seed.shade.crowns)||seed.shade.crowns.length>3)throw Error('Boundary nature requires its observed compound source');
  const place=tree=>{
    const[u,v]=tree.localPosition;
    if(!Number.isFinite(u)||!Number.isFinite(v)||u<18||u>27||v<.5||v>.8)throw Error('Tree root lies outside selected street strip');
    return {...tree,zone:seed.zone,referenceId:seed.referenceId,position:offsetMetres(wall.a,wall.axis[0]*u+wall.normal[0]*v,wall.axis[1]*u+wall.normal[1]*v)};
  };
  const palm=prepareCivicFeatherPalm(place(seed.palm)),shade=prepareCivicBranchTree(place(seed.shade));
  const geometry=empty(),mediumGeometry=empty();append(geometry,palm.geometry);append(geometry,shade.geometry);append(geometry,shade.groups.wood,'#71604d');
  append(mediumGeometry,palm.mediumGeometry);append(mediumGeometry,shade.mediumGroups.wood,'#71604d');append(mediumGeometry,shade.mediumGroups.leaf,'#5c6d48');
  const colliders=[...palm.colliders,...shade.colliders].map(c=>c.minHeight<.245?{...c,walkerRecoveryNormal:[...wall.normal]}:c),groundExclusions=colliders.filter(c=>c.minHeight<.245);
  let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity,maxHeight=0;
  for(const g of [geometry,mediumGeometry])for(let i=0;i<g.positions.length;i+=3){west=Math.min(west,g.positions[i]);east=Math.max(east,g.positions[i]);south=Math.min(south,g.positions[i+2]);north=Math.max(north,g.positions[i+2]);maxHeight=Math.max(maxHeight,g.positions[i+1]);}
  if(geometry.positions.length/3>2200||mediumGeometry.positions.length/3>1300||maxHeight>25)throw Error('Boundary nature exceeds bounded source batch');
  return {...seed,palm:{...seed.palm,position:palm.position,profile:palm.profile},shade:{...seed.shade,position:shade.position},geometry,mediumGeometry,colliders,groundExclusions,
    bounds:[west,south,east,north],maxHeight,dimensionsEstimated:true,currentAppearanceVerified:false,publicAdmissionVerified:false};
}
