// CPU fixture only. Does not model MapLibre setData, rendering or browser FPS.
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const moduleUrl=process.argv[2]?pathToFileURL(process.argv[2]):new URL('../../public/game/road-surface.js',import.meta.url);
const {roadPotholes}=await import(moduleUrl.href);
const directory=new URL('../../tests/fixtures/',import.meta.url),roads=[];
for(const name of readdirSync(directory).filter(name=>name.endsWith('-context.json')).sort()){
 const data=JSON.parse(readFileSync(new URL(name,directory)));
 roads.push(...(data.road||[]));
}
const positions=Array.from({length:120},(_,n)=>[-.17194+Math.sin(n/30)*.00015,5.61838+n*.000012]);
const digest=createHash('sha256'),runs=[];
for(let run=0;run<4;run++){
 const times=[];
 for(const position of positions){
  const start=performance.now(),holes=roadPotholes(roads,position);times.push(performance.now()-start);
  if(run===0)digest.update(JSON.stringify(holes));
 }
 if(run===0)continue;
 times.sort((a,b)=>a-b);const at=p=>+times[Math.ceil(times.length*p)-1].toFixed(3);
 runs.push({p50Ms:at(.5),p95Ms:at(.95),maxMs:at(1)});
}
console.log(JSON.stringify({schema:1,node:process.version,features:roads.length,positions:positions.length,outputSha256:digest.digest('hex'),runs,limitations:['CPU roadPotholes only; excludes real tile queries, MapLibre setData, GPU and frame timing.','Fixed source fixtures, one warmup and three measured repeats; not a physical-phone benchmark.']},null,2));
