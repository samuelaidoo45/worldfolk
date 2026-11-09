// Offline readiness record only. Never changes a release selector or player row.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {ACTIVE_MAP_RELEASE} from '../../public/game/map-release.js';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const validBounds=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[0]<b[2]&&b[1]<b[3];
export function removedBounds(original,next){
  if(!validBounds(original)||!validBounds(next))throw Error('Invalid map envelope');
  const [w,s,e,n]=original,[x0,y0,x1,y1]=next;
  const left=Math.max(w,x0),bottom=Math.max(s,y0),right=Math.min(e,x1),top=Math.min(n,y1);
  if(left>=right||bottom>=top)return [[...original]];
  return [[w,s,left,n],[right,s,e,n],[left,s,right,bottom],[left,top,right,n]].filter(b=>b[0]<b[2]&&b[1]<b[3]);
}

export function migrationPlan(active,candidate,witness,ownership){
  if(active.sourceSha256!==ACTIVE_MAP_RELEASE.sourceSha256||JSON.stringify(active.bounds)!==JSON.stringify(ACTIVE_MAP_RELEASE.bounds))throw Error('Active manifest differs from compiled release');
  if(!candidate.bundleId||candidate.bundleId===ACTIVE_MAP_RELEASE.id||!/^accra-[a-z0-9-]+$/.test(candidate.bundleId))throw Error('A new immutable candidate ID is required');
  if(!validBounds(candidate.bounds)||!validBounds(candidate.regionBounds))throw Error('Invalid candidate envelope');
  if(!/^[a-f0-9]{64}$/.test(candidate.sourceSha256)||candidate.sourceSha256!==witness.sourceSha256||candidate.sourceSha256!==ownership.candidateSource?.sha256)throw Error('Candidate source/audit mismatch');
  for(const name of ['source.json','layers.json','graph.json'])if(!candidate.inputSha256?.[name]||candidate.inputSha256[name]!==witness.inputSha256?.[name])throw Error('Witness is for different candidate inputs: '+name);
  const removed=removedBounds(active.bounds,candidate.bounds),rollback=removedBounds(candidate.bounds,active.bounds);
  return {
    schemaVersion:1,status:'migration-review-required',mapActivationAccepted:false,
    active:{id:ACTIVE_MAP_RELEASE.id,basePath:ACTIVE_MAP_RELEASE.basePath,sourceSha256:active.sourceSha256,bounds:active.bounds},
    candidate:{id:candidate.bundleId,proposedBasePath:'/maps/'+candidate.bundleId,sourceSha256:candidate.sourceSha256,displayBounds:candidate.bounds,accountingRegionBounds:candidate.regionBounds},
    legacyDisplayStripsExcludedByCandidate:removed,
    expandedDisplayStripsUnsupportedAfterRollback:rollback,
    envelopeComparisonOnly:true,
    authoredSourceDispositions:ownership.sources.filter(row=>!['source-compatible','enriched-physical-tags'].includes(row.status)).map(row=>({featureId:row.featureId,sites:row.sites,status:row.status,decision:'Retain existing authored geometry until an explicit reference/identity disposition; do not infer demolition.'})),
    blockers:[
      ...(removed.length?['Candidate display does not contain the entire legacy gameplay envelope; refresh retained legacy support geography from the pinned source or prove an explicit saved-life recovery policy.']:[]),
      'Compare source-feature coverage against legacy geography; rectangle containment alone cannot prove land, road or building preservation.',
      'Apply a reviewed transition to versioned positions and independently versioned pending trips; never retag stale route geometry. Incompatible checkpoints must remain blocked.',
      'Define rollback for saves in expanded coverage. Preserve money, homes, possessions, rest/activity and revision ordering; never randomly respawn.',
      'Resolve authored missing/non-building source dispositions and current reference gaps.',
      'Verify packaged asset inventory, client/server paths, cache headers, routes, arrivals and actual regional gameplay before activation.',
    ],
    separateOpenAcceptance:['Current legal district/community/address reconciliation','Shared ground/roads/bridges/object/server terrain contract','Physical-phone and whole-city visual/gameplay acceptance'],
    note:'Prepared compatibility checks are not a position migration, source-coverage acceptance, activation or release. No production/player data was read or written.',
  };
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:Object.fromEntries(['active','candidate','witness','ownership','output'].map(name=>[name,{type:'string'}]))});
  for(const name of ['active','candidate','witness','ownership','output'])if(!values[name])throw Error('Explicit --'+name+' required');
  const inputs={},data={};
  for(const name of ['active','candidate','witness','ownership']){const bytes=await fs.readFile(values[name]);inputs[name]=sha(bytes);data[name]=JSON.parse(bytes);}
  const result=migrationPlan(data.active,data.candidate,data.witness,data.ownership);
  result.inputSha256=inputs;
  result.recipeSha256=sha(await fs.readFile(fileURLToPath(import.meta.url)));
  const target=path.resolve(values.output);
  const protectedDirectories=[path.resolve('public/maps'),path.dirname(path.resolve(values.active)),path.dirname(path.resolve(values.candidate))];
  if(['active','candidate','witness','ownership'].some(name=>path.resolve(values[name])===target)||protectedDirectories.some(dir=>target.startsWith(dir+path.sep)))throw Error('Migration report cannot overwrite map assets or its source inputs');
  for(const name of ['active','candidate','witness','ownership'])if(sha(await fs.readFile(values[name]))!==inputs[name])throw Error('Migration inputs changed during planning');
  await fs.mkdir(path.dirname(target),{recursive:true});
  const temporary=target+'.tmp-'+process.pid;
  let created=false;
  try{await fs.writeFile(temporary,JSON.stringify(result,null,2)+'\n',{flag:'wx'});created=true;await fs.rename(temporary,target)}finally{if(created)await fs.rm(temporary,{force:true})}
  console.log(JSON.stringify({status:result.status,removedLegacyDisplayStrips:result.legacyDisplayStripsExcludedByCandidate,mapActivationAccepted:false}));
}
