import pc from 'polygon-clipping';import {offsetMetres} from '../public/game/motion.js';import {roadWidth} from '../public/game/street-safety.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {gunzipSync} from 'node:zlib';
import * as T from '../public/game/three.module.js';
import {MINISTRIES_COURTYARD as site,courtyardWestPoint,courtyardPierRings,ministriesCourtyardColliders} from '../public/game/ministries-courtyard-data.js';
import {createMinistriesCourtyard,courtyardTimberTexture} from '../public/game/ministries-courtyard.js';
import {CITY_LANDMARKS,isCityLandmark,landmarkColliders,createCityLandmark} from '../public/game/city-landmarks.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {modelCost} from '../public/game/world-streaming.js';import {decodeLodGeometry} from '../public/game/lod-assets.js';import {disposeScene} from '../public/game/render-utils.js';
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const court=[-.198302,5.551651];

test('raised courtyard replaces only its published native relation and keeps the complete hole and historical evidence limits',()=>{
 const source=JSON.parse(gunzipSync(fs.readFileSync('public/maps/accra-v1/source-building-0.geojson.gz'))).features.find(f=>f.id===site.sourceId);
 assert.deepEqual(site.rings,source.geometry.coordinates);assert.equal(site.sourceId,5259344*2+1);assert.equal(site.sourceHeight,source.properties.height);
 assert.equal(site.rings.length,2);assert.equal(areaInside(court,site.rings),false);
 assert.equal(CITY_LANDMARKS.filter(l=>l.sourceIds?.includes(site.sourceId)||l.sourceId===site.sourceId).length,1);
 assert.equal(isCityLandmark(site.sourceId),true);assert.equal(isCityLandmark(5259344),false);
 assert.equal(site.publicAdmissionGranted,false);assert.equal(site.currentAppearanceAccepted,false);assert.equal(site.roofAssemblyUnverified,true);
 const refs=JSON.parse(fs.readFileSync('docs/realism/reference-images.json')).references;
 const bound=refs.find(r=>r.id===site.referenceIds[0]);assert.equal(bound.captured_month,'2024-09');assert.equal(bound.captured_on,null);
 assert.deepEqual(bound.native_binding.records,[{type:'building',sourceId:site.sourceId,components:['structure','facade','boundary','activity']}]);
 assert.equal(refs.find(r=>r.id==='children-department-raised-office-2022-unbound').native_binding.status,'unbound');
});

test('native courtyard remains open in the actual near geometry while body underside, roof and closed selected piers agree with collision',()=>{
 const {group}=createMinistriesCourtyard();group.updateMatrixWorld(true);
 try{
  assert.deepEqual(modelCost(group),{vertices:112,draws:3});assert.equal(group.children[0].material.map,null);assert.equal(group.children[1].material.map,courtyardTimberTexture());assert.equal(courtyardTimberTexture().image.width,64);assert.equal(courtyardTimberTexture().userData.shared,true);assert.equal(group.children[0].castShadow,false);
  const down=(p,y)=>new T.Raycaster(vector(p,y),new T.Vector3(0,-1,0),0,20).intersectObject(group,true);
  assert.equal(down(court,10).length,0,'native hole must not receive a filled roof/floor');
  const inside=courtyardWestPoint(.5,-1);assert.equal(areaInside(inside,site.rings),true);
  assert.ok(Math.abs(down(inside,10)[0].point.y-site.height)<.001);
  const up=new T.Raycaster(vector(inside,0),new T.Vector3(0,1,0),0,10).intersectObject(group,true);assert.ok(Math.abs(up[0].point.y-site.floorBase)<.001);
  for(const t of site.selectedPierFractions){const p=courtyardWestPoint(t);assert.ok(Math.abs(down(p,site.floorBase-.1)[0].point.y)<.001,'closed pier reaches ground');}
 }finally{disposeScene(group);}
 const own=ministriesCourtyardColliders();assert.equal(own.length,8);assert.deepEqual(own[0].rings,site.rings);assert.equal(own[0].minHeight,site.floorBase);
 assert.deepEqual(landmarkColliders(site.position).filter(c=>c.id===site.id||c.id.startsWith(site.id+':')),own);
});

test('physical understory gaps remain passable at ground while piers/upper room block; no interior floor, stairs or admission is invented',()=>{
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});physics.refresh(site.position,true);
 const gap=courtyardWestPoint(.5,-1);
 assert.equal(physics.collision(gap,.05,0),null);assert.ok(physics.collision(gap,.05,site.floorBase)?.id===site.id);
 for(const t of site.selectedPierFractions)assert.ok(physics.collision(courtyardWestPoint(t),.04,0)?.id.startsWith(site.id+':selected-pier-'));
 const from=courtyardWestPoint(.5,2),to=courtyardWestPoint(.5,-2),move=physics.moveWalker(from,to,0);assert.equal(move.blocked,false);
 assert.deepEqual(precinctFloors(gap),[0]);assert.equal(validatedElevation(gap,gap,0,site.floorBase),null);
});

test('actual shipped exterior retains the courtyard hole and pale pier geometry under the same bounds',()=>{
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json')),entry=manifest.static[site.id];assert.ok(entry);
 assert.equal(entry.nearVertices,112);assert.equal(entry.draws,2);assert.ok(entry.compressedBytes<5000);
 assert.ok(manifest.sourceFiles['public/game/ministries-courtyard.js']);assert.ok(manifest.sourceFiles['public/game/ministries-courtyard-data.js']);
 const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)),bytes=fs.readFileSync('public/game/assets/lods/'+entry.binary),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),group=new T.Group();
 for(const item of header.meshes)group.add(new T.Mesh(decodeLodGeometry(item.geometry,buffer),new T.MeshStandardMaterial({...item.material,side:T.DoubleSide})));group.updateMatrixWorld(true);
 try{assert.equal(new T.Raycaster(vector(court,10),new T.Vector3(0,-1,0),0,20).intersectObject(group,true).length,0);
  for(const t of site.selectedPierFractions)assert.ok(new T.Raycaster(vector(courtyardWestPoint(t),site.floorBase-.1),new T.Vector3(0,-1,0),0,4).intersectObject(group,true).length);
 }finally{disposeScene(group);}
 const factory=createCityLandmark(site).group;try{assert.equal(factory.name,site.id);}finally{disposeScene(factory);}
});


test('courtyard native body and selected pier volumes leave neighbouring native buildings and road/path margins clear',()=>{
 const report=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json'));
 const contours=[site.rings,...site.selectedPierFractions.map(courtyardPierRings)];
 for(const r of report.records)for(const f of r.fragments){
  const g=f.geometry;
  if(r.layer==='building'){
   if(r.sourceId===site.sourceId)continue;
   for(const rings of contours)assert.deepEqual(pc.intersection(rings,g.type==='Polygon'?g.coordinates:g.coordinates),[],r.key);
  }else for(const line of g.type==='LineString'?[g.coordinates]:g.coordinates)for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);if(!L)continue;
   const width=(roadWidth(f.sourceProperties.class)+.6)/2,n=[-dy/L*width,dx/L*width];
   const road=[offsetMetres(a,...n),offsetMetres(b,...n),offsetMetres(b,...n.map(v=>-v)),offsetMetres(a,...n.map(v=>-v)),offsetMetres(a,...n)];
   for(const rings of contours)assert.deepEqual(pc.intersection(rings,[road]),[],r.key+' road/path margin');
  }
 }
});
