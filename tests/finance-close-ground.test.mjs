import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {CIVIC_FINANCE_CLOSE_GROUND as ground, CIVIC_FINANCE_CLOSE_SIGN as sign,
  CIVIC_ROADSIDE_SURFACES, CIVIC_RAISED_WALKS} from '../public/game/civic-roadside-map.js';
import {CIVIC_SITES, civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal, areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {distanceMetres, offsetMetres} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {floorHeight, validatedElevation} from '../public/game/precinct-navigation.js';
import {PRECINCT_ACTIVITIES, nearPrecinctActivity} from '../public/game/precinct-life.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {disposeScene} from '../public/game/render-utils.js';

const context = JSON.parse(readFileSync(new URL('fixtures/independence-neighbourhood-context.json',import.meta.url)));
const site = CIVIC_SITES.find(s=>s.zone===ground.zone), newSurfaceIds = new Set(ground.surfaceIds);
const point = (p,y) => {const [x,z]=areaLocal(site,p); return new T.Vector3(x,y,z);};
const center = rings => [0,1].map(k=>rings[0].slice(0,-1).reduce((sum,p)=>sum+p[k]/(rings[0].length-1),0));
const physics = () => createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
function bounds(rings) {
  const points=rings.flat(); return [Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
}
const overlap = (a,b) => a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
const masks = context.roads.flatMap(road=>road.geometry.coordinates.slice(1).map((b,i)=>{
  const a=road.geometry.coordinates[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,length=Math.hypot(dx,dy);
  const half=(roadWidth(road.properties.class)+.4)/2,nx=-dy/length*half,ny=dx/length*half;
  const rings=[[offsetMetres(a,nx,ny),offsetMetres(b,nx,ny),offsetMetres(b,-nx,-ny),offsetMetres(a,-nx,-ny),offsetMetres(a,nx,ny)]];
  return {id:road.id,rings,bounds:bounds(rings)};
}));
function assertNoIntersection(rings,other,label) {
  if(overlap(bounds(rings),bounds(other))) assert.deepEqual(pc.intersection(rings,other),[],label);
}
function floorWitness(walk) {
  const ids=walk.geometry.indices.slice(0,3);
  return [0,2].map(k=>ids.reduce((sum,i)=>sum+walk.geometry.positions[i*3+k]/3,0));
}
function assertRenderedFloors(root) {
  root.updateMatrixWorld(true);
  for(const walk of CIVIC_RAISED_WALKS.filter(w=>newSurfaceIds.has(w.id))) {
    const witness=floorWitness(walk),from=point(witness,.35);
    const hit=new T.Raycaster(from,new T.Vector3(0,-1,0),0,.5).intersectObject(root,true)[0];
    assert.ok(hit,walk.id+' actual floor remains rendered');
    assert.ok(Math.abs(hit.point.y-walk.frame.height)<.003,walk.id+' mesh and authoritative floor heights agree');
    assert.equal(floorHeight(witness,walk.frame.height),walk.frame.height);
  }
}
function sampleSign(root,detail) {
  root.updateMatrixWorld(true);
  let texture;
  for(const face of sign.labels) {
    const out=new T.Vector3(face.outwardEastNorth[0],0,-face.outwardEastNorth[1]);
    const forward=out.clone().negate(),right=forward.clone().cross(new T.Vector3(0,1,0)).normalize();
    const sample=(horizontal,height)=>{
      const target=point(sign.position,sign.centerHeight+height).addScaledVector(right,horizontal);
      // Stay in the real narrow gap: a3m west-eye would start inside the older
      // adjacent building and would not prove this sign's visible first face.
      const hit=new T.Raycaster(target.clone().addScaledVector(out,.65),forward,0,1).intersectObject(root,true)[0];
      assert.ok(hit,face.side+' face is reachable in '+detail);
      assert.ok(Math.abs(hit.point.clone().sub(point(sign.position,sign.centerHeight)).dot(out)
        -(sign.depth/2+(detail==='near'?.001:0)))<.003,'first hit is the board front, not the pole behind it');
      texture=hit.object.material.map;
      if(detail==='near') {
        assert.ok(hit.uv&&hit.uv.x>=style.closeStreetSign[0]-1e-5&&hit.uv.x<=style.closeStreetSign[2]+1e-5);
        assert.ok(hit.uv.y>=style.closeStreetSign[1]-1e-5&&hit.uv.y<=style.closeStreetSign[3]+1e-5);
      } else {
        const colour=hit.object.geometry.attributes.color,expected=new T.Color(sign.textureFreeColour).toArray();
        assert.ok(colour,'distant board keeps its blue vertex colour');
        for(const index of [hit.face.a,hit.face.b,hit.face.c]) for(let k=0;k<3;k++) {
          assert.ok(Math.abs(colour.array[index*3+k]-expected[k])<1e-6,'medium board is blue rather than untextured white');
        }
      }
      return hit.uv;
    };
    const left=sample(-sign.width/4,0),rightUv=sample(sign.width/4,0);
    const bottom=sample(0,-sign.height/4),top=sample(0,sign.height/4);
    if(detail==='near') {
      assert.ok(rightUv.y>left.y,'clockwise atlas lettering reads left-to-right on '+face.side);
      assert.ok(top.x>bottom.x,'clockwise atlas lettering is upright on '+face.side);
    }
  }
  return texture;
}

test('selected Finance Close ground independently clears every native plate, road, old floor and retained solid',()=>{
  assert.equal(context.buildings.length,158);
  assert.equal(ground.sourceId,1764985638); assert.deepEqual(ground.roadIds,[439346944,11691142]);
  assert.equal(ground.currentAppearanceVerified,false); assert.equal(ground.actualInvertBelowRoadVerified,false);
  assert.equal(ground.drainNetworkVerified,false); assert.equal(ground.publicAdmissionVerified,false);
  assert.equal(sign.currentAppearanceVerified,false); assert.equal(sign.positionMeasured,false); assert.equal(sign.publicAdmissionVerified,false);
  const oldSurfaces=CIVIC_ROADSIDE_SURFACES.filter(s=>!newSurfaceIds.has(s.id));
  const newColliderIds=new Set(ground.walks.map(w=>w.frame.id));
  const oldSolids=civicColliders(site).filter(c=>!newColliderIds.has(c.id));
  for(const surface of ground.surfaces) {
    assert.equal(surface.referenceId,'finance-close-junction-ground-2016');
    assert.ok(surface.floorHeight>0&&surface.floorHeight<=.245);
    for(const native of context.buildings) assertNoIntersection(surface.rings,native.geometry.coordinates,surface.id+' native'+native.id);
    for(const mask of masks) if(overlap(bounds(surface.rings),mask.bounds)) assert.deepEqual(pc.intersection(surface.rings,mask.rings),[],surface.id+' road'+mask.id);
    for(const old of oldSurfaces) assertNoIntersection(surface.rings,old.rings,surface.id+' older floor'+old.id);
    for(const old of oldSolids) assertNoIntersection(surface.rings,old.rings,surface.id+' retained solid'+old.id);
    for(const other of ground.surfaces.filter(s=>s!==surface)) assertNoIntersection(surface.rings,other.rings,surface.id+' overlaps '+other.id);
    const sharedWalk=CIVIC_RAISED_WALKS.find(w=>w.id===surface.id);
    assert.ok(sharedWalk); assert.deepEqual(sharedWalk.rings,surface.rings); assert.equal(sharedWalk.frame.height,surface.floorHeight);
    const collider=civicColliders(site).find(c=>c.id===sharedWalk.frame.id);
    assert.ok(collider); assert.equal(collider.height,surface.floorHeight); assert.equal(collider.minHeight,0); assert.equal(collider.pedestrianSurface,true);
  }
  const covers=ground.surfaces.filter(s=>s.role==='loose-cover');
  assert.equal(covers.length,3);
  for(const id of ['west-cover-a','west-cover-b','west-cover-c']) {
    assert.deepEqual(covers.find(s=>s.id.includes(id)).rings,ground.pieces.find(p=>p.id===id).rings,'whole retained cover is not reshaped');
  }
  for(const id of ['north-cover-a','north-cover-b']) {
    const selected=ground.pieces.find(p=>p.id===id),held=ground.heldParts.find(p=>p.id===ground.id+'-'+id);
    assert.ok(held); assert.deepEqual(held.rings,selected.rings);
    assert.ok(masks.some(m=>m.id===11691142&&pc.intersection(selected.rings,m.rings).length),'independent native road mask confirms the hold');
    assert.ok(!ground.surfaceIds.some(s=>s.includes(id)),'road-conflicting cover never becomes a clipped forced fragment');
  }
  assert.equal(ground.actualGeometryVertices,ground.walks.reduce((sum,w)=>sum+w.geometry.positions.length/3,0));
  assert.ok(ground.actualGeometryVertices<=700); assert.deepEqual(ground.geometry.positions,[],'floors are not drawn twice as custom plates');
});

test('actual walker crosses separated covers and gaps, reaches the existing public watch and returns with server-valid heights',()=>{
  const p=physics(),covers=ground.surfaces.filter(s=>s.role==='loose-cover').map(s=>center(s.rings));
  const watch=PRECINCT_ACTIVITIES.find(s=>s.id==='finance-low-frontage-watch'); assert.ok(watch);
  assert.equal(nearPrecinctActivity(watch.position,watch.elevation).id,watch.id); assert.equal(watch.kind,'watch');
  const route=[[-.196724,5.5491645],covers[0],[-.196733,5.5491783],covers[1],[-.1967324,5.549192],covers[2],
    [-.1967315,5.5492058],[-.1967215,5.549207],[-.196727,5.549215],[-.196733,5.54925],
    [watch.position[0],5.54925],watch.position];
  for(const gap of [route[2],route[4],route[6]]) {
    assert.ok(!ground.surfaces.filter(s=>s.role==='loose-cover').some(s=>areaInside(gap,s.rings)));
    assert.equal(floorHeight(gap,.015),.015,'exposed strip stays below separate high covers');
  }
  let position=route[0],elevation=floorHeight(position,0); const elevations=new Set();
  for(const end of [...route.slice(1),...route.slice(0,-1).reverse()]) {
    const start=position,steps=Math.ceil(distanceMetres(start,end)/.12);
    for(let i=1;i<=steps;i++) {
      const target=start.map((v,k)=>v+(end[k]-v)*i/steps); p.refresh(position,true);
      const moved=p.moveWalker(position,target,elevation);
      assert.ok(distanceMetres(moved.position,target)<.025,'connected public route has no invisible lip/sign barrier');
      assert.equal(validatedElevation(position,moved.position,elevation,moved.elevation),moved.elevation);
      assert.equal(floorHeight(moved.position,moved.elevation),moved.elevation);
      position=moved.position; elevation=moved.elevation; elevations.add(Number(elevation.toFixed(3)));
    }
  }
  for(const height of [0,.015,.018,.1,.11,.12,.14]) assert.ok(elevations.has(height),'actual route visits height'+height);
  assert.ok(distanceMetres(position,route[0])<.025); assert.equal(elevation,.018);
});

test('near and authored medium render all shared floor tops and the two visible sign faces with isolated original atlas pixels',()=>{
  let atlas;
  for(const detail of ['near','medium']) {
    const model=createCivicNeighbourhood(site,{detail});
    try {assertRenderedFloors(model.group); const texture=sampleSign(model.group,detail); if(detail==='near')atlas=texture;}
    finally {disposeScene(model.group);}
  }
  assert.ok(atlas); assert.equal(atlas.image.width,1024); assert.equal(atlas.image.height,256);assert.equal(atlas.repeat.y,.5);
  const pixel=(x,y)=>[...atlas.image.data.slice((y*style.width+x)*4,(y*style.width+x)*4+4)];
  assert.deepEqual(pixel(Math.floor(style.solid[0]*style.width),Math.floor(style.solid[1]*style.height)),[255,255,255,255]);
  assert.deepEqual(pixel(0,0),[242,242,242,255],'solar-grid control retains its existing colour');
  assert.deepEqual(pixel(64,0),[240,241,229,255],'old notice border remains');
  assert.deepEqual(pixel(70,4),[34,72,132,255],'old notice background remains');
  assert.deepEqual(pixel(0,64),[211,211,211,255],'old paving mortar slot remains');
  assert.notDeepEqual(pixel(897,58),pixel(898,58),'original ground grain is not a new uniform white slab');
  assert.deepEqual(pixel(58,2),[246,246,233,255],'clockwise original F top-left ink');
  assert.deepEqual(pixel(52,6),[40,87,130,255],'clockwise original F lower-right background');
  assert.equal(sign.held,false); assert.equal(sign.colliders.length,2);
  const p=physics(),offPole=offsetMetres(sign.position,sign.axis[0]*.4,sign.axis[1]*.4);
  p.refresh(offPole,true); assert.equal(p.collision(offPole,.015,0),null,'plaque does not add a wide ground-to-board box');
  assert.equal(p.collision(offPole,.015,1)?.id,sign.id+':plaque');
  assert.equal(p.collision(offPole,.015,2.25),null,'plaque collision ends at its visible cap');
});

test('shipped packed medium retains the separate low floor tops and texture-free blue Finance Close sign',()=>{
  const base=new URL('../public/game/assets/lods/',import.meta.url);
  const header=JSON.parse(readFileSync(new URL('independence-west-south.json',base))),raw=readFileSync(new URL(header.binary,base));
  const buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),root=new T.Group();
  for(const spec of header.meshes) {
    const material=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:!!spec.material.vertexColors,
      color:new T.Color().fromArray(spec.material.color)});
    root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),material));
  }
  try {assertRenderedFloors(root); sampleSign(root,'packed-medium');}
  finally {disposeScene(root);}
});
