import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../public/game/three.module.js';
import {CIVIC_FINANCE_WEST_ENVIRONMENT as edge,CIVIC_RAISED_WALKS,CIVIC_ROADSIDE_SURFACES} from '../public/game/civic-roadside-map.js';
import {CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres,distanceMetres} from '../public/game/motion.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {PRECINCT_ACTIVITIES,nearPrecinctActivity} from '../public/game/precinct-life.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';

const fixture=JSON.parse(readFileSync(new URL('fixtures/independence-neighbourhood-context.json',import.meta.url)));
const site=CIVIC_SITES.find(s=>s.zone===edge.zone),at=(u,v)=>offsetMetres(edge.a,edge.axis[0]*u+edge.normal[0]*v,edge.axis[1]*u+edge.normal[1]*v);
const vec=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});

test('selected historical edge registers each visible boundary and shared floor once without private admission',()=>{
  const colliders=civicColliders(site);
  for(const c of edge.colliders){const actual=colliders.filter(x=>x.id===c.id);assert.equal(actual.length,1);assert.deepEqual(actual[0].rings,c.rings);assert.equal(actual[0].height,c.height);assert.equal(actual[0].minHeight,0);assert.equal(actual[0].noDoor,true);}
  for(const s of edge.surfaces){
    assert.equal(CIVIC_ROADSIDE_SURFACES.filter(x=>x.id===s.id).length,1);
    const walks=CIVIC_RAISED_WALKS.filter(x=>x.id===s.id);assert.equal(walks.length,1);assert.deepEqual(walks[0].rings,s.rings);assert.equal(walks[0].frame.height,s.floorHeight);
  }
  assert.equal(edge.publicAdmissionVerified,false);assert.equal(edge.currentAppearanceVerified,false);
  assert.equal(edge.colliders.length,28);assert.equal(edge.surfaces.length,5);
  for(const p of [...edge.colliders,...edge.surfaces].flatMap(c=>c.rings.flat())){const[x,z]=areaLocal(site,p);assert.ok(Math.abs(x)<=site.width/2&&Math.abs(z)<=site.depth/2,'streaming extent contains the selected edge');}
});

test('actual walker approaches along the public kerb, reaches the watch and returns with authoritative heights; fence remains finite',()=>{
  const p=physics(),watch=PRECINCT_ACTIVITIES.find(x=>x.id===edge.publicWatch.id);assert.ok(watch);assert.equal(watch.kind,'watch');assert.equal(nearPrecinctActivity(watch.position,watch.elevation).id,watch.id);
  const route=[at(2,7.5),at(2,5.1),watch.position,at(edge.length-2,5.1)],visited=new Set();let position=route[0],elevation=floorHeight(position,0);
  for(const end of [...route.slice(1),...route.slice(0,-1).reverse()]){
    const start=position,steps=Math.ceil(distanceMetres(start,end)/.12);
    for(let i=1;i<=steps;i++){
      const target=start.map((v,k)=>v+(end[k]-v)*i/steps);p.refresh(position,true);const moved=p.moveWalker(position,target,elevation);
      assert.ok(distanceMetres(moved.position,target)<.025,'public path has no invisible fence/lip');assert.equal(validatedElevation(position,moved.position,elevation,moved.elevation),moved.elevation);
      position=moved.position;elevation=moved.elevation;visited.add(Number(elevation.toFixed(3)));
    }
  }
  assert.ok(visited.has(.12));assert.ok(visited.has(0));assert.ok(distanceMetres(position,route[0])<.025);
  for(const [u,v,kind]of [[1,0,'white-wall'],[1,edge.chain.outset,'chain-bay']]){const q=at(u,v);p.refresh(q,true);assert.ok(p.collision(q,.015,0)?.id.includes(kind));assert.equal(p.collision(q,.015,1.55),null,'no invisible wall above the visible boundary');}
  assert.equal(nearPrecinctActivity(watch.position,0),null,'raised watch cannot activate from a different floor');
});

function verifyGround(root){
  root.updateMatrixWorld(true);
  for(const s of edge.surfaces){
    const walk=edge.walks.find(w=>w.id===s.id),ids=walk.geometry.indices.slice(0,3),p=[0,2].map(k=>ids.reduce((n,i)=>n+walk.geometry.positions[i*3+k]/3,0));
    assert.ok(areaInside(p,s.rings));const hits=new T.Raycaster(vec(p,.6),new T.Vector3(0,-1,0),0,1).intersectObject(root,true);
    assert.ok(hits.some(hit=>Math.abs(hit.point.y-s.floorHeight)<1e-5),'visible top matches declared floor '+s.id);
  }
}

test('actual near and medium meshes keep floor tops; alpha wire occupies only its reserved atlas slot and adds no draw',()=>{
  for(const detail of ['near','medium']){
    const model=createCivicNeighbourhood(site,{detail});
    try{
      verifyGround(model.group);assert.ok(modelCost(model.group).draws<=18);
      let atlas;model.group.traverse(o=>{if(o.material?.userData.civicStreetSolarPaint)atlas=o.material.map;});assert.ok(atlas);
      const pixel=(x,y)=>[...atlas.image.data.slice((y*style.width+x)*4,(y*style.width+x)*4+4)];
      assert.ok(pixel(896,24)[3]/255*.5>.45,'bilinear midpoint of diagonal wire texels stays connected above the shared alpha threshold');assert.deepEqual(pixel(897,24),[255,255,255,0]);
      assert.deepEqual(pixel(921,115),[255,255,255,255]);assert.equal(pixel(896,32)[3],255);assert.equal(pixel(896,23)[3],255);
      assert.ok(edge.mediumGeometry.uv.every((v,i)=>v===style.solid[i%2]),'medium cannot turn chain mesh into a solid alpha-less rectangle');
    }finally{disposeScene(model.group);}
  }
});

test('shipped packed medium retains the selected raised ground instead of simplifying its clipped holes away',()=>{
  const header=JSON.parse(readFileSync(new URL('../public/game/assets/lods/independence-west-south.json',import.meta.url))),bytes=readFileSync(new URL('../public/game/assets/lods/independence-west-south.bin',import.meta.url));
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),root=new T.Group();
  for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  try{verifyGround(root);}finally{disposeScene(root);}
});
