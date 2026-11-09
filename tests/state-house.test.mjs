import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {STATE_HOUSE,STATE_PLATES,STATE_GATE_WINGS,STATE_BUDGET,STATE_WALK,STATE_PLACES,STATE_ACTIVITIES,PARLIAMENT_NAVIGATION,statePoint,stateLocal,stateColliders} from '../public/game/state-house-data.js';
import {STATE_SOURCE_HASHES,STATE_NATIVE,STATE_CHAMBER_MAIN,STATE_CHAMBER_ANNEX} from '../public/game/state-house-map.js';
import {createStateHouse} from '../public/game/state-house.js';
import {createCityLandmark,isCityLandmark} from '../public/game/city-landmarks.js';
import {landmarkArrival,isOutdoorLandmark} from '../public/game/landmark-arrival.js';
import {nearPrecinctActivity} from '../public/game/precinct-life.js';
import {START_PLACES} from '../public/game/city-places.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {distanceMetres} from '../public/game/motion.js';
import {modelCost} from '../public/game/world-streaming.js';
import {packStaticModel} from '../public/game/static-model-transfer.js';
import {disposeScene} from '../public/game/render-utils.js';
const context=JSON.parse(fs.readFileSync(new URL('./fixtures/state-house-context.json',import.meta.url)));
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
test('State House owns only four native plates and retains the chamber and annex contours',()=>{
 assert.deepEqual([...STATE_HOUSE.sourceIds].sort((a,b)=>a-b),[50827862,50827896,1168917500,1197268428]);
 for(const plate of STATE_PLATES){assert.ok(isCityLandmark(plate.id));assert.deepEqual(plate.rings,STATE_NATIVE.find(p=>p.id===plate.id).geometry.coordinates);}
 const chamber=STATE_PLATES.find(p=>p.zone==='parliament').rings,union=pc.union(...STATE_CHAMBER_MAIN,...STATE_CHAMBER_ANNEX);
 assert.deepEqual(pc.difference(chamber,...union),[]);assert.deepEqual(pc.difference(union,chamber),[]);
 for(const [path,hash]of Object.entries(STATE_SOURCE_HASHES))assert.equal(createHash('sha256').update(fs.readFileSync(new URL('../'+path,import.meta.url))).digest('hex'),hash);
 for(const at of [[-120,-100],[0,0],[65,328]])assert.ok(Math.hypot(...stateLocal(statePoint(...at)).map((n,i)=>n-at[i]))<.001);
});
test('Castle Road viewpoints connect to the AICC approach and have clear activities and return access',()=>{
 const p=physics();let current=STATE_WALK[0],length=0;
 for(const end of [...STATE_WALK.slice(1),...STATE_WALK.slice(0,-1).reverse()]){const start=current,len=distanceMetres(start,end);length+=len;for(let i=1,n=Math.ceil(len/.4);i<=n;i++){const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(current,true);const m=p.moveWalker(current,to,0);assert.ok(distanceMetres(m.position,to)<.025,'public pavement stays clear');current=m.position;}}
 assert.ok(length>95&&length<102);assert.ok(distanceMetres(current,STATE_WALK[0])<.025);
 for(const place of STATE_PLACES){assert.ok(START_PLACES.some(s=>s.id===place.id));for(const name of [place.name,...place.aliases]){assert.deepEqual(landmarkArrival({name}).position,place.position);assert.ok(isOutdoorLandmark({name}));}}
 for(const a of STATE_ACTIVITIES){p.refresh(a.position,true);assert.equal(p.collision(a.position,.32,0),null);assert.equal(nearPrecinctActivity(a.position)?.id,a.id);}
});
test('gate pavilion has overhead clearance but the security grille, wings and offices stay solid',()=>{
 const p=physics(),gate=STATE_PLATES.find(p=>p.zone==='gatehouse'),[x0,z0,x1,z1]=gate.bounds,centre=statePoint((x0+x1)/2,(z0+z1)/2);
 const grille=statePoint((x0+x1)/2,z1);p.refresh(grille,true);assert.ok(p.collision(grille,.32,0),'closed security grille');
 p.refresh(centre,true);assert.equal(p.collision(centre,.32,0),null);assert.ok(p.collision(centre,.32,4.2),'roof/portal lintel overhead');
 for(const rings of STATE_GATE_WINGS){const ps=rings[0].slice(0,-1),at=[0,1].map(i=>ps.reduce((n,q)=>n+q[i],0)/ps.length);p.refresh(at,true);assert.ok(p.collision(at,.3,0));}
 for(const plate of STATE_PLATES.filter(p=>p.zone!=='gatehouse')){const [a,b,c,d]=plate.bounds,at=statePoint((a+c)/2,(b+d)/2);p.refresh(at,true);assert.ok(p.collision(at,.3,0),'closed '+plate.zone);}
 assert.ok(stateColliders().length<=STATE_BUDGET.colliders);assert.equal(stateColliders(),stateColliders());assert.equal(stateColliders([-.1,5.7]).length,0);
});
test('Parliament two flights and landing climb to 3.9 metres and return; the chamber stays closed',()=>{
 const p=physics();let current=statePoint(98.8,67.5),height=0,max=0;
 const walk=target=>{const start=current,len=distanceMetres(start,target),n=Math.ceil(len/.08);for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(target[k]-v)*i/n);p.refresh(current,true);const m=p.moveWalker(current,to,height);assert.ok(distanceMetres(m.position,to)<.03,'stair approach clear');current=m.position;height=m.elevation;max=Math.max(max,height);}};
 walk(statePoint(98.8,33.55));assert.ok(max>3.85&&max<3.95,'top landing '+max);
 p.refresh(current,true);const target=statePoint(98.8,31.5),blocked=p.moveWalker(current,target,height);assert.ok(distanceMetres(blocked.position,target)>.5,'chamber not admitted');
 walk(statePoint(98.8,67.5));assert.ok(height<.01);assert.equal(PARLIAMENT_NAVIGATION.surfaces.length,27);
});
test('State House static models obey near/distant/worker bounds without extra lights or animation',()=>{
 let near;
 for(const detail of ['near','medium']){const m=detail==='near'?createCityLandmark(STATE_HOUSE):createStateHouse(STATE_HOUSE,{detail});try{const cost=modelCost(m.group);assert.ok(cost.vertices<=STATE_BUDGET[detail+'Vertices'],JSON.stringify(cost));assert.ok(cost.draws<=STATE_BUDGET.draws);if(detail==='near')near=cost.vertices;else assert.ok(cost.vertices<near*.5);assert.ok(!m.update);assert.ok(packStaticModel(m.group).transfer.reduce((n,b)=>n+b.byteLength,0)<=STATE_BUDGET.workerBytes);const box=new T.Box3().setFromObject(m.group);assert.ok(box.max.y>44&&box.max.y<46);assert.ok(box.min.y>=-.001);m.group.traverse(o=>{assert.ok(!o.isLight&&!o.isSkinnedMesh);if(o.isMesh){assert.equal(o.castShadow,false);assert.equal(o.material.transparent,false);assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));}});}finally{disposeScene(m.group);}}
});
