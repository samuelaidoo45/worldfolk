import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareCivicFeatherPalm} from '../scripts/realism/civic-feather-palm.mjs';
import {prepareFinanceBoundaryNature} from '../scripts/realism/civic-finance-boundary-nature.mjs';
import {CIVIC_FINANCE_BOUNDARY_NATURE as nature,CIVIC_FINANCE_BOUNDARY_GROUND as ground,CIVIC_FINANCE_COMPOUND_WALL as wall} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaInside,areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres,distanceMetres,projectOnSegment} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const seed=read('docs/realism/finance-boundary-nature.seed.json'),site=CIVIC_SITES.find(s=>s.zone==='finance');
const fixture=read('tests/fixtures/independence-neighbourhood-context.json');
const at=(u,v)=>offsetMetres(wall.a,wall.axis[0]*u+wall.normal[0]*v,wall.axis[1]*u+wall.normal[1]*v);
const point=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};

test('source-bound nature is immutable, dated, bounded and retains two distinct public-side trees',()=>{
  const before=structuredClone({seed,wall});assert.deepEqual(prepareFinanceBoundaryNature(seed,wall),nature);assert.deepEqual({seed,wall},before);
  assert.equal(seed.reference.capturedMonth,'2016-01');assert.equal(seed.reference.capturedOn,null);assert.equal(seed.reference.publishedOn,null);assert.equal(seed.reference.uploadedOn,null);assert.equal(seed.reference.sourceCurrent,false);
  assert.equal(nature.currentAppearanceVerified,false);assert.equal(nature.publicAdmissionVerified,false);assert.notDeepEqual(nature.palm.position,nature.shade.position);
  assert.equal(nature.groundExclusions.length,2);assert.ok(nature.geometry.positions.length/3<=2200);assert.ok(nature.mediumGeometry.positions.length/3<nature.geometry.positions.length/3);assert.ok(nature.geometry.positions.every(Number.isFinite));
  const palm=prepareCivicFeatherPalm({...seed.palm,position:nature.palm.position});assert.equal(palm.flexibleFoliageSolid,false);assert.ok(palm.geometry.positions.length/3<=1800);
  for(const override of [{shaftHeight:0},{height:50},{radius:10},{fronds:500},{heading:NaN},{position:[181,5]},{position:[0,90]}])assert.throws(()=>prepareCivicFeatherPalm({...seed.palm,position:nature.palm.position,...override}));
  const bad=structuredClone(seed);bad.palm.localPosition=[2,4];assert.throws(()=>prepareFinanceBoundaryNature(bad,wall),/strip/);
});

test('only finite source wood excludes the ground, retaining native routes and exact root holes',()=>{
  for(const root of nature.groundExclusions){
    assert.ok(root.minHeight<.245);for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(root.rings,b.rings),[],'root cannot be forced into native building'+b.id);
    for(const c of wall.colliders)assert.deepEqual(pc.intersection(root.rings,c.rings),[],'root retains the existing boundary');
    for(const r of CIVIC_ROADS)for(let i=1;i<r.coordinates.length;i++)for(const p of root.rings[0])assert.ok(projectOnSegment(p,r.coordinates[i-1],r.coordinates[i]).distance>roadWidth(r.class)/2+.2,'source root clears the retained native road');
    for(const surface of ground.surfaces)assert.deepEqual(pc.intersection(root.rings,surface.rings),[],'floor has a real root cutout');
  }
  const soil=ground.surfaces.find(s=>s.role==='bare-apron');assert.ok(soil.rings.length>=3,'both root holes remain in the selected bare strip');
  for(const p of [nature.palm.position,nature.shade.position])assert.equal(areaInside(p,soil.rings),false);
  const shapes=civicColliders(site);for(const c of nature.colliders){assert.ok(shapes.some(s=>s.id===c.id));assert.ok(Number.isFinite(c.minHeight)&&Number.isFinite(c.height)&&c.height>c.minHeight);}
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});physics.refresh(nature.palm.position,true);
  for(const previous of [nature.palm.position,nature.shade.position]){
    const unchanged=[...previous];physics.refresh(previous,true);const open=physics.findOpen(previous,.7);
    assert.deepEqual(previous,unchanged,'saved input coordinates are not mutated');assert.ok(distanceMetres(previous,open)<=2.401);assert.equal(physics.collision(open,.7),null);
    const projected=projectOnSegment(open,wall.a,wall.b).position,east=(open[0]-projected[0])*111320*Math.cos(open[1]*Math.PI/180),north=(open[1]-projected[1])*111320;
    assert.ok(east*wall.normal[0]+north*wall.normal[1]>.9,'old blocked walkers recover on the public side, never into the private compound');
  }
  physics.refresh(nature.palm.position,true);
  assert.ok(physics.collision(nature.palm.position,.08,0));assert.equal(physics.collision(nature.palm.position,.08,15.2),null,'the high flexible crown is not an infinite collision column');
});

test('the public walking detour passes both trees and returns with server-valid floor heights',()=>{
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});
  const route=[at(28,2.5),at(25.3,1.8),at(22,1.8),at(19.6,1.8),wall.publicPhoto.position,wall.publicArrival.position,at(16,2.5),at(28,2.5)];
  let position=route[0],height=floorHeight(position,0);
  for(const end of route.slice(1)){const start=position,n=Math.ceil(distanceMetres(start,end)/.12);for(let i=1;i<=n;i++){
    const q=start.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const moved=physics.moveWalker(position,q,height);
    assert.ok(distanceMetres(q,moved.position)<.025,'the public detour remains usable');assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;
  }}
  assert.ok(distanceMetres(position,route[0])<.01);
});

test('actual near, authored and decoded distant models retain tall shaft/crown identity within streaming and resource limits',()=>{
  const header=read('public/game/assets/lods/independence-finance.json'),bytes=readFileSync(new URL('../public/game/assets/lods/independence-finance.bin',import.meta.url)),packed=new T.Group(),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  for(const mesh of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
  try{for(const group of [near.group,medium.group,packed]){
    group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);
    for(const root of [nature.palm.position,nature.shade.position]){
      // Probe inside the lower shaft, above its bottom cap. A retained flat
      // earth top at0.018m would be a hit even when hidden inside the tree.
      const hits=new T.Raycaster(point(root,.04),new T.Vector3(0,-1,0),0,.027).intersectObject(group,true);
      assert.equal(hits.length,0,'actual near/packed bare ground preserves the root hole rather than drawing through the shaft');
    }
    // A sideways ray at half-shaft height must hit the observed public tree,
    // not a generic seven-metre palm elsewhere in the compound.
    const target=point(nature.palm.position,9),origin=target.clone().add(new T.Vector3(.8,0,0));
    assert.ok(new T.Raycaster(origin,new T.Vector3(-1,0,0),0,1.6).intersectObject(group,true).length,'tall shaft survives the selected model detail');
    const angle=10*Math.PI/180,radial=new T.Vector3(Math.sin(angle),0,Math.cos(angle));
    const rounded=new T.Raycaster(target.clone().addScaledVector(radial,.8),radial.clone().negate(),0,1.6).intersectObject(group,true)[0];
    assert.ok(rounded?.normal,'shaft keeps interpolated surface normals');
    const actualRadial=rounded.point.clone().sub(target);actualRadial.y=0;actualRadial.normalize();
    assert.ok(rounded.normal.clone().normalize().dot(actualRadial)>.998,'shaft shades round rather than one flat normal for each side');
    let crownVertices=0;group.traverse(mesh=>{const p=mesh.geometry?.attributes.position;if(!p)return;for(let i=0;i<p.count;i++){const q=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);if(q.y>15&&Math.hypot(q.x-target.x,q.z-target.z)<4.8)crownVertices++;}});assert.ok(crownVertices>20,'actual crown remains above the tall shaft at the bound street position');
  }}finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
  for(const geometry of [nature.geometry,nature.mediumGeometry])for(let i=0;i<geometry.positions.length;i+=3){const[x,z]=areaLocal(site,[geometry.positions[i],geometry.positions[i+2]]);assert.ok(Math.abs(x)<site.width/2&&Math.abs(z)<site.depth/2&&geometry.positions[i+1]<=site.height,'tree enters streaming with its entire crown');}
});
