import {projectOnSegment} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {profiledRoadWidth} from '../public/game/road-elevation.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {VALCO_ROADSIDE_PAVING as paving} from '../public/game/valco-roadside-paving-data.js';
import {areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {VALCO_MAIN_FORECOURT as inner} from '../public/game/valco-main-forecourt-data.js';
import {VALCO_PWD_LINK} from '../public/game/valco-pwd-link-data.js';
import {CIVIC_BUILDINGS,CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {CIVIC_ROADSIDE_SURFACES} from '../public/game/civic-roadside-map.js';
import {CIVIC_SITES,civicLocal} from '../public/game/independence-neighbourhood-data.js';
import {createCityLandmark} from '../public/game/city-landmarks.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {validatedElevation,floorHeight} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {disposeScene} from '../public/game/render-utils.js';
const read = file => JSON.parse(fs.readFileSync(file));
const site = CIVIC_SITES.find(s=>s.zone==='west-south');
const mix = (a,b,t) => a.map((v,k)=>v+(b[k]-v)*t);
const centre = rings => rings[0].slice(0,-1).reduce((a,p)=>a.map((v,k)=>v+p[k]/(rings[0].length-1)),[0,0]);
function packed() {
  const file='public/game/assets/lods/'+site.id,header=read(file+'.json'),raw=fs.readFileSync(file+'.bin'),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),group=new T.Group();
  for(const mesh of header.meshes) group.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:mesh.material.side})));
  return group;
}
test('connected coverage retains dated source pins and separates construction cuts from accepted kerb/tree boundaries',()=>{
  const review=read('docs/realism/valco-roadside-paving-review.json'),source=read(review.sourceFile);
  for(const[file,hash]of Object.entries(review.inputs))assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,file);
  assert.ok(review.retainedAreaMetres2>112 && review.retainedAreaMetres2<114);
  assert.ok(review.rawAreaMetres2>266 && review.rawAreaMetres2<268);
  assert.equal(paving.surfaces.length,5);
  assert.equal(source.physicalOuterBoundaryVerified,false);assert.equal(paving.currentConditionAccepted,false);
  assert.equal(paving.raisedKerbBuilt,false);assert.equal(paving.drainBuilt,false);assert.equal(paving.privateAccessAdded,false);
  assert.deepEqual(paving.connectionRoute.at(-1),inner.activity.position);
  assert.equal(read(source.connection.treeHoldSource).independentThirdOrigin.accepted,false);
  assert.match(source.connection.treeWorkHoldBasis,/not an accepted tree/);
});
test('all connected pieces exclude native solids, old paving and the unresolved tree work hold',()=>{
  for(const surface of paving.surfaces){
    assert.deepEqual(pc.intersection(surface.rings,inner.rings),[]);
    assert.deepEqual(pc.intersection(surface.rings,paving.unbuiltTreeWorkHold),[]);
    for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(surface.rings,b.rings),[]);
    for(const older of [...CIVIC_ROADSIDE_SURFACES.filter(s=>s.zone==='west-south'),...VALCO_PWD_LINK.surfaces])assert.deepEqual(pc.intersection(surface.rings,older.rings),[]);
  }
});
test('the continuous road-to-photo route and return preserve floor validation and remain on constructed paving',()=>{
  const context=read('tests/fixtures/independence-neighbourhood-context.json');
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
  const route=[...paving.connectionRoute,...paving.connectionRoute.slice(0,-1).reverse()];
  let position=route[0],height=0;
  for(const destination of route.slice(1)){const from=position;for(let i=1;i<=20;i++){
    const target=mix(from,destination,i/20);physics.refresh(position,true);
    const result=physics.moveWalker(position,target,height);assert.equal(result.blocked,false);
    assert.equal(validatedElevation(position,result.position,height,result.elevation),0);
    assert.ok([inner,...paving.surfaces].some(s=>areaInside(target,s.rings)));
    position=result.position;height=result.elevation;
  }}
  assert.deepEqual(position,route[0]);assert.equal(floorHeight(position,0),0);
});
test('near and shipped surfaces continuously support the full connected route at the retained render offset',()=>{
  const near=createCityLandmark(site).group,far=packed();
  try{for(const group of[near,far]){group.updateMatrixWorld(true);
    for(let n=1;n<paving.connectionRoute.length;n++)for(let i=0;i<=10;i++){
      const p=mix(paving.connectionRoute[n-1],paving.connectionRoute[n],i/10),[x,z]=civicLocal(site,p);
      const hit=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.31).intersectObject(group,true)[0];
      assert.ok(hit);assert.ok(Math.abs(hit.point.y-.017)<1e-4);
    }
  }}finally{disposeScene(near);disposeScene(far);}
});
test('offline texture cells preserve the original paver scale and never sample outside their atlas slot',()=>{
  const sx=111320*Math.cos(inner.rings[0][0][1]*Math.PI/180);
  for(const surface of paving.surfaces){
    const[A,B,,D]=surface.uvFrame,u=[(B[0]-A[0])*sx,(B[1]-A[1])*111320],v=[(D[0]-A[0])*sx,(D[1]-A[1])*111320],det=u[0]*v[1]-u[1]*v[0];
    assert.ok(Math.abs(Math.hypot(...u)-14.1165)<.001);assert.ok(Math.abs(Math.hypot(...v)-8)<.001);
    for(const p of surface.rings.flat()){
      const x=(p[0]-A[0])*sx,y=(p[1]-A[1])*111320,a=(x*v[1]-y*v[0])/det,b=(u[0]*y-u[1]*x)/det;
      assert.ok(a>=-1e-7&&a<=1+1e-7&&b>=-1e-7&&b<=1+1e-7);
    }
  }
});

test('paving stays beyond the carriageway at native joins as well as along straight segments',()=>{
  const road=CIVIC_ROADS.find(r=>r.id===514454853),width=profiledRoadWidth(road.id,roadWidth(road.class));
  for(const surface of paving.surfaces)for(const ring of surface.rings)for(let i=1;i<ring.length;i++)for(const t of[0,.25,.5,.75,1]){
    const p=mix(ring[i-1],ring[i],t),margin=Math.min(...road.coordinates.slice(1).map((b,j)=>projectOnSegment(p,road.coordinates[j],b).distance))-width/2;
    assert.ok(margin>=.32-1e-5,JSON.stringify({p,margin}));
  }
});
