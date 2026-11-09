import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {CASTLE_PARKING,castleVehicleSpawn,CASTLE_SITES,CASTLE_BUILDINGS,CASTLE_VISITS,CASTLE_ACTIVITIES,CASTLE_ROADS,ASOM_FRAME,ASOM_NATIVE_PARK,ASOM_NATIVE_TERRACE,ASOM_NATIVE_GARDENS,ASOM_NAVIGATION,ASOM_GATE,ASOM_WALK_ROUTE,ASOM_SEATS,ASOM_TREES,ASOM_POTS,ASOM_MARKERS,ASOM_LAMPS,asomPoint,asomRect,castleLineRing,castleColliders,castleRoadClear,castleBuildingClear} from '../public/game/castle-asomdwe-data.js';
import {CIVIC_SITES,civicPeople} from '../public/game/independence-neighbourhood-data.js';
import {CASTLE_SOURCE_HASHES} from '../public/game/castle-asomdwe-map.js';import {ASOM_LAYOUT_HASHES,ASOM_GROUND,CASTLE_VERGES,ASOM_WALLS} from '../public/game/castle-asomdwe-layout.js';
import {CITY_LANDMARKS,createCityLandmark} from '../public/game/city-landmarks.js';import {createCastleAsomdwe} from '../public/game/castle-asomdwe.js';import {areaInside,areaLocal} from '../public/game/mahama-neighbourhood-data.js';import {createBuildingPhysics} from '../public/game/building-physics.js';import {distanceMetres,projectOnSegment} from '../public/game/motion.js';import {roadWidth} from '../public/game/street-safety.js';import {precinctFloors,validatedElevation} from '../public/game/precinct-navigation.js';import {modelCost} from '../public/game/world-streaming.js';import {disposeScene} from '../public/game/render-utils.js';import {START_PLACES} from '../public/game/city-places.js';import {landmarkArrival,isOutdoorLandmark} from '../public/game/landmark-arrival.js';import {indexPlaces,searchPlaceIndex} from '../public/game/place-search.js';
import {ASOM_URN,ASOM_APPROACH_KERBS} from '../public/game/castle-asomdwe-data.js';
import {asomUrnGeometry,asomMarkerGeometry} from '../public/game/asomdwe-garden.js';
const context=JSON.parse(readFileSync(new URL('./fixtures/castle-asomdwe-context.json',import.meta.url))),physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
test('Castle Drive native inventory has one owner and preserves park / terrace contours separately from appearance',()=>{
 assert.equal(CASTLE_BUILDINGS.length,9);assert.equal(context.buildings.length,13);for(const f of context.buildings)assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(f.id)).length,1,'owner '+f.id);
 assert.deepEqual(ASOM_NATIVE_TERRACE.geometry,context.buildings.find(f=>f.id===1764968092).geometry);assert.deepEqual(ASOM_NATIVE_PARK,context.landuses[0]);for(const b of CASTLE_BUILDINGS)assert.deepEqual(b.rings,context.buildings.find(f=>f.id===b.id).geometry.coordinates);
 const park=CASTLE_SITES[0];assert.ok(!castleColliders(park).some(c=>c.id==='castle:1764968092'),'terrace must not become a solid house');
 for(const [p,digest] of Object.entries({...CASTLE_SOURCE_HASHES,...ASOM_LAYOUT_HASHES}))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+p,import.meta.url))).digest('hex'),digest,p);
});
test('canonical park / road visits remain searchable, outdoors, and clear of solids and traffic',()=>{
 const p=physics();for(const v of [...CASTLE_VISITS,...CASTLE_ACTIVITIES]){assert.ok(castleRoadClear(v.position,.32),v.id+' road');assert.ok(castleBuildingClear(v.position,.32),v.id+' house');p.refresh(v.position,true);assert.ok(!p.collision(v.position,.32,0),v.id+' solid');}
 for(const v of CASTLE_VISITS)for(const t of [0,4,12,60])for(const actor of civicPeople(t,v.position)||[])assert.ok(castleRoadClear(actor.position,.3)&&castleBuildingClear(actor.position,.3),'visitor path');
 for(const v of CASTLE_VISITS){const place=START_PLACES.find(p=>p.id===v.id);assert.ok(place);assert.deepEqual(landmarkArrival(place).position,v.position);assert.ok(isOutdoorLandmark(place));}
 const parked=castleVehicleSpawn(CASTLE_VISITS[0].position,p,'suv');assert.ok(parked);assert.ok(distanceMetres(parked.position,ASOM_FRAME.position)>50);assert.ok(distanceMetres(parked.position,CASTLE_VISITS[0].position)>20);assert.ok(!p.vehicleCollision(parked.position,parked.heading,'suv'));assert.equal(castleVehicleSpawn([-.17,5.6],p),null);
 const hits=searchPlaceIndex(indexPlaces([{id:'duplicate',name:'Asomdwe Park',lng:-.18755,lat:5.54762}]),'Asomdwe Park').items;assert.equal(hits.filter(p=>p.name==='Asomdwe Park').length,1);
});
test('prepared park cover / roadside verges avoid native road lanes and house contours',()=>{
 const origin={position:[-.188,5.548]},local=rs=>rs.map(r=>r.map(p=>areaLocal(origin,p).map(n=>Math.round(n*10000)/10000))),area=gs=>gs.reduce((sum,g)=>sum+g.reduce((n,r,i)=>n+(i?-1:1)*Math.abs(r.slice(1).reduce((v,p,j)=>v+r[j][0]*p[1]-p[0]*r[j][1],0))/2,0),0),bounds=g=>{const p=g.flat();return [Math.min(...p.map(p=>p[0])),Math.min(...p.map(p=>p[1])),Math.max(...p.map(p=>p[0])),Math.max(...p.map(p=>p[1]))];},overlap=(a,b)=>{const A=bounds(a),B=bounds(b);return A[0]<B[2]&&A[2]>B[0]&&A[1]<B[3]&&A[3]>B[1];};
 const obstacles=[...CASTLE_BUILDINGS.map(b=>local(b.rings)),...CASTLE_ROADS.filter(r=>!['path','pedestrian','steps','cycleway'].includes(r.class)).flatMap(r=>r.coordinates.slice(1).map((b,i)=>local([castleLineRing(r.coordinates[i],b,roadWidth(r.class)+.2)])))];
 assert.ok(ASOM_GROUND.length>=3&&CASTLE_VERGES.length>=5);for(const g of [...ASOM_GROUND,...CASTLE_VERGES].map(g=>local(g.rings)))for(const o of obstacles)if(overlap(g,o))assert.ok(area(pc.intersection(g,o))<.02);
 for(const g of ASOM_GROUND)for(const r of g.rings)for(const p of r)assert.ok(areaInside(p,ASOM_NATIVE_PARK.geometry.coordinates)||ASOM_NATIVE_PARK.geometry.coordinates[0].slice(1).some((q,i)=>projectOnSegment(p,ASOM_NATIVE_PARK.geometry.coordinates[0][i],q).distance<.02));
});
test('the actual pedestrian solver reaches the memorial and ascends and descends its five steps',()=>{
 const p=physics();let current=ASOM_WALK_ROUTE[0],height=0;for(const end of [...ASOM_WALK_ROUTE.slice(1),...ASOM_WALK_ROUTE.slice(0,-1).reverse()]){const from=current,n=Math.ceil(distanceMetres(from,end)/2);for(let i=1;i<=n;i++){const to=from.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(current,true);const step=p.moveWalker(current,to,height);assert.ok(distanceMetres(to,step.position)<.025,JSON.stringify({current,to,got:step}));current=step.position;height=step.elevation;}}
 assert.equal(height,0);
 for(const seat of ASOM_SEATS){const route=[asomPoint(0,-17),asomPoint(0,-26),asomPoint(seat.x-3,-26),asomPoint(seat.x-3,seat.z-1.2),asomPoint(seat.x,seat.z-1.2)];let cur=route[0];for(const end of route.slice(1)){p.refresh(cur,true);const step=p.moveWalker(cur,end,0);assert.ok(distanceMetres(step.position,end)<.03,'seat approach');cur=step.position;}}
 p.refresh(asomPoint(0,-8),true);assert.ok(p.collision(asomPoint(0,.5),.28,.8),'tomb is solid');assert.ok(p.collision(asomPoint(2.8,-2.4),.28,.8),'canopy post is solid');assert.ok(precinctFloors(asomPoint(0,-1.8)).includes(.8));assert.equal(validatedElevation(asomPoint(0,-9),asomPoint(0,-1.8),0,12),null);
});
test('boundary openings, seats and garden objects have clear approaches and matching obstacles',()=>{
 const park=CASTLE_SITES[0],colliders=castleColliders(park);assert.equal(colliders,castleColliders(park));for(const w of ASOM_WALLS){assert.ok(projectOnSegment(ASOM_GATE,w.a,w.b).distance>5);for(const point of [w.a,w.b])assert.ok(castleRoadClear(point,.3));}
 for(const [kind,list] of [['pot',ASOM_POTS],['marker',ASOM_MARKERS],['lamp',ASOM_LAMPS],['bench',ASOM_SEATS]])for(const [i,p] of list.entries()){assert.ok(colliders.some(c=>c.id==='asomdwe-'+kind+i));assert.ok(castleRoadClear(asomPoint(p.x,p.z),1));assert.ok(areaInside(asomPoint(p.x,p.z),ASOM_NATIVE_PARK.geometry.coordinates));}
 for(const p of ASOM_TREES)assert.ok(castleRoadClear(p,1));
});
test('static memorial stays bounded and its distant model retains open access and national-colour backdrop',()=>{
 let vertices=0;for(const s of CASTLE_SITES){const m=createCityLandmark(s),cost=modelCost(m.group);vertices+=cost.vertices;assert.ok(!m.update);assert.ok(cost.draws<=14);m.group.updateMatrixWorld(true);const b=new T.Box3().setFromObject(m.group);assert.ok(Number.isFinite(b.max.y)&&b.max.y<15);m.group.traverse(o=>{if(o.isMesh)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));});disposeScene(m.group);}assert.ok(vertices<50000);let connected=vertices;for(const s of CIVIC_SITES){const m=createCityLandmark(s);connected+=modelCost(m.group).vertices;disposeScene(m.group);}assert.ok(connected<500000,'connected precinct vertex gate');
 const near=createCastleAsomdwe(CASTLE_SITES[0]),medium=createCastleAsomdwe(CASTLE_SITES[0],{detail:'medium'});assert.ok(modelCost(medium.group).vertices<modelCost(near.group).vertices*.4);const colors=new Set();medium.group.traverse(o=>{if(o.isMesh)colors.add(o.material.color.getHexString());});for(const c of ['ac443e','d0ad4e','477452','e4dfd2'])assert.ok(colors.has(c),c);disposeScene(near.group);disposeScene(medium.group);
});
test('reference-shaped urns and sloped markers stay inside their physical bounds with outward normals',()=>{
 for(const options of [{},{collar:true},{medium:true}]){
  const g=asomUrnGeometry(options);g.computeBoundingBox();const b=g.boundingBox;
  assert.ok(b.max.y<=ASOM_URN.height&&b.min.y>=0);
  assert.ok(Math.max(Math.abs(b.min.x),Math.abs(b.max.x),Math.abs(b.min.z),Math.abs(b.max.z))<=ASOM_URN.radius);
  const p=g.attributes.position,n=g.attributes.normal;
  for(let i=0;i<p.count;i++)assert.ok(p.getX(i)*n.getX(i)+p.getZ(i)*n.getZ(i)>0,'surface normal points out of the urn');
  assert.ok(g.attributes.position.array.every(Number.isFinite));g.dispose();
 }
 const g=asomMarkerGeometry();g.computeBoundingBox();assert.ok(g.boundingBox.max.y<1.31);
 assert.ok(g.boundingBox.max.x<=.75&&g.boundingBox.min.x>=-.75&&g.boundingBox.max.z<=.75&&g.boundingBox.min.z>=-.75);
 const p=g.attributes.position;assert.ok(Array.from({length:p.count},(_,i)=>p.getY(i)).some(y=>Math.abs(y-.75)<.001),'inclined front has a lower shoulder');g.dispose();
});
test('shared low approach kerbs can be stepped across and cannot reset a walker or block the memorial route',()=>{
 const p=physics();
 for(const kerb of ASOM_APPROACH_KERBS){
  const start=asomPoint(kerb.x-.6,-29),end=asomPoint(kerb.x+.6,-29);let position=start,elevation=0,raised=false;
  for(let i=1;i<=20;i++){
   const to=start.map((v,k)=>v+(end[k]-v)*i/20);p.refresh(position,true);const step=p.moveWalker(position,to,elevation);
   assert.ok(distanceMetres(step.position,to)<.02);position=step.position;elevation=step.elevation;raised||=Math.abs(elevation-kerb.y)<.001;
  }
  assert.ok(raised,'actual walker uses the rendered kerb top');assert.equal(elevation,0);
  const top=asomPoint(kerb.x,kerb.z);assert.ok(precinctFloors(top).includes(kerb.y));assert.equal(validatedElevation(start,top,0,kerb.y),kerb.y);
 }
});
