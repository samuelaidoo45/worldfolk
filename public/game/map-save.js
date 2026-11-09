import {ACTIVE_MAP_RELEASE,LEGACY_MAP_SOURCE_SHA256,mapIdentity} from './map-release.js';

export const MAP_SAVE_MESSAGE='Your saved place uses a different city map. Your progress is safe; a map migration is required before continuing.';
const legacy=Object.freeze({id:'accra-v1',sourceSha256:LEGACY_MAP_SOURCE_SHA256});
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
const same=(a,b)=>object(a)&&a.id===b.id&&a.sourceSha256===b.sourceSha256;
export function mapSaveError(){return Object.assign(new Error(MAP_SAVE_MESSAGE),{code:'MAP_SAVE_MIGRATION_REQUIRED',status:409});}
export function savedLife(value){
  let life;
  try{life=typeof value==='string'?JSON.parse(value):value}catch{throw mapSaveError()}
  if(!object(life))throw mapSaveError();
  return life;
}
// Missing provenance means the original release, never whichever map is active.
export function savedMapIdentity(value){
  const life=savedLife(value);
  return own(life,'mapRelease')?life.mapRelease:{...legacy};
}
export function savedMapCompatible(value,release=ACTIVE_MAP_RELEASE){
  try{
    const life=savedLife(value),identity=savedMapIdentity(life);
    if(!same(identity,release))return false;
    for(const key of ['transit','flight']){
      // Older compact socket attachments used false for an absent journey.
      const trip=life[key];if(trip==null||trip===false)continue;
      if(!object(trip)||!same(savedMapIdentity(trip),identity))return false;
    }
    return true;
  }catch{return false}
}
export function assertSavedMap(value,release=ACTIVE_MAP_RELEASE){if(!savedMapCompatible(value,release))throw mapSaveError();}
export function stampSavedMapLife(value,release=ACTIVE_MAP_RELEASE){
  assertSavedMap(value,release);
  const life=savedLife(value),next={...life,mapRelease:mapIdentity(release)};
  for(const key of ['transit','flight'])if(life[key])next[key]={...life[key],mapRelease:mapIdentity(release)};
  return next;
}

// Atomic checkpoint guard. Parameter values are server-selected, never request
// metadata. CASE avoids extracting fields from malformed historical JSON.
export const SAVED_MAP_SQL=`CASE WHEN json_valid(life_json) THEN
  CASE WHEN json_type(life_json)!='object' THEN 0
  WHEN json_type(life_json,'$.mapRelease') IS NULL THEN ?='accra-v1' AND ?='${LEGACY_MAP_SOURCE_SHA256}'
  ELSE json_type(life_json,'$.mapRelease')='object' AND json_extract(life_json,'$.mapRelease.id')=? AND json_extract(life_json,'$.mapRelease.sourceSha256')=? END
  ELSE 0 END`;
export const savedMapSqlValues=(release=ACTIVE_MAP_RELEASE)=>[release.id,release.sourceSha256,release.id,release.sourceSha256];
