import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {OSU_CASTLE,OSU_CASTLE_NATIVE,OSU_CASTLE_MASSES,OSU_CASTLE_PLACE,OSU_CASTLE_WALK,OSU_CASTLE_ACTIVITIES,osuCastleClear,osuCastleColliders,osuCastlePeople} from '../public/game/osu-castle-data.js';
import {OSU_CASTLE_SOURCE_HASHES} from '../public/game/osu-castle-map.js';
import {CITY_LANDMARKS,createCityLandmark,isCityLandmark} from '../public/game/city-landmarks.js';
import {START_PLACES} from '../public/game/city-places.js';
import {landmarkArrival,isOutdoorLandmark} from '../public/game/landmark-arrival.js';
import {nearPrecinctActivity,createPrecinctLife} from '../public/game/precinct-life.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaInside,areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {distanceMetres} from '../public/game/motion.js';
import {indexPlaces,searchPlaceIndex} from '../public/game/place-search.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {WORKER_STATIC_LANDMARKS} from '../public/game/static-landmark-catalog.js';
const context=JSON.parse(readFileSync(new URL('./fixtures/osu-castle-context.json',import.meta.url)));
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
const local=rings=>rings.map(r=>r.map(p=>areaLocal(OSU_CASTLE,p)));
const area=polys=>polys.reduce((s,poly)=>s+poly.reduce((s,r,i)=>s+(i?-1:1)*Math.abs(r.slice(1).reduce((s,b,j)=>s+r[j][0]*b[1]-b[0]*r[j][1],0))/2,0),0);
test('roof regions exactly partition native plates without filling the courtyard or taking neighbours',()=>{
 assert.equal(OSU_CASTLE_NATIVE.length,3);assert.equal(CITY_LANDMARKS.filter(s=>s.id==='osu-castle').length,1);
 for(const f of OSU_CASTLE_NATIVE){assert.deepEqual(f,context.buildings.find(b=>b.id===f.id));assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(f.id)).length,1);assert.ok(isCityLandmark(f.id));
  const native=local(f.geometry.coordinates),parts=OSU_CASTLE_MASSES.filter(b=>(b.sourceId??b.id)===f.id).map(b=>local(b.rings));
  assert.ok(area(pc.xor(pc.union(...parts),native))<.0001,'partition '+f.id);
  assert.ok(Math.abs(parts.reduce((n,p)=>n+area([p]),0)-area([native]))<.0001,'no overlapping roof regions');
 }
 assert.equal(isCityLandmark(1261612764),false,'unverified small northern neighbour stays native');
 const hole=OSU_CASTLE.rings[1];assert.ok(!areaInside([-.18278,5.5469],OSU_CASTLE.rings));assert.ok(hole.length>4);
 for(const [p,hash] of Object.entries(OSU_CASTLE_SOURCE_HASHES))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+p,import.meta.url))).digest('hex'),hash);
});
test('search and aliases arrive outside, with no fictional castle interior',()=>{
 const canonical=START_PLACES.filter(p=>p.name==='Osu Castle');assert.equal(canonical.length,1);assert.equal(canonical[0].id,OSU_CASTLE_PLACE.id);
 for(const name of [OSU_CASTLE_PLACE.name,...OSU_CASTLE_PLACE.aliases]){const p={name};assert.deepEqual(landmarkArrival(p).position,OSU_CASTLE_WALK[0]);assert.ok(isOutdoorLandmark(p));}
 const hits=searchPlaceIndex(indexPlaces([]),'Christiansborg Castle').items;assert.ok(hits.some(p=>p.id===OSU_CASTLE_PLACE.id));
 assert.equal(landmarkArrival({name:'Osu Castle private apartment'}),null);
 assert.equal(osuCastleColliders(),osuCastleColliders());assert.ok(osuCastleColliders().every(c=>c.noDoor));
});
test('walker reaches both activities and returns without roads, collisions or nearby visitor obstruction',()=>{
 const p=physics();let current=OSU_CASTLE_WALK[0];
 for(const end of [...OSU_CASTLE_WALK.slice(1),...OSU_CASTLE_WALK.slice(0,-1).reverse()]){const from=current,n=Math.ceil(distanceMetres(from,end));for(let i=1;i<=n;i++){const target=from.map((v,j)=>v+(end[j]-v)*i/n);assert.ok(osuCastleClear(target,.5));p.refresh(current,true);const next=p.moveWalker(current,target,0);assert.ok(distanceMetres(next.position,target)<.02);assert.equal(next.elevation,0);current=next.position;}}
 for(const a of OSU_CASTLE_ACTIVITIES){assert.equal(nearPrecinctActivity(a.position,0)?.id,a.id);assert.ok(osuCastleClear(a.position,.5));}
 p.refresh(OSU_CASTLE.position,true);assert.ok(p.collision([-.18261,5.54698],.32,0),'castle wall solid');assert.equal(p.collision([-.18278,5.5469],.32,0),null,'courtyard hole open');
 const life=createPrecinctLife();for(let t=0;t<90;t+=.5){const people=life.tick(t,OSU_CASTLE_WALK[0]);assert.deepEqual(people,osuCastlePeople(t,OSU_CASTLE_WALK[0]));assert.equal(people.length,2);for(const actor of people){assert.ok(osuCastleClear(actor.position,.5));assert.ok(OSU_CASTLE_ACTIVITIES.every(a=>distanceMetres(actor.position,a.position)>1.5));}}
 assert.equal(osuCastlePeople(0,[-.2,5.6]),null);
});
test('static exterior is bounded, worker-compatible and contains no runtime animation or lights',()=>{
 const m=createCityLandmark(OSU_CASTLE),cost=modelCost(m.group);assert.ok(!m.update);assert.ok(WORKER_STATIC_LANDMARKS.has(OSU_CASTLE.id));assert.ok(cost.draws<=6);assert.ok(cost.vertices<21000,JSON.stringify(cost));
 m.group.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(m.group);assert.ok(bounds.max.y<15);assert.ok(bounds.min.x>=-OSU_CASTLE.width/2&&bounds.max.x<=OSU_CASTLE.width/2);assert.ok(bounds.min.z>=-OSU_CASTLE.depth/2&&bounds.max.z<=OSU_CASTLE.depth/2);
 m.group.traverse(o=>{assert.ok(!o.isLight&&!o.isSkinnedMesh);if(o.isMesh)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));});disposeScene(m.group);
});
