import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareFinanceBoundaryGround} from '../scripts/realism/civic-finance-boundary-ground.mjs';
import {CIVIC_FINANCE_GUARD_WEST_GROUND as endGround,CIVIC_FINANCE_COVER_RELIEF as relief,CIVIC_FINANCE_BOUNDARY_NATURE as nature,CIVIC_FINANCE_BOUNDARY_GROUND as ground,CIVIC_FINANCE_COMPOUND_WALL as wall,CIVIC_ROADSIDE_SURFACES,CIVIC_RAISED_WALKS} from '../public/game/civic-roadside-map.js';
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
const seed=read('docs/realism/finance-boundary-ground.seed.json'),context=read('tests/fixtures/independence-neighbourhood-context.json');
const guard=CIVIC_BUILDINGS.find(b=>b.id===1215731864),site=CIVIC_SITES.find(s=>s.zone==='finance'),ids=new Set(ground.surfaceIds);
const roadMasks=CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((b,i)=>{
  const a=r.coordinates[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy),w=(roadWidth(r.class)+.4)/2,n=[-dy/L*w,dx/L*w];
  return [[offsetMetres(a,...n),offsetMetres(b,...n),offsetMetres(b,...n.map(x=>-x)),offsetMetres(a,...n.map(x=>-x)),offsetMetres(a,...n)]];
}));
const obstacles=[...CIVIC_BUILDINGS.map(b=>b.rings),...roadMasks],oldSurfaces=CIVIC_ROADSIDE_SURFACES.filter(s=>!ids.has(s.id));
const at=(u,v)=>offsetMetres(wall.a,wall.axis[0]*u+wall.normal[0]*v,wall.axis[1]*u+wall.normal[1]*v);
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const witness=w=>[0,2].map(k=>w.geometry.indices.slice(0,3).reduce((n,i)=>n+w.geometry.positions[i*3+k]/3,0));

test('selected compound ground is reproducible, bounded and does not mutate source/native inputs',()=>{
  const before=structuredClone({seed,wall,guard});
  assert.deepEqual(prepareFinanceBoundaryGround(seed,wall,guard,obstacles,oldSurfaces,[...nature.groundExclusions,...relief.groundExclusions]),ground);
  assert.deepEqual({seed,wall,guard},before);
  assert.ok(ground.actualGeometryVertices<=650);assert.ok(ground.retainedAreaM2>20&&ground.retainedAreaM2<50);
  assert.equal(ground.currentAppearanceVerified,false);assert.equal(ground.drainNetworkVerified,false);assert.equal(ground.actualInvertBelowRoadVerified,false);assert.equal(ground.publicAdmissionVerified,false);
  for(const change of [{ownerSourceId:1215731844},{sourceId:16546541},{zone:'west-south'}])assert.throws(()=>prepareFinanceBoundaryGround({...seed,...change},wall,guard,obstacles,oldSurfaces,[...nature.groundExclusions,...relief.groundExclusions]));
  const bad=structuredClone(seed);bad.pieces[0].localRing[0][0]=100;assert.throws(()=>prepareFinanceBoundaryGround(bad,wall,guard,obstacles,oldSurfaces,[...nature.groundExclusions,...relief.groundExclusions]),/interval/);
  assert.throws(()=>prepareFinanceBoundaryGround({...seed,maxVertices:10},wall,guard,obstacles,oldSurfaces,[...nature.groundExclusions,...relief.groundExclusions]),/allowance/);
});

test('native roads, buildings, boundary solids, older ground and exact shared floor polygons remain disjoint',()=>{
  const newColliderIds=new Set(ground.walks.map(w=>w.frame.id));
  for(const s of ground.surfaces){
    for(const mask of [...obstacles,...wall.colliders.map(c=>c.rings),...nature.groundExclusions.map(c=>c.rings),...relief.groundExclusions.map(c=>c.rings),...oldSurfaces.map(s=>s.rings)])assert.deepEqual(pc.intersection(s.rings,mask),[],s.id+' retained native/source exclusion');
    for(const other of ground.surfaces.filter(o=>o!==s))assert.deepEqual(pc.intersection(s.rings,other.rings),[],s.id+' does not draw over '+other.id);
    const w=CIVIC_RAISED_WALKS.find(w=>w.id===s.id),c=civicColliders(site).find(c=>c.id===w.frame.id);
    assert.deepEqual(w.rings,s.rings);assert.deepEqual(c.rings,s.rings);assert.equal(c.height,s.floorHeight);assert.equal(c.minHeight,0);assert.equal(c.pedestrianSurface,true);
    for(const p of s.rings.flat()){const[x,z]=areaLocal(site,p);assert.ok(Math.abs(x)<site.width/2&&Math.abs(z)<site.depth/2,'new floor is included in streaming bounds');}
  }
  assert.equal(civicColliders(site).filter(c=>newColliderIds.has(c.id)).length,ground.walks.length);
  for(const p of ground.pieces.filter(p=>p.whole))assert.deepEqual(ground.surfaces.find(s=>s.id.startsWith(ground.id+'-'+p.id+'-')).rings,p.rings,'whole cover/fragment is not reshaped to evade an exclusion');
});

test('walking across cover, lips, bare ground and exposed channel agrees with authoritative elevation and stable public stops',()=>{
  const visit=CIVIC_VISITS.find(v=>v.id==='independence-finance-visit'),photo=FINANCE_ACTIVITIES.find(a=>a.id==='finance-frontage-photo');
  assert.deepEqual(visit.position,wall.publicArrival.position);assert.deepEqual(photo.position,wall.publicPhoto.position);
  assert.equal(visit.elevation,.018);assert.equal(photo.elevation,.018);
  const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
  const route=[at(24,3),at(23.55,2.2),at(23.55,1.8),at(23.55,1.4),at(23.55,1.2),at(22,1.2),at(22,1.8),at(20.4,1.8),at(18.8,1.8),at(18.2,1.2),photo.position,visit.position,at(16,3)];
  let position=route[0],height=floorHeight(position,0),reachedCover=false,reachedChannel=false;
  for(const end of route.slice(1)){
    const start=position,count=Math.ceil(distanceMetres(start,end)/.1);
    for(let i=1;i<=count;i++){
      const q=start.map((v,k)=>v+(end[k]-v)*i/count);p.refresh(position,true);const moved=p.moveWalker(position,q,height);
      assert.ok(distanceMetres(q,moved.position)<.025,'public route remains usable');assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);
      reachedCover ||= moved.elevation===.14;reachedChannel ||= moved.elevation===.022;position=moved.position;height=moved.elevation;
    }
  }
  const channel=ground.walks.find(w=>ground.surfaces.find(s=>s.id===w.id).role==='channel-floor');
  const q=witness(channel);assert.equal(floorHeight(q,.022),.022);
  assert.ok(reachedCover&&reachedChannel);assert.ok(distanceMetres(position,route.at(-1))<.01);
});

test('actual near, authored distant and decoded shipped floors keep their exact positive heights and channel gaps',()=>{
  const manifest=read('public/game/assets/lods/independence-finance.json'),bytes=readFileSync(new URL('../public/game/assets/lods/independence-finance.bin',import.meta.url)),packed=new T.Group();
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  for(const mesh of manifest.meshes)packed.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
  try{for(const group of [near.group,medium.group,packed]){
    group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);
    for(const walk of [...ground.walks,...endGround.walks]){
      const q=witness(walk),hits=new T.Raycaster(vector(q,.3),new T.Vector3(0,-1,0),0,.35).intersectObject(group,true),hit=hits[0];
      assert.ok(hit,walk.id+' rendered');assert.ok(Math.abs(hit.point.y-walk.frame.height)<.003,walk.id+' visual/physical top agrees');
      assert.equal(hits.filter(h=>Math.abs(h.point.y-walk.frame.height)<.003).length,1,'floor is not drawn twice');
      if(group===near.group&&[...ground.surfaces,...endGround.surfaces].find(s=>s.id===walk.id).kind==='earth'){
        assert.equal(walk.renderGroundMaterial,true);assert.ok(!hit.object.material.userData.civicStreetSolarPaint,'long bare ground does not stretch the cover atlas');
        assert.equal(hit.object.material.userData.civicStreetExactTopology,true,'the soil draw preserves exact channel/fragment holes when packed');
      }
    }
  }}finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});

test('two western shade-tree covers retain their whole source-estimated shapes and distinct open seams',()=>{
  const covers=ground.surfaces.filter(s=>s.id.includes('shade-cover-'));
  assert.equal(covers.length,2);
  const seedCovers=seed.pieces.filter(s=>s.id.startsWith('shade-cover-'));
  for(const piece of seedCovers){
    const s=covers.find(s=>s.id===ground.id+'-'+piece.id+'-0');
    assert.ok(s);assert.equal(s.floorHeight,.14);
    assert.deepEqual(s.rings,[piece.localRing.map(p=>at(...p))]);
    const component=ground.componentAreas.find(c=>c.id===piece.id);
    assert.equal(component.whole,true);assert.equal(component.heldAreaM2,0);
  }
  assert.equal(covers.find(s=>s.id.includes('shade-cover-west')).rings[0].length,6,'selected chipped corner is not filled');
  assert.equal(floorHeight(at(27.46,1.8),.022),.022,'gap between selected covers stays open to the channel');
  const chipped=at(28.52,2.22);assert.equal(areaInside(chipped,covers.find(s=>s.id.includes('shade-cover-west')).rings),false,'cover does not fill its selected chipped corner');
  assert.equal(floorHeight(chipped,.022),.14,'existing outer lip remains below the missing cover corner');
  assert.equal(ground.retainedAreaM2>42&&ground.retainedAreaM2<43,true,'covers replace lower faces with only the small estimated outer-edge overhang');
});

test('walker crosses both western covers and intervening channel, then returns with server-valid levels',()=>{
  const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
  const route=[at(26.85,2.6),at(26.85,1.8),at(27.46,1.8),at(28.05,1.8),at(28.05,2.6),at(26.85,2.6)];
  let position=route[0],height=floorHeight(position,0),reachedFirst=false,reachedSecond=false,reachedSeam=false;
  for(const end of route.slice(1)){
    const start=position,n=Math.ceil(distanceMetres(start,end)/.025);
    for(let i=1;i<=n;i++){
      const q=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(position,true);
      const moved=p.moveWalker(position,q,height);assert.ok(distanceMetres(q,moved.position)<.025);
      assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);
      if(distanceMetres(q,at(26.85,1.8))<.1)reachedFirst ||= moved.elevation===.14;
      if(distanceMetres(q,at(28.05,1.8))<.1)reachedSecond ||= moved.elevation===.14;
      if(distanceMetres(q,at(27.46,1.8))<.03)reachedSeam ||= moved.elevation===.022;
      position=moved.position;height=moved.elevation;
    }
  }
  assert.ok(reachedFirst&&reachedSecond&&reachedSeam);assert.ok(distanceMetres(position,route[0])<.01);
});


test('guardhouse wall end keeps its separate source, whole fragment and exact non-overlapping bare edge',()=>{
  const seed=read('docs/realism/finance-guard-west-ground.seed.json'),ids=new Set(endGround.surfaceIds);
  const previous=CIVIC_ROADSIDE_SURFACES.filter(s=>!ids.has(s.id));
  const before=structuredClone(seed);
  assert.deepEqual(prepareFinanceBoundaryGround(seed,wall,guard,obstacles,previous,[...nature.groundExclusions,...relief.groundExclusions]),endGround);
  assert.deepEqual(seed,before);assert.equal(endGround.referenceId,'finance-guard-west-ground-2016');
  assert.equal(endGround.currentAppearanceVerified,false);assert.equal(endGround.continuousFootwayVerified,false);
  assert.ok(endGround.actualGeometryVertices<=250);assert.ok(endGround.retainedAreaM2>3&&endGround.retainedAreaM2<4);
  const fragment=endGround.surfaces.find(s=>s.role==='loose-cover');
  assert.deepEqual(fragment.rings,[seed.pieces[0].localRing.map(p=>at(...p))]);assert.equal(fragment.floorHeight,.085);
  assert.equal(endGround.componentAreas[0].heldAreaM2,0,'fragment stays whole rather than moving to fit a road mask');
  for(const s of endGround.surfaces){
    for(const rings of [...obstacles,...wall.colliders.map(c=>c.rings),...previous.map(s=>s.rings)])assert.deepEqual(pc.intersection(s.rings,rings),[],s.id+' respects original native and ground boundaries');
    for(const o of endGround.surfaces.filter(o=>o!==s))assert.deepEqual(pc.intersection(s.rings,o.rings),[]);
    assert.equal(floorHeight(witness(endGround.walks.find(w=>w.id===s.id)),s.floorHeight),s.floorHeight);
  }
  for(const change of [{referenceId:'finance-compound-ground-2016'},{id:'invented-ground'},{sourceId:16546541}])assert.throws(()=>prepareFinanceBoundaryGround({...seed,...change},wall,guard,obstacles,previous));
  const invalid=structuredClone(seed);invalid.pieces[0].localRing[0][0]=10;
  assert.throws(()=>prepareFinanceBoundaryGround(invalid,wall,guard,obstacles,previous),/interval/);
});

test('walker reaches the loose guardhouse fragment, explicitly returns to the road and keeps authoritative floor heights',()=>{
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
  const route=[at(2.9,2),at(2.9,1.1),at(2.9,.55),at(2.9,1.1),at(2.9,2)];
  let position=route[0],height=floorHeight(position,0),reached=false,returned=false;
  for(const end of route.slice(1)){
    const start=position,n=Math.ceil(distanceMetres(start,end)/.025);
    for(let i=1;i<=n;i++){
      const q=start.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);
      const moved=physics.moveWalker(position,q,height);assert.ok(distanceMetres(q,moved.position)<.025,'existing road approach remains clear');
      assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);
      reached ||= moved.elevation===.085;returned ||= reached&&moved.elevation===0;
      position=moved.position;height=moved.elevation;
    }
  }
  assert.ok(reached&&returned);assert.ok(distanceMetres(position,route[0])<.01);
});
