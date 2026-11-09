import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareOppositeApron} from '../scripts/realism/civic-opposite-apron.mjs';
import {CIVIC_FINANCE_OPPOSITE as office,CIVIC_ROADSIDE_SURFACES,CIVIC_RAISED_WALKS} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {sidewalkMove,roadIntrusion} from '../public/game/pedestrian-paths.js';
import {offsetMetres,distanceMetres,bearingTo} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const source=read('tests/fixtures/independence-neighbourhood-context.json'),seed=read('docs/realism/osu-civic-roadside-survey.json').financeOppositeOffice.apron,apron=office.apron,boundary=office.boundary,site=CIVIC_SITES.find(s=>s.zone==='west-south');
const angle=bearingTo(boundary.a,boundary.b)*Math.PI/180,axis=[Math.sin(angle),Math.cos(angle)],normal=[-axis[1],axis[0]];
const at=(u,v)=>offsetMetres(boundary.a,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
const center=r=>r[0].slice(0,-1).reduce((n,p)=>n.map((v,k)=>v+p[k]/(r[0].length-1)),[0,0]);
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z)};
const roads=CIVIC_ROADS.map(r=>({roadId:r.id,line:r.coordinates,roadClass:r.class,width:roadWidth(r.class)}));
const roadMasks=CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((end,i)=>{
  const a=r.coordinates[i],dx=(end[0]-a[0])*110800,dy=(end[1]-a[1])*111320,L=Math.hypot(dx,dy),w=(roadWidth(r.class)+.4)/2,n=[-dy/L*w,dx/L*w];
  return [[offsetMetres(a,...n),offsetMetres(end,...n),offsetMetres(end,...n.map(x=>-x)),offsetMetres(a,...n.map(x=>-x)),offsetMetres(a,...n)]];
}));

test('selected concrete keeps its historical limits, finite allowance and whole-piece exclusions',()=>{
  const before=structuredClone(seed),built=prepareOppositeApron(seed,boundary,[]);
  assert.deepEqual(seed,before);assert.deepEqual(built.surfaces,apron.surfaces);assert.equal(apron.surfaces.length,3);assert.equal(apron.held.length,0);
  assert.equal(apron.retainedAreaM2,5.5698);assert.equal(apron.currentAppearanceVerified,false);assert.equal(apron.publicAdmissionVerified,false);assert.equal(apron.noDrainInvertOrNetworkInferred,true);
  assert.equal(apron.rawVertices,75);assert.ok(apron.rawVertices<=seed.maxVertices);
  const held=prepareOppositeApron(seed,boundary,[apron.surfaces[0].rings]);
  assert.equal(held.surfaces.length,2);assert.equal(held.held.length,1);assert.deepEqual(held.held[0].rings,apron.surfaces[0].rings);
  for(const patch of [{sourceId:1},{currentAppearanceVerified:true},{maxVertices:1},{maxVertices:10000},{pieces:[{...seed.pieces[0],height:-.1}]},{pieces:[{...seed.pieces[0],height:1}]},{pieces:[{...seed.pieces[0],localRing:[[0,0],[1,0],[1,1],[0,0]]}]}])
    assert.throws(()=>prepareOppositeApron({...seed,...patch},boundary,[]),/Finance office apron/);
});

test('each slab has one matching floor/collider and excludes native roads, buildings and retained ground',()=>{
  const other=CIVIC_ROADSIDE_SURFACES.filter(s=>!apron.surfaceIds.includes(s.id));
  for(const surface of apron.surfaces){
    for(const mask of [...CIVIC_BUILDINGS.map(b=>b.rings),...roadMasks,...boundary.colliders.map(c=>c.rings),...other.map(s=>s.rings)])assert.deepEqual(pc.intersection(surface.rings,mask),[]);
    const walks=CIVIC_RAISED_WALKS.filter(w=>w.id===surface.id);assert.equal(walks.length,1);const walk=walks[0];
    assert.deepEqual(walk.rings,surface.rings);assert.equal(walk.frame.height,surface.floorHeight);assert.equal(walk.navigation.surfaces[0].y,surface.floorHeight);
    const colliders=civicColliders(site).filter(c=>c.id===walk.frame.id);assert.equal(colliders.length,1);assert.deepEqual(colliders[0].rings,surface.rings);assert.equal(colliders[0].height,surface.floorHeight);assert.equal(colliders[0].pedestrianSurface,true);
    const p=center(surface.rings);assert.deepEqual(precinctFloors(p),[surface.floorHeight]);assert.equal(validatedElevation(p,p,0,surface.floorHeight),surface.floorHeight,'an old ground-level checkpoint can adopt the reachable slab without resetting its position');
  }
});

test('public approach crosses slabs and the retained seam with authoritative pedestrian elevations',()=>{
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>source.buildings,isSourceLoaded:()=>true});
  let position=at(2.8,.8),elevation=0,max=0,seam=false;
  for(let u=2.83;u<15;u+=.03){
    const target=at(u,.8);physics.refresh(position,true);const result=sidewalkMove(position,target,physics,roads,elevation);
    assert.ok(distanceMetres(target,result.position)<.003);assert.equal(roadIntrusion(result.position,roads),0);
    assert.equal(validatedElevation(position,result.position,elevation,result.elevation),result.elevation);
    if(u>5.32&&u<5.40){assert.equal(result.elevation,0);seam=true}
    max=Math.max(max,result.elevation);position=result.position;elevation=result.elevation;
  }
  assert.ok(max>=.1);assert.ok(seam);assert.equal(elevation,0);
  assert.equal(floorHeight(at(9,.8),0),0,'unknown ground between selected pieces is not filled');
});

test('near, authored and actual shipped slabs retain their shared top and chipped footprint',()=>{
  const header=read('public/game/assets/lods/independence-west-south.json'),bytes=readFileSync(new URL('../public/game/assets/lods/'+header.binary,import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
  for(const spec of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
  try{for(const group of [near.group,medium.group,packed]){
    group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);
    for(const surface of apron.surfaces){
      const hits=new T.Raycaster(vector(center(surface.rings),surface.floorHeight+.04),new T.Vector3(0,-1,0),0,.07).intersectObject(group,true);
      assert.ok(hits.some(h=>Math.abs(h.point.y-surface.floorHeight)<.006),(group===near.group?'near':group===medium.group?'authored':'packed')+' actual mesh top equals the shared step height');
    }
    const gap=new T.Raycaster(vector(at(5.36,.8),.14),new T.Vector3(0,-1,0),0,.13).intersectObject(group,true);
    assert.ok(!gap.some(h=>h.point.y>.025),'the unfilled seam survives authored and packed geometry');
  }}finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed)}
});
