import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {CASTLE_EAST,CASTLE_EAST_NATIVE,CASTLE_EAST_MASSES,CASTLE_EAST_POSTS,CASTLE_EAST_PLACE,CASTLE_EAST_ACTIVITIES,CASTLE_EAST_WALK,castleEastColliders,castleEastPeople,castleEastRoadClear} from '../public/game/castle-east-data.js';
import {CASTLE_EAST_HASHES,CASTLE_EAST_GROUND,CASTLE_EAST_ISLANDS,CASTLE_EAST_WALLS} from '../public/game/castle-east-map.js';
import {CITY_LANDMARKS,createCityLandmark} from '../public/game/city-landmarks.js';
import {START_PLACES} from '../public/game/city-places.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {distanceMetres} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {castleLineRing} from '../public/game/castle-asomdwe-data.js';
import {landmarkArrival,isOutdoorLandmark} from '../public/game/landmark-arrival.js';
import {nearPrecinctActivity,createPrecinctLife} from '../public/game/precinct-life.js';
import {indexPlaces,searchPlaceIndex} from '../public/game/place-search.js';
import {modelCost} from '../public/game/world-streaming.js';
import {WORKER_STATIC_LANDMARKS} from '../public/game/static-landmark-catalog.js';
import {disposeScene} from '../public/game/render-utils.js';
const context=JSON.parse(readFileSync(new URL('./fixtures/castle-east-context.json',import.meta.url)));
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
const local=r=>r.map(r=>r.map(p=>areaLocal(CASTLE_EAST,p)));
const area=polys=>polys.reduce((s,p)=>s+p.reduce((s,r,i)=>s+(i?-1:1)*Math.abs(r.slice(1).reduce((s,b,j)=>s+r[j][0]*b[1]-b[0]*r[j][1],0))/2,0),0);
test('eight native roadside plates have one owner and the split wing retains its exact contour',()=>{
 assert.equal(CASTLE_EAST_NATIVE.length,8);assert.equal(CASTLE_EAST_NATIVE.filter(f=>f.properties.class==='roof').length,2);
 for(const f of CASTLE_EAST_NATIVE){assert.deepEqual(f,context.buildings.find(b=>b.id===f.id));assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(f.id)).length,1);
  const parts=CASTLE_EAST_MASSES.filter(b=>(b.sourceId??b.id)===f.id).map(b=>local(b.rings)),native=local(f.geometry.coordinates);assert.ok(area(pc.xor(pc.union(...parts),native))<.0001,'native coverage '+f.id);assert.ok(Math.abs(parts.reduce((s,p)=>s+area([p]),0)-area([native]))<.0001,'no overlapping roofs');
 }
 for(const [p,hash] of Object.entries(CASTLE_EAST_HASHES))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+p,import.meta.url))).digest('hex'),hash);
});
test('prepared verges and divided islands leave every mapped lane and building clear',()=>{
 assert.equal(CASTLE_EAST_ISLANDS.length,2);assert.ok(CASTLE_EAST_GROUND.length<60);
 const obstacles=[...context.buildings.map(f=>local(f.geometry.coordinates)),...context.roads.flatMap(f=>f.geometry.coordinates.slice(1).map((b,i)=>local([castleLineRing(f.geometry.coordinates[i],b,roadWidth(f.properties.class)+.35)])))];
 const bounds=r=>{const p=r.flat();return [Math.min(...p.map(p=>p[0])),Math.min(...p.map(p=>p[1])),Math.max(...p.map(p=>p[0])),Math.max(...p.map(p=>p[1]))];};
 for(const g of [...CASTLE_EAST_GROUND,...CASTLE_EAST_ISLANDS]){const rings=local(g.rings),A=bounds(rings);for(const o of obstacles){const B=bounds(o);if(A[0]>B[2]||A[2]<B[0]||A[1]>B[3]||A[3]<B[1])continue;assert.ok(area(pc.intersection(rings,o))<.025,'prepared ground overlap');}}
 for(const w of CASTLE_EAST_WALLS)for(const p of [w.a,w.b])assert.ok(castleEastRoadClear(p,.45));
});
test('actual walker traverses the connected memorial-to-castle route and returns',()=>{
 const p=physics();let current=CASTLE_EAST_WALK[0],length=0;
 const path=[...CASTLE_EAST_WALK.slice(1),...CASTLE_EAST_WALK.slice(0,-1).reverse()];
 for(const end of path){const start=current,len=distanceMetres(start,end),n=Math.ceil(len);length+=len;for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(current,true);const step=p.moveWalker(current,to,0);assert.ok(distanceMetres(step.position,to)<.025,JSON.stringify({to,got:step.position,collider:p.collision(to,.3,0)?.id}));assert.equal(step.elevation,0);current=step.position;}}
 assert.ok(length>1150&&length<1250);assert.ok(distanceMetres(current,CASTLE_EAST_WALK[0])<.025);
 for(const a of CASTLE_EAST_ACTIVITIES){p.refresh(a.position,true);assert.equal(p.collision(a.position,.32,0),null);assert.ok(castleEastRoadClear(a.position,.5));assert.equal(nearPrecinctActivity(a.position)?.id,a.id);}
 const life=createPrecinctLife();for(const t of [0,15,120])for(const actor of life.tick(t,CASTLE_EAST_ACTIVITIES[0].position)){assert.ok(castleEastRoadClear(actor.position,.5));p.refresh(actor.position,true);assert.equal(p.collision(actor.position,.32,0),null);assert.ok(CASTLE_EAST_ACTIVITIES.every(a=>distanceMetres(actor.position,a.position)>1.5));}
 assert.equal(castleEastPeople(0,[-.2,5.6]),null);
 assert.equal(castleEastPeople(0,[-.187125,5.547665]),null,'preserve the memorial crowd');
});
test('parking roofs keep open ground while supports and fret panels have matching collision',()=>{
 const p=physics(),m=createCityLandmark(CASTLE_EAST);m.group.updateMatrixWorld(true);
 try{for(const f of CASTLE_EAST_NATIVE.filter(f=>f.properties.class==='roof')){const r=f.geometry.coordinates[0],centre=[0,1].map(k=>r.slice(0,-1).reduce((n,p)=>n+p[k],0)/(r.length-1)),[x,z]=areaLocal(CASTLE_EAST,centre);p.refresh(centre,true);assert.equal(p.collision(centre,.3,0),null,'parking ground open');assert.ok(new T.Raycaster(new T.Vector3(x,8,z),new T.Vector3(0,-1,0),0,5).intersectObject(m.group,true).length,'roof retained');}
  for(const post of CASTLE_EAST_POSTS){p.refresh(post.position,true);assert.ok(p.collision(post.position,.25,0),post.id);assert.ok(castleEastRoadClear(post.position,.4),'support outside traffic '+post.id);}
  const shapes=castleEastColliders();assert.equal(shapes,castleEastColliders());assert.ok(shapes.every(c=>c.noDoor));assert.ok(castleEastColliders([-.2,5.6]).length===0);for(const [i,w] of CASTLE_EAST_WALLS.entries()){const mid=w.a.map((v,k)=>(v+w.b[k])/2);p.refresh(mid,true);assert.ok(p.collision(mid,.28,0),'panel '+i);}
 }finally{disposeScene(m.group);}
});
test('canonical outdoor visit is searchable and its static worker model stays bounded',()=>{
 const place=START_PLACES.find(p=>p.id===CASTLE_EAST_PLACE.id);assert.ok(place);for(const name of [place.name,...place.aliases]){assert.deepEqual(landmarkArrival({name}).position,CASTLE_EAST_ACTIVITIES[0].position);assert.ok(isOutdoorLandmark({name}));}
 assert.ok(searchPlaceIndex(indexPlaces([]),'Castle Drive east').items.some(p=>p.id===place.id));
 const m=createCityLandmark(CASTLE_EAST),cost=modelCost(m.group);assert.ok(cost.vertices<18000,JSON.stringify(cost));assert.ok(cost.draws<=12);assert.ok(!m.update);assert.ok(WORKER_STATIC_LANDMARKS.has(CASTLE_EAST.id));m.group.updateMatrixWorld(true);const box=new T.Box3().setFromObject(m.group);assert.ok(box.max.y<10);assert.ok(box.min.x>=-CASTLE_EAST.width/2&&box.max.x<=CASTLE_EAST.width/2);assert.ok(box.min.z>=-CASTLE_EAST.depth/2&&box.max.z<=CASTLE_EAST.depth/2);m.group.traverse(o=>{assert.ok(!o.isLight);if(o.isMesh)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  // Regress the visible road-join slivers using rendered triangles, not only
  // their logical source polygons. Round road caps must remain uncovered.
  if(o.material?.userData.surface==='earth'){const p=o.geometry.attributes.position;for(let i=0;i<p.count;i+=3){const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3,point=[CASTLE_EAST.position[0]+x/(111320*Math.cos(CASTLE_EAST.position[1]*Math.PI/180)),CASTLE_EAST.position[1]-z/111320];assert.ok(castleEastRoadClear(point,0),'rendered ground outside traffic lane');}}
 });disposeScene(m.group);
});
