import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {CIVIC_FINANCE_LOW as low,CIVIC_RAISED_WALKS,CIVIC_ROADSIDE_SURFACES} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders,civicRoadClear} from '../public/game/independence-neighbourhood-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {distanceMetres,offsetMetres} from '../public/game/motion.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {PRECINCT_ACTIVITIES,nearPrecinctActivity} from '../public/game/precinct-life.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {disposeScene} from '../public/game/render-utils.js';
const context=JSON.parse(readFileSync(new URL('fixtures/independence-neighbourhood-context.json',import.meta.url))),site=CIVIC_SITES.find(s=>s.zone===low.zone),building=CIVIC_BUILDINGS.find(b=>b.id===low.sourceId);
const at=(f,v)=>offsetMetres(low.boundary.a,low.axis[0]*low.boundary.length*f+low.normal[0]*v,low.axis[1]*low.boundary.length*f+low.normal[1]*v);
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});

test('low frontage preserves native roofs,uncertain identity and independent ground exclusions',()=>{
 for(const id of [1764985636,1764985634,1764985638]){const b=CIVIC_BUILDINGS.find(b=>b.id===id),native=context.buildings.find(f=>f.id===id);assert.deepEqual(b.rings,native.geometry.coordinates);assert.equal(b.name,native.properties.name);assert.equal(b.currentAppearanceVerified,false);}
 assert.equal(building.sourceWallHeight,4.5);assert.equal(building.roof,'gable');assert.equal(building.wallHeight,2.7);
 assert.equal(low.publicAdmissionVerified,false);assert.equal(low.currentAppearanceVerified,false);assert.ok(low.tree.trunkPositionEstimatedFromCrownContext);
 assert.equal(low.boundary.heldPanels.filter(p=>p.reason==='historical-estimated-opening').length,1);
 for(const s of low.surfaces){
  for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(s.rings,b.rings),[]);
  for(const wall of low.boundary.colliders)assert.deepEqual(pc.intersection(s.rings,wall.rings),[]);
  for(const other of CIVIC_ROADSIDE_SURFACES.filter(x=>!low.surfaceIds.includes(x.id)))assert.deepEqual(pc.intersection(s.rings,other.rings),[]);
 }
 for(const p of low.boundary.panels){assert.ok(civicRoadClear(p.a,.01));assert.ok(civicRoadClear(p.b,.01));}
});

test('walker crosses the broken apron,source opening and watch stop then returns with authoritative heights',()=>{
 const p=physics(),spot=PRECINCT_ACTIVITIES.find(a=>a.id==='finance-low-frontage-watch');assert.ok(spot);assert.equal(spot.kind,'watch');assert.equal(nearPrecinctActivity(spot.position,spot.elevation).id,spot.id);
 const start=at(.05,2.1),route=[at(.05,.695),at(.1,1.2),at(.2,1.2),at(.2,.695),at(.95,.695),spot.position,at(.2,.695),at(.2,1.2),at(.1,1.2),at(.05,.695),start];let position=start,height=0;const heights=new Set();
 for(const end of route){const from=position,N=Math.ceil(distanceMetres(from,end)/.2);for(let i=1;i<=N;i++){const to=from.map((n,k)=>n+(end[k]-n)*i/N);p.refresh(position,true);const moved=p.moveWalker(position,to,height);assert.ok(distanceMetres(to,moved.position)<.025,'public apron route detours around the source-bound pole');assert.equal(validatedElevation(position,moved.position,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;heights.add(Number(height.toFixed(3)));}}
 assert.ok(heights.has(.1)&&heights.has(.035)&&heights.has(0));assert.ok(distanceMetres(start,position)<.025);
 const gap=at(4.5/11,0);p.refresh(gap,true);assert.equal(p.collision(gap,.05,.035),null,'source opening is not secretly walled');
 const wall=at(5.5/11,0);p.refresh(wall,true);assert.ok(p.collision(wall,.05,0)?.id.startsWith(low.boundary.id));assert.equal(p.collision(wall,.05,1.6),null,'wall does not extend above its cap');
});

test('near and packed geometry agree with apron levels;dated inscription is readable and atlas slots stay isolated',()=>{
 const base=new URL('../public/game/assets/lods/',import.meta.url),header=JSON.parse(readFileSync(new URL('independence-west-south.json',base))),bin=readFileSync(new URL(header.binary,base)),buffer=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),packed=new T.Group();
 for(const spec of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
 try{
  for(const root of [near.group,medium.group,packed]){root.updateMatrixWorld(true);for(const w of CIVIC_RAISED_WALKS.filter(w=>low.surfaceIds.includes(w.id))){
   const ids=w.geometry.indices.slice(0,3),q=[0,2].map(k=>ids.reduce((n,i)=>n+w.geometry.positions[i*3+k]/3,0)),[x,z]=areaLocal(site,q),hits=new T.Raycaster(new T.Vector3(x,.25,z),new T.Vector3(0,-1,0),0,.3).intersectObject(root,true);
   assert.ok(hits.some(h=>Math.abs(h.point.y-w.frame.height)<.003),'real floor remains in near/medium/packed');assert.equal(floorHeight(q,w.frame.height),w.frame.height);
  }}
  const r=building.rings[0],middle=r[0].map((v,k)=>(v+r[1][k])/2),hits=[];
  for(const dx of [1.25,-1.25]){const q=offsetMetres(middle,dx,.6),[x,z]=areaLocal(site,q),h=new T.Raycaster(new T.Vector3(x,low.sign.centerHeight,z),new T.Vector3(0,0,1),0,1).intersectObject(near.group,true)[0];assert.ok(h);assert.ok(h.uv.x>=style.pharmacySign[0]&&h.uv.x<=style.pharmacySign[2]);hits.push(h);}
  assert.ok(hits[0].uv.x<hits[1].uv.x,'north-facing historical lettering is not mirrored');
  const tex=hits[0].object.material.map,at=(x,y)=>[...tex.image.data.slice((y*style.width+x)*4,(y*style.width+x)*4+4)];
  assert.deepEqual(at(Math.floor(.9*style.width),115),[255,255,255,255]);assert.equal(tex.image.width,1024);assert.equal(tex.image.height,256);assert.equal(tex.repeat.y,.5);
  assert.notDeepEqual(at(897,33),at(896,32),'perforated-block pattern has independent dark apertures');
  let ink=0;for(let y=96;y<111;y++)for(let x=924;x<1020;x++)if(at(x,y)[0]<100)ink++;assert.ok(ink>200,'original lettering occupies dated sign region');
 }finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});

test('forked tree has local height-banded wood,clear passage beneath branches and bounded distant crowns',()=>{
 const tree=low.plants[0],p=physics();assert.equal(tree.branches.length,5);assert.equal(tree.nearClusters,12);
 p.refresh(tree.position,true);assert.ok(p.collision(tree.position,.05,0)?.id.includes(tree.id));
 const under=offsetMetres(tree.position,-2,-.1);p.refresh(under,true);assert.equal(p.collision(under,.05,0),null,'projected high branch does not block ground');assert.ok(p.collision(under,.05,5)?.id.includes(tree.id));
 assert.ok(tree.colliders.every(c=>c.minHeight!==undefined&&c.height-c.minHeight<=.751));
 assert.equal(tree.mediumGeometry.positions.length,0,'no opaque leaf cards in texture-free distant model');assert.ok(tree.mediumGroups.leaf.positions.length>0);
 const red=new T.Color(low.boundary.postColour).toArray(),colours=low.boundary.geometry.colors;assert.ok(Array.from({length:colours.length/3},(_,i)=>i).some(i=>red.every((v,k)=>Math.abs(v-colours[i*3+k])<1e-6)),'red source posts remain separately coloured');
 for(const c of tree.colliders)assert.ok(civicColliders(site).some(q=>q.id===c.id));
});
