import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareFinanceWesternNature} from '../scripts/realism/civic-west-nature.mjs';
import {CIVIC_FINANCE_WEST_NATURE as nature,CIVIC_FINANCE_WEST_ENVIRONMENT as edge} from '../public/game/civic-roadside-map.js';
import {CIVIC_SITES,civicColliders,civicRoadClear} from '../public/game/independence-neighbourhood-data.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres} from '../public/game/motion.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const seed=JSON.parse(readFileSync(new URL('../docs/realism/finance-west-nature.seed.json',import.meta.url))),
 fixture=JSON.parse(readFileSync(new URL('fixtures/independence-neighbourhood-context.json',import.meta.url))),
 site=CIVIC_SITES.find(s=>s.zone===nature.zone),tree=nature.plants[0];
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});

test('one historically bound tree and independent foreground tank preserve uncertainty and bounded original resources',()=>{
 const input=structuredClone(seed),prepared=prepareFinanceWesternNature(input);assert.deepEqual(input,seed);assert.deepEqual(prepared,nature);
 assert.equal(seed.reference.capturedMonth,'2024-09');assert.equal(seed.reference.sourceCurrent,false);
 assert.equal(seed.reference.publishedOn,null);assert.equal(seed.reference.uploadedOn,null);
 assert.equal(nature.currentAppearanceVerified,false);assert.equal(nature.publicAdmissionVerified,false);
 assert.equal(nature.plants.length,1);assert.equal(nature.tank.baseObserved,false);assert.equal(nature.tank.baseHeight,0);
 assert.ok(nature.sourceGaps.some(s=>s.includes('Second/rear tank')));
 assert.ok(nature.counts.nearVertices<=1400);assert.ok(nature.maxHeight<=site.height);
 assert.equal(tree.nearClusters,8);assert.equal(tree.mediumGeometry.positions.length,0);
 assert.equal(tree.geometry.positions.length/3,3*8*3*4);assert.equal(tree.mediumGroups.leaf.positions.length/3,3*60);
 for(const key of ['clusterWidth','clusterHeight'])for(const value of [0,NaN,Infinity,6]){const bad=structuredClone(seed);bad.tree[key]=value;assert.throws(()=>prepareFinanceWesternNature(bad));}
 for(const value of [-1,NaN,3]){const bad=structuredClone(seed);bad.tank.radius=value;assert.throws(()=>prepareFinanceWesternNature(bad));}
});

test('root sits behind the source fence; finite bases exclude native structures, roads and prepared floors without projecting canopy onto pavement',()=>{
 const [east,south]=areaLocal({position:edge.a},tree.position),north=-south,out=east*edge.normal[0]+north*edge.normal[1];
 assert.ok(out>2.7&&out<3.2);assert.ok(out+.51<edge.chain.outset,'basal trunk remains behind chain-link');
 for(const c of nature.groundExclusions){
  for(const b of fixture.buildings)assert.deepEqual(pc.intersection(c.rings,b.geometry.coordinates),[]);
  for(const s of edge.surfaces)assert.deepEqual(pc.intersection(c.rings,s.rings),[],'only low shafts cut grass/soil');
 }
 assert.ok(civicRoadClear(tree.position,.6));assert.ok(civicRoadClear(nature.tank.position,1.6));
 assert.ok(nature.groundExclusions.length<nature.colliders.length/5);
 for(const c of nature.colliders){assert.ok(c.height>c.minHeight&&c.height-c.minHeight<=.751);assert.equal(c.noDoor,true);assert.equal(civicColliders(site).filter(x=>x.id===c.id).length,1);}
 for(const positions of [nature.geometry.positions,tree.groups.wood.positions,tree.mediumGroups.leaf.positions])for(let i=0;i<positions.length;i+=3){
  const [x,z]=areaLocal(site,[positions[i],positions[i+2]]);assert.ok(Math.abs(x)<site.width/2&&Math.abs(z)<site.depth/2,'streaming bound includes the actual canopy');
 }
});

test('actual physics blocks wood/tank bodies while allowing ground beneath their high branches and above their caps',()=>{
 const p=physics();p.refresh(tree.position,true);assert.ok(p.collision(tree.position,.03,0)?.id.includes(tree.id));
 const under=offsetMetres(tree.position,-3,-.4);p.refresh(under,true);assert.equal(p.collision(under,.03,0),null,'high branch has no ground-projected wall');
 p.refresh(nature.tank.position,true);assert.ok(p.collision(nature.tank.position,.03,0)?.id.startsWith(nature.tank.id));
 assert.equal(p.collision(nature.tank.position,.03,3.2),null,'tank has no invisible wall above its top');
});

test('near, authored and shipped medium retain the separate tank top; no extra draw or opaque canopy card is introduced',()=>{
 const header=JSON.parse(readFileSync(new URL('../public/game/assets/lods/independence-west-south.json',import.meta.url))),bytes=readFileSync(new URL('../public/game/assets/lods/independence-west-south.bin',import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
 for(const spec of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
 try{
  const [x,z]=areaLocal(site,offsetMetres(nature.tank.position,.1,.1));
  for(const root of [near.group,medium.group,packed]){
   root.updateMatrixWorld(true);assert.ok(modelCost(root).draws<=18);
   const hits=new T.Raycaster(new T.Vector3(x,3.3,z),new T.Vector3(0,-1,0),0,.4).intersectObject(root,true);
   assert.ok(hits.some(h=>Math.abs(h.point.y-3.1)<.005),'tank top stays at shared model/collider height');
  }
 }finally{for(const root of [near.group,medium.group,packed])disposeScene(root);}
});
