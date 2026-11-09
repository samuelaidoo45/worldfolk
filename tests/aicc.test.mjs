import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {AICC,AICC_MASSES,AICC_BUDGET,AICC_LAWNS,AICC_WALK,AICC_PLACE,AICC_ACTIVITIES,AICC_STAIRS,AICC_PILLARS,aiccPoint,aiccLocal,aiccColliders,aiccRoadDistance} from '../public/game/aicc-data.js';
import {AICC_NATIVE,AICC_SOURCE_HASHES} from '../public/game/aicc-map.js';
import {createAicc} from '../public/game/aicc.js';
import {createCityLandmark,isCityLandmark} from '../public/game/city-landmarks.js';
import {landmarkArrival,isOutdoorLandmark} from '../public/game/landmark-arrival.js';
import {nearPrecinctActivity} from '../public/game/precinct-life.js';
import {START_PLACES} from '../public/game/city-places.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {distanceMetres} from '../public/game/motion.js';
import {modelCost} from '../public/game/world-streaming.js';
import {packStaticModel} from '../public/game/static-model-transfer.js';
import {disposeScene} from '../public/game/render-utils.js';
const context=JSON.parse(fs.readFileSync(new URL('./fixtures/aicc-context.json',import.meta.url)));
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
test('AICC owns exactly the native plate, preserving its contour through roof partitions',()=>{
 for(const lawn of AICC_LAWNS){assert.deepEqual(pc.intersection(lawn.rings,AICC.rings),[]);for(const ring of lawn.rings)for(const at of ring)assert.ok(aiccRoadDistance(at)>=3.49,'planted island clears driveway');}
 assert.deepEqual(AICC.sourceIds,[50828070]);assert.ok(isCityLandmark(50828070));assert.deepEqual(context.buildings.find(f=>f.id===50828070),AICC_NATIVE);
 const union=pc.union(...AICC_MASSES.map(m=>m.rings));assert.deepEqual(pc.difference(AICC.rings,...union),[]);assert.deepEqual(pc.difference(union,AICC.rings),[]);
 for(const [path,hash]of Object.entries(AICC_SOURCE_HASHES))assert.equal(createHash('sha256').update(fs.readFileSync(new URL('../'+path,import.meta.url))).digest('hex'),hash);
 for(const p of [[-35,-130],[0,-55],[30,40]])assert.ok(Math.hypot(...aiccLocal(aiccPoint(...p)).map((n,i)=>n-p[i]))<.001);
});
test('canonical exterior arrival and both activities connect without blocking Castle Road or the driveway',()=>{
 const p=physics();let current=AICC_WALK[0],length=0;
 for(const end of [...AICC_WALK.slice(1),...AICC_WALK.slice(0,-1).reverse()]){const start=current,len=distanceMetres(start,end);length+=len;const n=Math.ceil(len/.5);for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(current,true);const moved=p.moveWalker(current,to,0);assert.ok(distanceMetres(moved.position,to)<.025,'approach walk clear');current=moved.position;}}
 assert.ok(length>85&&length<95);assert.ok(distanceMetres(current,AICC_WALK[0])<.025);
 for(const a of AICC_ACTIVITIES){p.refresh(a.position,true);assert.equal(p.collision(a.position,.32,0),null);assert.equal(nearPrecinctActivity(a.position)?.id,a.id);assert.ok(aiccRoadDistance(a.position)>5);}
 assert.ok(START_PLACES.some(p=>p.id===AICC_PLACE.id));for(const name of [AICC_PLACE.name,...AICC_PLACE.aliases]){assert.deepEqual(landmarkArrival({name}).position,AICC_WALK[0]);assert.ok(isOutdoorLandmark({name}));}
 for(const [x,z]of AICC_PILLARS){const at=aiccPoint(x,z);p.refresh(at,true);assert.ok(p.collision(at,.25,0),'solid post');}
 for(const at of [aiccPoint(3,-65),aiccPoint(3,-56.5),aiccPoint(-9,-138.5)]){p.refresh(at,true);assert.equal(p.collision(at,.32,0),null,'open under canopy / road');}
 const hall=aiccPoint(0,0);p.refresh(hall,true);assert.ok(p.collision(hall,.3,0));assert.ok(aiccColliders().length<=AICC_BUDGET.colliders);assert.equal(aiccColliders(),aiccColliders());assert.equal(aiccColliders([-.1,5.7]).length,0);
});
test('player climbs the shared portico stairs and returns; the hall stays closed',()=>{
 const p=physics(),s=AICC_STAIRS;let current=aiccPoint(s.x,s.start-.5),height=0,max=0;
 const walk=target=>{const start=current,len=distanceMetres(start,target),n=Math.ceil(len/.08);for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(target[k]-v)*i/n);p.refresh(current,true);const moved=p.moveWalker(current,to,height);assert.ok(distanceMetres(moved.position,to)<.03,'walkable stair tread');current=moved.position;height=moved.elevation;max=Math.max(max,height);}};
 walk(aiccPoint(s.x,s.end-.42));assert.ok(max>2.35&&max<2.45);
 p.refresh(current,true);const blocked=p.moveWalker(current,aiccPoint(s.x,s.end+1),height);assert.ok(distanceMetres(blocked.position,aiccPoint(s.x,s.end+1))>.5,'closed glass hall');
 walk(aiccPoint(s.x,s.start-.5));assert.ok(height<.01);
});
test('static near and authored medium model obey geometry, draw and worker-transfer budgets',()=>{
 let near;
 for(const detail of ['near','medium']){const model=detail==='near'?createCityLandmark(AICC):createAicc(AICC,{detail});try{const cost=modelCost(model.group);assert.ok(cost.vertices<=AICC_BUDGET[detail+'Vertices'],JSON.stringify(cost));assert.ok(cost.draws<=AICC_BUDGET.draws);assert.ok(!model.update);if(detail==='near')near=cost.vertices;else assert.ok(cost.vertices<near*.7);const b=new T.Box3().setFromObject(model.group);assert.ok(b.max.y>22&&b.max.y<23);assert.ok(b.min.y>=-.001);model.group.traverse(o=>{assert.ok(!o.isLight&&!o.isSkinnedMesh);if(o.isMesh){assert.equal(o.castShadow,false);assert.equal(o.material.transparent,false);assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));}});assert.ok(packStaticModel(model.group).transfer.reduce((n,b)=>n+b.byteLength,0)<=AICC_BUDGET.workerBytes);}finally{disposeScene(model.group);}}
});
