import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareFinanceCoverRelief} from '../scripts/realism/civic-finance-cover-relief.mjs';
import {CIVIC_FINANCE_COVER_RELIEF as relief,CIVIC_FINANCE_BOUNDARY_NATURE as nature,CIVIC_FINANCE_BOUNDARY_GROUND as ground,CIVIC_FINANCE_COMPOUND_WALL as wall,CIVIC_RAISED_WALKS,CIVIC_ROADSIDE_SURFACES} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,CIVIC_VISITS,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {FINANCE_ACTIVITIES} from '../public/game/finance-frontage-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {offsetMetres,distanceMetres} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {disposeScene} from '../public/game/render-utils.js';
import {modelCost} from '../public/game/world-streaming.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const seed=read('docs/realism/finance-cover-relief.seed.json'),fixture=read('tests/fixtures/independence-neighbourhood-context.json'),site=CIVIC_SITES.find(s=>s.zone==='finance');
const at=(u,v)=>offsetMetres(wall.a,wall.axis[0]*u+wall.normal[0]*v,wall.axis[1]*u+wall.normal[1]*v);
const roadMasks=CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((b,i)=>{
 const a=r.coordinates[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy),w=(roadWidth(r.class)+.4)/2,n=[-dy/L*w,dx/L*w];
 return [[offsetMetres(a,...n),offsetMetres(b,...n),offsetMetres(b,...n.map(x=>-x)),offsetMetres(a,...n.map(x=>-x)),offsetMetres(a,...n)]];
}));
const obstacles=[...CIVIC_BUILDINGS.map(b=>b.rings),...roadMasks];
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const expectedTop=v=>.14+(1.35-v)/.7*.28;

test('historical tilted cover and flexible fronds are source-bound, bounded and replace the flat estimate',()=>{
 const before=structuredClone({seed,wall});assert.deepEqual(prepareFinanceCoverRelief(seed,wall,obstacles,nature.groundExclusions,CIVIC_ROADSIDE_SURFACES),relief);assert.deepEqual({seed,wall},before);
 assert.equal(relief.currentAppearanceVerified,false);assert.equal(relief.publicAdmissionVerified,false);assert.equal(relief.frondsSolid,false);
 assert.equal(relief.walks.length,1);assert.equal(relief.fallenFronds.length,3);assert.ok(relief.geometry.positions.length/3+relief.walks[0].geometry.positions.length/3<=600);
 assert.ok(relief.geometry.positions.every(Number.isFinite));assert.ok(relief.mediumGeometry.positions.length<relief.geometry.positions.length);
 assert.equal(ground.pieces.some(p=>p.id==='loose-fragment-west'),false,'superseded flat cover is no longer rendered/navigable');
 assert.equal(CIVIC_RAISED_WALKS.filter(w=>w.id===relief.walks[0].id).length,1);
 for(const cover of [{highTop:NaN},{thickness:.5},{highTop:3},{highV:2},{localRing:[[20,.5],[22,.6],[20,.5]]}])assert.throws(()=>prepareFinanceCoverRelief({...seed,cover:{...seed.cover,...cover}},wall,obstacles,nature.groundExclusions));
 assert.throws(()=>prepareFinanceCoverRelief({...seed,fallenFronds:[...seed.fallenFronds,seed.fallenFronds[0]]},wall,obstacles,nature.groundExclusions));
 assert.throws(()=>prepareFinanceCoverRelief(seed,wall,[relief.walks[0].rings],nature.groundExclusions),/Whole tilted cover conflicts/);
});

test('whole cover retains independent native/wood exclusions and one authoritative sloped floor',()=>{
 const walk=relief.walks[0],collider=civicColliders(site).find(c=>c.id===walk.frame.id);
 assert.equal(collider.pedestrianSurface,true);assert.equal(collider.height,.42);assert.ok(Math.abs(collider.minHeight-.065)<1e-8);
 assert.deepEqual(collider.rings,walk.rings);
 for(const mask of [...obstacles,...wall.colliders.map(c=>c.rings),...nature.groundExclusions.map(c=>c.rings)])assert.deepEqual(pc.intersection(walk.rings,mask),[]);
 for(const surface of ground.surfaces)assert.deepEqual(pc.intersection(surface.rings,walk.rings),[],'no old flat floor remains beneath the ramp');
 for(const v of [1.28,1.15,1,.85]){const point=at(20.68,v);assert.equal(areaInside(point,walk.rings),true);assert.ok(Math.abs(floorHeight(point,expectedTop(v))-expectedTop(v))<.0001,'shared slope matches estimated source plane');}
 assert.equal(validatedElevation(at(20.68,1.15),at(20.68,1.15),.19,.19),null,'old flat height is not certified as current slope');
 for(let u=20.3;u<21.1;u+=.1)for(let v=.65;v<1.2;v+=.1){const point=at(u,v),resolved=floorHeight(point,.19);assert.notEqual(resolved,null,'old flat-cover save has a reachable replacement floor');assert.equal(validatedElevation(point,point,.19,resolved),resolved,'existing saved height resolves without a reset or migration');}
});

test('walkers climb and descend the cover then reach stable public activity and return with valid saved elevations',()=>{
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});
 const photo=FINANCE_ACTIVITIES.find(a=>a.id==='finance-frontage-photo'),visit=CIVIC_VISITS.find(a=>a.id==='independence-finance-visit');
 const route=[at(20.68,2.6),at(20.68,1.3),at(20.68,.85),at(20.68,1.3),at(20.68,1.8),at(18.1,1.8),photo.position,visit.position,at(16,2.6)];
 let position=route[0],height=floorHeight(position,0),maxHeight=0;
 for(const end of route.slice(1)){const start=position,n=Math.ceil(distanceMetres(start,end)/.05);for(let i=1;i<=n;i++){
  const q=start.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const moved=physics.moveWalker(position,q,height);
  assert.ok(distanceMetres(q,moved.position)<.025,'walk follows actual cover/return instead of hitting a constant-height box');
  assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);maxHeight=Math.max(maxHeight,moved.elevation);position=moved.position;height=moved.elevation;
 }}
 assert.ok(maxHeight>.33);assert.ok(distanceMetres(position,route.at(-1))<.01);assert.deepEqual(photo.position,wall.publicPhoto.position);assert.deepEqual(visit.position,wall.publicArrival.position);
});

test('near, authored and decoded shipped geometry retain the cover slope, underside and bounded original fronds',()=>{
 const manifest=read('public/game/assets/lods/independence-finance.json'),bytes=readFileSync(new URL('../public/game/assets/lods/independence-finance.bin',import.meta.url)),packed=new T.Group(),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 for(const mesh of manifest.meshes)packed.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
 try{for(const group of [near.group,medium.group,packed]){
  group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);
  for(const v of [1.25,1.05,.85]){
   const p=at(20.68,v),top=expectedTop(v),down=new T.Raycaster(vector(p,.7),new T.Vector3(0,-1,0),0,.7).intersectObject(group,true).find(h=>Math.abs(h.point.y-top)<.004);
   assert.ok(down,'actual cover has the authoritative inclined top');
   const up=new T.Raycaster(vector(p,.03),new T.Vector3(0,1,0),0,.6).intersectObject(group,true).find(h=>Math.abs(h.point.y-(top-.075))<.004);
   assert.ok(up,'elevated cover has a real parallel underside');
  }
  const spine=relief.fallenFronds[0].spine[1],p=at(spine[0],spine[1]);
  assert.ok(new T.Raycaster(vector(p,.35),new T.Vector3(0,-1,0),0,.3).intersectObject(group,true).some(h=>Math.abs(h.point.y-spine[2])<.01),'source-bound fallen rachis survives authored and shipped detail');
 }}finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});
