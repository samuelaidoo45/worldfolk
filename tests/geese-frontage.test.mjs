import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {GEESE_FRONTAGE,GEESE_PLACE,GEESE_BUDGET,GEESE_WALK,GEESE_ACTIVITIES,geeseColliders,geesePoint} from '../public/game/geese-frontage-data.js';
import {GEESE_SOURCE_HASHES,GEESE_ROAD,GEESE_FENCE,GEESE_PAVEMENT,GEESE_TREES} from '../public/game/geese-frontage-map.js';
import {createGeeseFrontage} from '../public/game/geese-frontage.js';
import {CITY_LANDMARKS,createCityLandmark} from '../public/game/city-landmarks.js';
import {START_PLACES} from '../public/game/city-places.js';
import {landmarkArrival,isOutdoorLandmark} from '../public/game/landmark-arrival.js';
import {nearPrecinctActivity} from '../public/game/precinct-life.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {modelCost} from '../public/game/world-streaming.js';
import {packStaticModel} from '../public/game/static-model-transfer.js';
import {WORKER_STATIC_LANDMARKS} from '../public/game/static-landmark-catalog.js';
import {disposeScene} from '../public/game/render-utils.js';
import {distanceMetres,projectOnSegment} from '../public/game/motion.js';
const context=JSON.parse(fs.readFileSync(new URL('./fixtures/geese-frontage-context.json',import.meta.url)));
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
test('Geese frontage retains its native road without claiming the memorial or unmapped buildings',()=>{
 assert.deepEqual(GEESE_ROAD,context.roads.find(r=>r.id===524496336));assert.deepEqual(GEESE_FRONTAGE.sourceIds,[]);assert.ok(distanceMetres(GEESE_FRONTAGE.position,[-.18757,5.54762])>200);
 assert.equal(CITY_LANDMARKS.filter(s=>s.id===GEESE_FRONTAGE.id).length,1);
 for(const [path,hash] of Object.entries(GEESE_SOURCE_HASHES))assert.equal(createHash('sha256').update(fs.readFileSync(new URL('../'+path,import.meta.url))).digest('hex'),hash);
 for(const p of [...GEESE_PAVEMENT,GEESE_FENCE.a,GEESE_FENCE.b])assert.ok(projectOnSegment(p,...GEESE_ROAD.geometry.coordinates.slice(0,2)).distance>5,'outside road');
});
test('actual walker can visit both outdoor activities and return without crossing the protected fence',()=>{
 const p=physics();let current=GEESE_WALK[0],length=0;
 for(const end of [...GEESE_WALK.slice(1),...GEESE_WALK.slice(0,-1).reverse()]){const start=current,len=distanceMetres(start,end),n=Math.ceil(len);length+=len;for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(current,true);const moved=p.moveWalker(current,to,0);assert.ok(distanceMetres(moved.position,to)<.025,JSON.stringify({to,got:moved.position}));current=moved.position;}}
 assert.ok(length>280&&length<295);assert.ok(distanceMetres(current,GEESE_WALK[0])<.025);
 for(const a of GEESE_ACTIVITIES){p.refresh(a.position,true);assert.equal(p.collision(a.position,.32,0),null);assert.equal(nearPrecinctActivity(a.position)?.id,a.id);}
 for(const tree of GEESE_TREES){p.refresh(tree.position,true);assert.ok(p.collision(tree.position,.25,0),'visible trunk collision');assert.ok(projectOnSegment(tree.position,...GEESE_ROAD.geometry.coordinates.slice(0,2)).distance>10,'trunk clear of road and pavement');}
 const fence=geesePoint(0,9.2);p.refresh(fence,true);assert.ok(p.collision(fence,.32,0));assert.ok(geeseColliders().length<=GEESE_BUDGET.colliders);assert.equal(geeseColliders(),geeseColliders(),'cached shapes');assert.equal(geeseColliders([-.1,5.7]).length,0);
});
test('canonical park visit stays outside the unverified leisure interior',()=>{
 assert.ok(START_PLACES.some(p=>p.id===GEESE_PLACE.id));for(const name of [GEESE_PLACE.name,...GEESE_PLACE.aliases]){const a=landmarkArrival({name});assert.deepEqual(a.position,GEESE_WALK[2]);assert.ok(isOutdoorLandmark({name}));assert.ok(!a.indoor);}
});
test('near and simpler distant frontage obey draw, geometry, transfer and zero-animation budgets',()=>{
 let nearVertices;
 for(const detail of ['near','medium']){const model=detail==='near'?createCityLandmark(GEESE_FRONTAGE):createGeeseFrontage(GEESE_FRONTAGE,{detail});try{const cost=modelCost(model.group);if(detail==='near')nearVertices=cost.vertices;else assert.ok(cost.vertices<nearVertices*.25,'distant wire simplified');assert.ok(cost.vertices<=GEESE_BUDGET[detail+'Vertices'],JSON.stringify(cost));assert.ok(cost.draws<=GEESE_BUDGET.draws,JSON.stringify(cost));assert.ok(!model.update);assert.ok(WORKER_STATIC_LANDMARKS.has(GEESE_FRONTAGE.id));model.group.updateMatrixWorld(true);const b=new T.Box3().setFromObject(model.group);assert.ok(b.min.x>=-85&&b.max.x<=85);assert.ok(b.min.z>=-50&&b.max.z<=50);assert.ok(b.max.y<=10);model.group.traverse(o=>{assert.ok(!o.isLight);assert.ok(!o.isSkinnedMesh);if(o.isMesh){assert.equal(o.castShadow,false);assert.equal(o.material.transparent,false);assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));}});
 const packed=packStaticModel(model.group);assert.ok(packed.transfer.reduce((n,b)=>n+b.byteLength,0)<=GEESE_BUDGET.workerBytes,'bounded worker transfer');
 }finally{disposeScene(model.group);}}
});
