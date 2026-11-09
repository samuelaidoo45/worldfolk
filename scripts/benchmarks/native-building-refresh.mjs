// Compare the old full source-feature decode with conservative tile rejection.
// Native PBF geometry; no browser/GPU/network or existing player state. Lazy
// source wrappers are prepared outside both timings, matching the profiled
// physics.nativeSnapshot boundary rather than claiming whole-frame time.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {nativeCollisionSnapshot} from '../../public/game/building-physics.js';
import {mapIdentity} from '../../public/game/map-release.js';
import {loadBuildingTiles,lazyBuildings,referenceNativeSnapshot} from '../../tests/helpers/native-building-reference.mjs';
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const distribution=xs=>{const s=xs.slice().sort((a,b)=>a-b),p=q=>+s[Math.ceil(s.length*q)-1].toFixed(3);return {samples:s.length,p50Ms:p(.5),p95Ms:p(.95),maxMs:p(1)};};
const results=[];
for(const [name,position,z] of [['Stadium',[-.192573,5.550543],14],['Osu',[-.187,5.556],14],['Mall',[-.175,5.624],15],['Polo',[-.1813,5.6169],15]]){
 const tiles=loadBuildingTiles(position,z),times={before:[],after:[]},decodes={},checksums={};
 for(let run=-3;run<12;run++)for(const key of run%2?['after','before']:['before','after']){
  const stats={decodes:0},raw=lazyBuildings(tiles,stats),start=performance.now();
  const output=(key==='before'?referenceNativeSnapshot:nativeCollisionSnapshot)(raw,position),elapsed=performance.now()-start;
  const checksum=hash(output);checksums[key]??=checksum;assert.equal(checksums[key],checksum);
  if(run>=0)times[key].push(elapsed);decodes[key]=stats.decodes;
 }
 assert.equal(checksums.before,checksums.after);
 results.push({name,position,zoom:z,sourceFeatures:lazyBuildings(tiles).length,geometrySha256:checksums.after,decodes,beforeMs:distribution(times.before),afterMs:distribution(times.after),tiles:tiles.map(({path,sha256})=>({path,sha256}))});
}
console.log(JSON.stringify({schema:1,fixture:'native-building-refresh-v1',source:mapIdentity(),warmups:3,interleavedRuns:12,results,limitations:['Native polygon-processing CPU only; source-query allocation, authored geometry, index construction, GPU and networking excluded.','Same selected geometry is required; timing is host-specific and is not gameplay or phone acceptance.']},null,2));
