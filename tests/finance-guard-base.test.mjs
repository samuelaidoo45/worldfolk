import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareFinanceGuardBase} from '../scripts/realism/civic-finance-guard-base.mjs';
import {CIVIC_FINANCE_GUARD_BASE as base,CIVIC_FINANCE_GUARDHOUSE as guard,CIVIC_ROADSIDE_SURFACES,CIVIC_RAISED_WALKS} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres,distanceMetres} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {disposeScene} from '../public/game/render-utils.js';
import {modelCost} from '../public/game/world-streaming.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const seed=read('docs/realism/finance-guard-base.seed.json'),fixture=read('tests/fixtures/independence-neighbourhood-context.json'),b=CIVIC_BUILDINGS.find(b=>b.id===1215731864),site=CIVIC_SITES.find(s=>s.zone===b.zone),frame=guard.frames[0];
const at=(u,v)=>offsetMetres(frame.a,frame.axis[0]*u+frame.normal[0]*v,frame.axis[1]*u+frame.normal[1]*v);
const roadMasks=CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((end,i)=>{
 const a=r.coordinates[i],dx=(end[0]-a[0])*110800,dy=(end[1]-a[1])*111320,L=Math.hypot(dx,dy),w=(roadWidth(r.class)+.4)/2,n=[-dy/L*w,dx/L*w];
 return [[offsetMetres(a,...n),offsetMetres(end,...n),offsetMetres(end,...n.map(x=>-x)),offsetMetres(a,...n.map(x=>-x)),offsetMetres(a,...n)]];
}));
const obstacles=[...CIVIC_BUILDINGS.map(b=>b.rings),...roadMasks,...fixture.buildings.filter(f=>!CIVIC_BUILDINGS.some(b=>b.id===f.id)).map(f=>f.geometry.coordinates)];
const ids=new Set(base.ground.surfaceIds),old=CIVIC_ROADSIDE_SURFACES.filter(s=>!ids.has(s.id));
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const witness=w=>[0,2].map(k=>w.geometry.indices.slice(0,3).reduce((s,i)=>s+w.geometry.positions[i*3+k]/3,0));

test('guard lower frontage uses one dated source, preserves native identity and rejects out-of-scope construction',()=>{
 const before=structuredClone({seed,guard,b});assert.deepEqual(prepareFinanceGuardBase(seed,guard,b,obstacles,old),base);assert.deepEqual({seed,guard,b},before);
 assert.equal(base.currentAppearanceVerified,false);assert.equal(base.publicAdmissionVerified,false);assert.equal(base.newLights,0);assert.equal(b.wallHeight,3);assert.deepEqual(b.rings,fixture.buildings.find(f=>f.id===b.id).geometry.coordinates);
 assert.ok(base.panels.every(p=>p.face===2));assert.equal(base.panels.filter(p=>p.kind==='whitewashed-stone').length,10);
 assert.ok(base.counts.nearVertices<=180);assert.ok(base.geometry.positions.every(Number.isFinite));
 const ref=read('docs/realism/reference-images.json').references.find(r=>r.id===base.referenceId);assert.equal(ref.captured_month,'2016-01');for(const k of ['captured_on','published_on','uploaded_on'])assert.equal(ref[k],null);
 for(const change of [{face:1},{sourceId:16546541},{referenceId:'other-photo'}])assert.throws(()=>prepareFinanceGuardBase({...seed,...change},guard,b,obstacles,old));
 assert.throws(()=>prepareFinanceGuardBase({...seed,base:{...seed.base,top:3}},guard,b,obstacles,old));
 assert.throws(()=>prepareFinanceGuardBase({...seed,lamps:{...seed.lamps,frontOutset:Infinity}},guard,b,obstacles,old));
 assert.throws(()=>prepareFinanceGuardBase(seed,guard,{...b,wallHeight:5},obstacles,old));
});

test('selected low ground and finite fixtures exclude native roads/buildings and preserve exact shared floors',()=>{
 for(const c of base.colliders){
  assert.ok(Number.isFinite(c.minHeight)&&Number.isFinite(c.height)&&c.height>c.minHeight);
  for(const mask of obstacles)assert.deepEqual(pc.intersection(c.rings,mask),[],'fixture does not borrow native space');
  assert.equal(civicColliders(site).filter(x=>x.id===c.id).length,1);
 }
 assert.equal(base.ground.actualGeometryVertices,base.ground.walks.reduce((n,w)=>n+w.geometry.positions.length/3,0));assert.ok(base.ground.actualGeometryVertices<=180);
 assert.equal(base.ground.surfaces.length,2);assert.ok(base.ground.retainedAreaM2>8&&base.ground.retainedAreaM2<20);
 for(const s of base.ground.surfaces){
  for(const mask of [...obstacles,...old.map(s=>s.rings),...base.colliders.filter(c=>c.minHeight<.245).map(c=>c.rings)])assert.deepEqual(pc.intersection(s.rings,mask),[]);
  const w=CIVIC_RAISED_WALKS.find(w=>w.id===s.id),c=civicColliders(site).find(c=>c.id===w.frame.id);assert.deepEqual(w.rings,s.rings);assert.deepEqual(c.rings,s.rings);assert.equal(c.height,.018);assert.equal(floorHeight(witness(w),0),.018);
  const other=base.ground.surfaces.find(x=>x!==s);assert.deepEqual(pc.intersection(s.rings,other.rings),[],'bare edge is not painted over by asphalt');
  if(s.kind==='paving'){assert.equal(s.materialKind,'asphalt');assert.equal(w.renderAsphalt,true);}else{assert.equal(w.pavingPattern,'plain');assert.equal(w.weatheringEstimated,true);assert.ok(s.color.startsWith('#9d'),'neutral grain is tinted as bare soil, not grass');}
 }
});

test('public approach and return remain usable beneath finite lamps without admitting the closed native guard room',()=>{
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});
 const source=[-.196157,5.5492367],route=[source,at(frame.length/2,1.3),at(frame.length/2,.65),at(frame.length/2,1.3),source];let position=route[0],height=floorHeight(position,0);
 for(const end of route.slice(1)){const start=position,n=Math.ceil(distanceMetres(start,end)/.08);for(let i=1;i<=n;i++){
  const q=start.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const moved=physics.moveWalker(position,q,height);assert.ok(distanceMetres(q,moved.position)<.025);assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;
 }}
 assert.ok(distanceMetres(position,source)<.01);
 const lamp=at(.65,.31);physics.refresh(lamp,true);assert.equal(physics.collision(lamp,.01,0),null,'fixture casts no invisible column to ground');assert.ok(physics.collision(lamp,.01,2.55)?.id.startsWith('finance-guard-base-lamp'));assert.equal(physics.collision(lamp,.01,3),null);
 const centre=b.rings[0].slice(0,-1).reduce((s,p)=>s.map((v,k)=>v+p[k]/4),[0,0]);physics.refresh(centre,true);assert.ok(physics.collision(centre,.03,0),'native private room remains closed and solid');
});

test('actual near/authored/packed models retain stone base, overhead fixtures and disjoint ground inside existing budgets',()=>{
 const header=read('public/game/assets/lods/independence-west-south.json'),bytes=readFileSync(new URL('../public/game/assets/lods/independence-west-south.bin',import.meta.url)),packed=new T.Group(),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 for(const mesh of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
 try{for(const group of [near.group,medium.group,packed]){
  group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);
  const from=vector(at(frame.length/2,.5),.5),target=vector(at(frame.length/2,.024),.5),hit=new T.Raycaster(from,target.clone().sub(from).normalize(),0,.7).intersectObject(group,true)[0];assert.ok(hit);
  const colour=hit.object.geometry.attributes.color,expected=new T.Color('#dedbd0').toArray();for(const i of [hit.face.a,hit.face.b,hit.face.c])for(let k=0;k<3;k++)assert.ok(Math.abs(colour.array[i*3+k]-expected[k])<1e-5,'actual base is original whitewashed-stone overlay, not generic body');
  const lamp=new T.Raycaster(vector(at(.65,.31),2.1),new T.Vector3(0,1,0),0,.8).intersectObject(group,true)[0];assert.ok(lamp);assert.ok(Math.abs(lamp.point.y-2.52)<.003,'fixture underside agrees with finite collision');
  for(const walk of base.ground.walks){const q=witness(walk),hits=new T.Raycaster(vector(q,.15),new T.Vector3(0,-1,0),0,.2).intersectObject(group,true).filter(h=>Math.abs(h.point.y-.018)<.003);assert.equal(hits.length,1,'one real shared ground top at '+walk.id);}
  for(const q of [at(2.6,.48),at(3.4,.2)]){const soil=base.ground.surfaces.find(s=>s.kind==='earth');if(!areaInside(q,soil.rings))continue;const hits=new T.Raycaster(vector(q,.15),new T.Vector3(0,-1,0),0,.2).intersectObject(group,true).filter(h=>Math.abs(h.point.y-.018)<.003);assert.equal(hits.length,1,'packed asphalt does not fill a source bare-edge notch');}
 }}finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});
