import test from 'node:test';
import assert from 'node:assert/strict';
import {createStreetSafety,roadWidth,isHighway} from '../public/game/street-safety.js';
import {roadFeatures} from '../public/game/road-cache.js';
import {roadHeight,profiledRoadWidth} from '../public/game/road-elevation.js';
import {projectOnSegment,bearingTo,offsetMetres} from '../public/game/motion.js';
import {INTERCHANGE_ROADS} from '../public/game/interchange-map.js';

function exhaustive(map,position) {
  const roads=[],seen=new Set();
  for(const f of roadFeatures(map)) {
    const kind=f.properties?.class;
    if(/rail|ferry/.test(kind)||f.properties?.structure==='tunnel')continue;
    for(const line of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.type==='MultiLineString'?f.geometry.coordinates:[]) {
      const key=JSON.stringify([line[0],line.at(-1)]);
      if(seen.has(key))continue;seen.add(key);
      for(let i=1;i<line.length;i++)roads.push({roadId:f.id??null,a:line[i-1],b:line[i],kind,width:profiledRoadWidth(f.id,roadWidth(kind)),name:f.properties?.name||''});
    }
  }
  let best=null;
  for(const r of roads) {
    const point=projectOnSegment(position,r.a,r.b);
    if(roadHeight(point.position,bearingTo(r.a,r.b),r.roadId)>2.2)continue;
    if(!best||point.distance<best.distance)best={...r,...point};
  }
  if(!best||best.distance>best.width/2+3)return {kind:'off-road',onRoad:false,highway:false};
  return {...best,onRoad:!['path','pedestrian','steps','cycleway'].includes(best.kind)&&best.distance<best.width/2,highway:isHighway(best.kind)};
}
test('nearest-road pruning retains pavement, off-road, bridge and overlapping ground decisions',()=>{
  const origin=[-.17643,5.62319];
  const features=INTERCHANGE_ROADS.map(r=>({id:r.id,properties:r,geometry:{type:'LineString',coordinates:r.coordinates}}));
  for(let i=0;i<80;i++)features.push({id:'test-'+i,properties:{class:i%3?'service':'path'},geometry:{type:'LineString',coordinates:[offsetMetres(origin,i*9-360,-330),offsetMetres(origin,i*9-360,330)]}});
  const map={querySourceFeatures:()=>features},safety=createStreetSafety(map,{collision:()=>null});
  for(let i=0;i<180;i++) {
    const position=offsetMetres(origin,i*67%1000-500,i*31%800-400);
    assert.deepEqual(safety.at(position),exhaustive(map,position));
  }
});
