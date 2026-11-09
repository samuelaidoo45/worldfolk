import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareOppositeOffice} from '../scripts/realism/civic-opposite-office.mjs';
import {CIVIC_FINANCE_OPPOSITE as office,CIVIC_FINANCE_LOW as low} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {sidewalkMove} from '../public/game/pedestrian-paths.js';
import {offsetMetres,distanceMetres,bearingTo} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const survey=read('docs/realism/osu-civic-roadside-survey.json'),seed=survey.financeOppositeOffice,b=CIVIC_BUILDINGS.find(b=>b.id===585974960),site=CIVIC_SITES.find(s=>s.zone==='west-south'),boundary=office.boundary;
const native=read('tests/fixtures/independence-neighbourhood-context.json');
const angle=bearingTo(boundary.a,boundary.b)*Math.PI/180,axis=[Math.sin(angle),Math.cos(angle)],normal=[-axis[1],axis[0]];
const at=(u,v)=>offsetMetres(boundary.a,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z)};
const roads=CIVIC_ROADS.map(r=>({roadId:r.id,line:r.coordinates,roadClass:r.class,width:roadWidth(r.class)}));
const masks=CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((end,i)=>{
  const a=r.coordinates[i],dx=(end[0]-a[0])*110800,dy=(end[1]-a[1])*111320,L=Math.hypot(dx,dy),w=(roadWidth(r.class)+.4)/2,n=[-dy/L*w,dx/L*w];
  return [[offsetMetres(a,...n),offsetMetres(end,...n),offsetMetres(end,...n.map(x=>-x)),offsetMetres(a,...n.map(x=>-x)),offsetMetres(a,...n)]];
}));

test('selected office wall retains native identity, source uncertainty and unchanged upper building',()=>{
  assert.equal(boundary.sourceId,b.id);assert.equal(boundary.referenceId,'finance-opposite-hip-office-2016');
  assert.equal(boundary.currentAppearanceVerified,false);assert.equal(boundary.publicAdmissionVerified,false);
  assert.deepEqual(b.rings,native.buildings.find(f=>f.id===b.id).geometry.coordinates);
  assert.ok(boundary.length>18&&boundary.length<19);assert.equal(boundary.panels.length,7);assert.equal(boundary.heldPanels.length,0);
  const original=structuredClone(seed);delete original.boundary;delete original.apron;delete original.roadsideCanopy;const upper=prepareOppositeOffice(original,b);
  for(const key of ['positions','colors','uv','indices'])assert.deepEqual(office.geometry[key].slice(0,upper.geometry[key].length),upper.geometry[key]);
  assert.deepEqual(office.units,upper.units);assert.ok(boundary.geometry.positions.length/3<=420);
  for(const patch of [{bayWidth:0},{sourceId:1},{a:[-.21,5.55]},{openPanels:[0]},{currentAppearanceVerified:true},{publicAdmissionVerified:true}])
    assert.throws(()=>prepareOppositeOffice({...seed,boundary:{...seed.boundary,...patch}},b),/bounded native/);
});

test('complete wall bays respect native buildings, carriageways and adjoining pharmacy ownership',()=>{
  const obstacles=[...CIVIC_BUILDINGS.map(b=>b.rings),...masks,...low.boundary.colliders.map(c=>c.rings)];
  for(const collider of boundary.colliders){
    for(const mask of obstacles)assert.deepEqual(pc.intersection(collider.rings,mask),[]);
    const all=civicColliders(site).filter(c=>c.id===collider.id);assert.equal(all.length,1);assert.deepEqual(all[0].rings,collider.rings);assert.equal(all[0].noDoor,true);
  }
  const blocked=boundary.panels[0].rings,revised=prepareOppositeOffice(seed,b,[blocked]).boundary;
  assert.ok(revised.heldPanels.some(p=>p.reason==='native-building-or-lane-intersection'));
  assert.ok(revised.panels.length<boundary.panels.length);
  for(const c of revised.colliders)assert.deepEqual(pc.intersection(c.rings,blocked),[],'conflicting bays are held, never shifted or thin-clipped');
  assert.deepEqual(revised.a,boundary.a);assert.deepEqual(revised.b,boundary.b);
});

test('visible wall and finite collision agree while the public street-side approach stays connected',()=>{
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>native.buildings,isSourceLoaded:()=>true});
  const panel=boundary.panels[3],mid=panel.a.map((v,k)=>(v+panel.b[k])/2);physics.refresh(mid,true);
  assert.ok(physics.collision(mid,.015,0)?.id.startsWith(boundary.id));assert.equal(physics.collision(mid,.015,1.6),null);
  const across=physics.moveWalker(at(boundary.length/2,.8),at(boundary.length/2,-.8),0);
  assert.equal(across.blocked,true);assert.ok(distanceMetres(across.position,at(boundary.length/2,-.8))>.5,'the visible wall cannot be walked through');
  let position=at(.4,.9),height=0;
  for(let u=.5;u<boundary.length-.4;u+=.1){
    const target=at(u,.9),result=sidewalkMove(position,target,physics,roads,height);
    assert.ok(distanceMetres(target,result.position)<.005,'existing native carriageway and the boundary leave a continuous public-side route');
    assert.equal(validatedElevation(position,result.position,height,result.elevation),result.elevation);
    position=result.position;height=result.elevation;
  }
  assert.deepEqual(precinctFloors(mid),[0],'a new vertical boundary invents no walkable floor');
  for(const detail of ['near','medium']){
    const model=createCivicNeighbourhood(site,{detail});
    try{model.group.updateMatrixWorld(true);assert.ok(modelCost(model.group).draws<=18);
      const hits=new T.Raycaster(vector(mid,1.55),new T.Vector3(0,-1,0),0,.2).intersectObject(model.group,true);
      assert.ok(hits.some(h=>Math.abs(h.point.y-boundary.height)<.003),detail+' actual selected wall top matches collision');
    }finally{disposeScene(model.group)}
  }
});

test('shipped distant asset retains the selected wall and red-pier top envelopes',()=>{
  const header=read('public/game/assets/lods/independence-west-south.json'),bytes=readFileSync(new URL('../public/game/assets/lods/'+header.binary,import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),group=new T.Group();
  for(const spec of header.meshes)group.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  try{group.updateMatrixWorld(true);
    for(const c of boundary.colliders){
      const ring=c.rings[0],mid=ring.slice(0,-1).reduce((n,p)=>n.map((v,k)=>v+p[k]/(ring.length-1)),[0,0]);
      const hits=new T.Raycaster(vector(mid,c.height+.08),new T.Vector3(0,-1,0),0,.12).intersectObject(group,true);
      assert.ok(hits.some(h=>Math.abs(h.point.y-c.height)<.006),'actual decoded wall/pier top survives packing');
    }
  }finally{disposeScene(group)}
});
