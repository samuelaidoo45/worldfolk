import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareFinanceGateFurniture} from '../scripts/realism/civic-finance-gate-furniture.mjs';
import {CIVIC_FINANCE_GATE_FURNITURE as furniture, CIVIC_FINANCE_GUARDHOUSE as guard} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS, CIVIC_SITES, civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres, distanceMetres} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {floorHeight, validatedElevation} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {disposeScene} from '../public/game/render-utils.js';
import {modelCost} from '../public/game/world-streaming.js';

const read = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url)));
const seed = read('docs/realism/finance-gate-furniture.seed.json');
const fixture = read('tests/fixtures/independence-neighbourhood-context.json');
const way = CIVIC_ROADS.find(r => r.id === 607815920), site = CIVIC_SITES.find(s => s.zone === 'west-south');
const frame = furniture.frame;
const at = (u,v) => offsetMetres(frame.a,frame.axis[0]*u+frame.normal[0]*v,frame.axis[1]*u+frame.normal[1]*v);
const vector = (p,y) => {const [x,z] = areaLocal(site,p); return new T.Vector3(x,y,z);};
const roadMasks = CIVIC_ROADS.flatMap(r => r.coordinates.slice(1).map((b,i) => {
  const a = r.coordinates[i], dx=(b[0]-a[0])*110800, dy=(b[1]-a[1])*111320;
  const length = Math.hypot(dx,dy), width=(roadWidth(r.class)+.4)/2, n=[-dy/length*width,dx/length*width];
  return [[offsetMetres(a,...n),offsetMetres(b,...n),offsetMetres(b,...n.map(x=>-x)),
    offsetMetres(a,...n.map(x=>-x)),offsetMetres(a,...n)]];
}));
const obstacles = [...CIVIC_BUILDINGS.map(b=>b.rings), ...roadMasks,
  ...fixture.buildings.filter(f=>!CIVIC_BUILDINGS.some(b=>b.id===f.id)).map(f=>f.geometry.coordinates)];

test('historical pier and tyre remain distinct from mapped gate permission and unknown opening state', () => {
  const before = structuredClone({seed,guard,way});
  assert.deepEqual(prepareFinanceGateFurniture(seed,guard,way,obstacles),furniture);
  assert.deepEqual({seed,guard,way},before);
  const report=read('docs/realism/finance-road-access-review.json');
  const gate=report.sources.find(s=>s.nativeId==='way/607815920').mappedBarriers[0];
  assert.equal(gate.nativeId,seed.mappedGate.nativeId);
  assert.deepEqual(gate.position,seed.mappedGate.position);
  assert.equal(gate.tags.access,'permissive');
  assert.equal(furniture.gateLeafBuilt,false); assert.equal(furniture.roadAccessChanged,false);
  assert.equal(furniture.publicAdmissionVerified,false); assert.equal(furniture.currentAppearanceVerified,false);
  const ref=read('docs/realism/reference-images.json').references.find(r=>r.id===seed.referenceId);
  assert.equal(ref.captured_month,'2016-01');
  for (const k of ['captured_on','published_on','uploaded_on']) assert.equal(ref[k],null);
  for (const patch of [{sourceId:16546541},{face:1},{mappedGate:{...seed.mappedGate,position:way.coordinates[0]}},
    {post:{...seed.post,height:9}},{tyre:{...seed.tyre,depth:Infinity}}]) {
    assert.throws(()=>prepareFinanceGateFurniture({...seed,...patch},guard,way,obstacles));
  }
});

test('finite visible furniture clears native road widths and buildings without an invisible gate leaf', () => {
  assert.equal(furniture.geometry.positions.length/3,112);
  for (const c of furniture.colliders) {
    assert.ok(c.minHeight>=0 && c.height>c.minHeight && c.height<=2.06);
    for (const mask of obstacles) assert.deepEqual(pc.intersection(c.rings,mask),[]);
    assert.equal(civicColliders(site).filter(x=>x.id===c.id).length,1);
  }
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});
  const pier=at(seed.post.along,0), cap=at(seed.post.along+seed.post.capWidth/2-.01,0);
  physics.refresh(pier,true); assert.ok(physics.collision(pier,.02,0)?.id.includes('gate-furniture'));
  assert.equal(physics.collision(cap,.001,0),null,'cap overhang has no invisible ground column');
  assert.ok(physics.collision(cap,.001,2)?.id.endsWith(':cap'));
  assert.equal(physics.collision(pier,.02,2.2),null);
  const gate=seed.mappedGate.position;physics.refresh(gate,true);
  assert.equal(physics.collision(gate,.28,0),null,'no guessed closed leaf blocks the service centre');
});

test('public frontage and existing service approach return with authoritative floor heights', () => {
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});
  for (const route of [[at(2,1.3),at(-1.8,1.3),at(2,1.3)],
    [way.coordinates[0],seed.mappedGate.position,way.coordinates[0]]]) {
    let position=route[0],height=floorHeight(position,0);
    for (const end of route.slice(1)) {
      const start=position,n=Math.ceil(distanceMetres(start,end)/.06);
      for(let i=1;i<=n;i++) {
        const q=start.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);
        const moved=physics.moveWalker(position,q,height);
        assert.ok(distanceMetres(q,moved.position)<.025);
        assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);
        position=moved.position;height=moved.elevation;
      }
    }
    assert.ok(distanceMetres(position,route[0])<.01);
  }
});

test('actual near, authored and decoded packed models preserve the capped pier and open tyre centre within retained draws', () => {
  const header=read('public/game/assets/lods/independence-west-south.json');
  const bytes=readFileSync(new URL('../public/game/assets/lods/independence-west-south.bin',import.meta.url));
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
  for(const mesh of header.meshes) packed.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  const near=createCivicNeighbourhood(site), medium=createCivicNeighbourhood(site,{detail:'medium'});
  const lean=seed.tyre.leanDegrees*Math.PI/180, centre=vector([furniture.tyreCentre[0],furniture.tyreCentre[2]],furniture.tyreCentre[1]);
  const publicDirection=vector(offsetMetres([furniture.tyreCentre[0],furniture.tyreCentre[2]],...frame.normal),furniture.tyreCentre[1]+Math.sin(lean)).sub(centre).normalize();
  const rubber=vector(at(seed.tyre.along+.265,seed.tyre.outset),furniture.tyreCentre[1]);
  try {
    for(const group of [near.group,medium.group,packed]) {
      group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);
      const pier=new T.Raycaster(vector(at(seed.post.along,0),2.4),new T.Vector3(0,-1,0),0,.6).intersectObject(group,true)[0];
      assert.ok(pier);assert.ok(Math.abs(pier.point.y-2.06)<.003);
      const hole=new T.Raycaster(centre.clone().addScaledVector(publicDirection,.5),publicDirection.clone().negate(),0,1).intersectObject(group,true);
      assert.equal(hole.length,0,'the tyre centre stays geometrically open after packing');
      const tread=new T.Raycaster(rubber.clone().addScaledVector(publicDirection,.5),publicDirection.clone().negate(),0,1).intersectObject(group,true)[0];
      assert.ok(tread,'rubber annulus survives all actual model levels');
      const colours=tread.object.geometry.attributes.color,expected=new T.Color(seed.tyre.colour).toArray();
      for(const index of [tread.face.a,tread.face.b,tread.face.c]) for(let k=0;k<3;k++) assert.ok(Math.abs(colours.array[index*3+k]-expected[k])<1e-5);
    }
  } finally {disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});
