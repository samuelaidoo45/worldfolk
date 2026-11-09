import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareOfficeCanopy} from '../scripts/realism/civic-office-canopy.mjs';
import {CIVIC_FINANCE_OPPOSITE as office,CIVIC_RAISED_WALKS} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {offsetMetres,distanceMetres} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const source=read('tests/fixtures/independence-neighbourhood-context.json'),seed=read('docs/realism/osu-civic-roadside-survey.json').financeOppositeOffice.roadsideCanopy,canopy=office.roadsideCanopy,b=CIVIC_BUILDINGS.find(b=>b.id===canopy.sourceId),site=CIVIC_SITES.find(s=>s.zone==='west-south');
const sample=poly=>poly.reduce((a,p)=>a.map((v,k)=>v+p[k]/poly.length),[0,0,0]);
const vector=p=>{const[x,z]=areaLocal(site,[p[0],p[2]]);return new T.Vector3(x,p[1],z)};
const roadMasks=CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((end,i)=>{
  const a=r.coordinates[i],dx=(end[0]-a[0])*110800,dy=(end[1]-a[1])*111320,L=Math.hypot(dx,dy),w=(roadWidth(r.class)+.4)/2,n=[-dy/L*w,dx/L*w];
  return [[offsetMetres(a,...n),offsetMetres(end,...n),offsetMetres(end,...n.map(x=>-x)),offsetMetres(a,...n.map(x=>-x)),offsetMetres(a,...n)]];
}));

test('low roof binds only the native source-visible faces, with bounded historical estimates',()=>{
  const before=structuredClone(seed),built=prepareOfficeCanopy(seed,b,[]);assert.deepEqual(seed,before);assert.deepEqual(built,canopy);
  assert.deepEqual(canopy.faceIndices,[3,0]);assert.equal(canopy.sourceId,585974960);assert.equal(canopy.currentAppearanceVerified,false);assert.equal(canopy.publicAdmissionVerified,false);assert.equal(canopy.walkable,false);
  assert.equal(canopy.surfaces.length,4);assert.equal(canopy.rawVertices,60);assert.ok(canopy.rawVertices<=seed.maxVertices);assert.equal(canopy.colliders.length,32);
  assert.ok(!CIVIC_RAISED_WALKS.some(w=>w.id.startsWith(canopy.id)),'a visible roof creates no walkable platform');
  for(const patch of [{id:undefined},{referenceId:undefined},{sourceId:1},{depths:[1,50]},{faceIndices:[0,2]},{outerHeight:0},{bandRise:.001},{maxVertices:1},{currentAppearanceVerified:true}])
    assert.throws(()=>prepareOfficeCanopy({...seed,...patch},b,[]),/Finance low canopy/);
});

test('roof projection preserves native buildings/lanes and its finite conservative ceiling envelopes',()=>{
  assert.deepEqual(b.rings,source.buildings.find(f=>f.id===b.id).geometry.coordinates);
  for(const rings of canopy.footprint)for(const mask of [...CIVIC_BUILDINGS.map(b=>b.rings),...roadMasks,...office.boundary.colliders.map(c=>c.rings)])assert.deepEqual(pc.intersection(rings,mask),[]);
  assert.throws(()=>prepareOfficeCanopy(seed,b,canopy.footprint),/conflict/,'a conflicting roof is never moved through a native lane');
  for(const c of canopy.colliders){
    assert.ok(c.minHeight>=seed.outerHeight-seed.thickness-1e-8);assert.ok(c.height<=seed.innerHeight+1e-8);
    assert.ok(c.height-c.minHeight<=seed.bandRise+seed.thickness+1e-8);assert.equal(c.noDoor,true);
    const matches=civicColliders(site).filter(x=>x.id===c.id);assert.equal(matches.length,1);assert.deepEqual(matches[0].rings,c.rings);
  }
});

test('ground and space above the slope remain clear while the visible ceiling is solid',()=>{
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>source.buildings,isSourceLoaded:()=>true});
  for(const poly of canopy.surfaces){
    const p=sample(poly),point=[p[0],p[2]];physics.refresh(point,true);
    assert.equal(physics.collision(point,.015,0),null,'no invisible full-height roof box');
    assert.equal(physics.collision(point,.015,p[1]+.12),null,'clear above the local roof band');
    assert.ok(physics.collision(point,.015,p[1]-.04)?.id.startsWith(canopy.id),'roof thickness remains an obstacle');
    assert.deepEqual(precinctFloors(point),[0]);assert.equal(validatedElevation(point,point,0,p[1]),null,'the roof is not an authorised walking height');
  }
  for(const [i,f] of canopy.frames.entries()){
    const at=t=>{const p=f.a.map((v,k)=>v+(f.b[k]-v)*t);return offsetMetres(p,f.normal[0]*seed.depths[i]*.65,f.normal[1]*seed.depths[i]*.65)};
    let position=at(.2),height=0;physics.refresh(position,true);
    for(let t=.21;t<=.8;t+=.01){const target=at(t),moved=physics.moveWalker(position,target,height);assert.ok(distanceMetres(target,moved.position)<.005);assert.equal(moved.elevation,0);position=moved.position;height=moved.elevation}
  }
});

test('actual near, authored and shipped roofs retain both sloped top and underside',()=>{
  const header=read('public/game/assets/lods/independence-west-south.json'),bytes=readFileSync(new URL('../public/game/assets/lods/'+header.binary,import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
  for(const spec of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
  try{for(const group of [near.group,medium.group,packed]){
    group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);
    for(const poly of canopy.surfaces){const p=sample(poly),from=vector(p);
      const down=new T.Raycaster(from.clone().add(new T.Vector3(0,.05,0)),new T.Vector3(0,-1,0),0,.09).intersectObject(group,true);
      const up=new T.Raycaster(from.clone().add(new T.Vector3(0,-seed.thickness-.05,0)),new T.Vector3(0,1,0),0,.09).intersectObject(group,true);
      const detail=group===near.group?'near':group===medium.group?'authored':'packed';
      assert.ok(down.some(h=>Math.abs(h.point.y-p[1])<.006),detail+' top follows the authored slope');
      assert.ok(up.some(h=>Math.abs(h.point.y-(p[1]-seed.thickness))<.006),detail+' real underside leaves ground clear');
    }
  }}finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed)}
});
