import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import pc from 'polygon-clipping';
import {prepareFinanceWesternEnvironment} from './civic-west-environment.mjs';
import {offsetMetres} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {CIVIC_ROADSIDE_SURFACES,CIVIC_FINANCE_WEST_NATURE as nature} from '../../public/game/civic-roadside-map.js';
import {civicRoadsideColliders} from '../../public/game/civic-roadside-data.js';
import {moduleInputs, withProductionLease, atomicJson} from '../city/block-runner.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
export const WEST_ENVIRONMENT_SEED='docs/realism/finance-western-environment.seed.json';
export const WEST_ENVIRONMENT_OUTPUT='.cache/city-finance-west-environment/prepared.json';
const fixtureFile='tests/fixtures/independence-neighbourhood-context.json';
const readJson=async p=>JSON.parse(await fs.readFile(root+p,'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

// Match the established native road exclusion convention. Widths without map
// tags remain estimates, not independently measured boundaries or road edits.
function roadStrip(a,b,width){
  const dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,length=Math.hypot(dx,dy);
  if(length<.01)return null;
  const nx=-dy/length*width/2,ny=dx/length*width/2;
  return[offsetMetres(a,nx,ny),offsetMetres(b,nx,ny),offsetMetres(b,-nx,-ny),offsetMetres(a,-nx,-ny),offsetMetres(a,nx,ny)];
}

export async function prepareFinanceWesternCandidate(){
  const specification=await readJson(WEST_ENVIRONMENT_SEED),fixture=await readJson(fixtureFile);
  // Use all158 native fixture plates, including ceremonial plates omitted from
  // the renderer's148-building subset. No source rings, IDs or owners change.
  const nativeMasks=fixture.buildings.map(f=>({id:'native-'+f.id,rings:f.geometry.coordinates}));
  const roadMasks=fixture.roads.flatMap(f=>f.geometry.coordinates.slice(1).flatMap((b,i)=>{
    const ring=roadStrip(f.geometry.coordinates[i],b,roadWidth(f.properties.class)+.4);
    return ring?[{id:'road-'+f.id+'-'+i,rings:[ring]}]:[];
  }));
  const solids=['west-north','west-south','east-north'].flatMap(civicRoadsideColliders)
    .filter(c=>!c.pedestrianSurface&&!c.id.startsWith(specification.seed.id+'-')&&!nature.colliders.some(n=>n.id===c.id)).map(c=>({id:c.id,rings:c.rings}));
  const earlierSurfaces=CIVIC_ROADSIDE_SURFACES.filter(s=>!s.id.startsWith(specification.seed.id+'-'));
  const exclusions=[...nativeMasks,...roadMasks,...solids,...nature.groundExclusions];
  const prepared=prepareFinanceWesternEnvironment(specification.seed,exclusions,earlierSurfaces);
  // Independently inspect every final floor and boundary after construction.
  // This is deliberately separate from the helper's clipping/hold predicates.
  for(const component of [...prepared.surfaces,...prepared.colliders]){
    for(const excluded of [...exclusions,...earlierSurfaces]){
      if(pc.intersection(component.rings,excluded.rings).length)throw Error(component.id+' overlaps retained '+excluded.id);
    }
  }
  for(const [i,surface]of prepared.surfaces.entries()){
    for(const other of [...prepared.surfaces.slice(i+1),...prepared.colliders]){
      if(pc.intersection(surface.rings,other.rings).length)throw Error(surface.id+' overlaps prepared '+other.id);
    }
  }
  const inputs=[...new Set(['package-lock.json',WEST_ENVIRONMENT_SEED,fixtureFile,...await moduleInputs(root,['scripts/realism/prepare-finance-west-environment.mjs'])])].sort();
  const sourceSha256=Object.fromEntries(await Promise.all(inputs.map(async p=>[p,sha(await fs.readFile(root+p))])));
  return{schemaVersion:1,status:'prepared-not-runtime-enabled',blockId:specification.blockId,
    sourceSha256,reference:specification.reference,prepared,
    exclusions:{nativeBuildings:nativeMasks.length,roadSegments:roadMasks.length,retainedSolids:solids.length,earlierSurfaces:earlierSurfaces.length},
    checks:{nativeRoadOldSurfaceAndSolidIntersections:0,preparedFloorIntersections:0},
    acceptance:{currentAppearanceVerified:false,wholePropertyAccepted:false,wholeBlockAccepted:false,wholeTownAccepted:false,
      rendererRegistered:false,collisionRegistered:false,floorsRegistered:false,packedLodVerified:false,browserCompared:false,connectedVisitVerified:false},
    held:specification.held};
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  await withProductionLease(root,'finance-west-environment-preparation',async()=>{
    const candidate=await prepareFinanceWesternCandidate();
    await atomicJson(root,WEST_ENVIRONMENT_OUTPUT,candidate);
    console.log(JSON.stringify({output:WEST_ENVIRONMENT_OUTPUT,status:candidate.status,counts:candidate.prepared.counts,
      selectedLengthMetres:candidate.prepared.length,retainedGroundAreaM2:candidate.prepared.retainedGroundAreaM2,
      exclusions:candidate.exclusions,checks:candidate.checks,inputs:Object.keys(candidate.sourceSha256).length},null,2));
  });
}
