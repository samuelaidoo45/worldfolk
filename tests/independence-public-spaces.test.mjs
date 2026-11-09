import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {SPACE_LAYOUT_SOURCES} from '../public/game/independence-public-space-map.js';
import {SPACE_FENCES,SPACE_GATES,SPACE_VERGES,SPACE_PATH_PIECES,SPACE_ACTIVITIES,SPACE_COURTS,SPACE_CROSSINGS,SPACE_EGG,SPACE_SERVICE_SOLIDS,SPACE_SERVICE,SPACE_PLAY,SPACE_LIGHTS,PARK_RING,STADIUM_RING,STADIUM_PORTAL,MAY_NINE_MEMORIAL,STADIUM_TREE_ISLAND,STADIUM_LOWER_WALK,STADIUM_GATE_WINGS,spaceRect,spacePoint,spaceRoadClear,spaceBuildingClear,spaceObstacle} from '../public/game/independence-public-space-data.js';
import {CIVIC_SITES,CIVIC_VISITS,civicColliders,civicInside} from '../public/game/independence-neighbourhood-data.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {offsetMetres,distanceMetres,projectOnSegment} from '../public/game/motion.js';
import {VEHICLE_MODELS} from '../public/game/vehicle-catalog.js';
import {persistentPrecinctActivity,precinctActivityStartError,restoredPrecinctActivity} from '../public/game/persistent-precinct-activity.js';
import {floorHeight,moveOnPrecinct,validatedElevation} from '../public/game/precinct-navigation.js';
const context=JSON.parse(readFileSync(new URL('./fixtures/independence-neighbourhood-context.json',import.meta.url)));
test('offline boundary/path survey is pinned to its inputs instead of rebuilt during game startup',()=>{
 for(const [file,digest] of Object.entries(SPACE_LAYOUT_SOURCES))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+file,import.meta.url))).digest('hex'),digest,'Rebuild public-space layout after changing '+file);
 assert.equal(Object.keys(SPACE_LAYOUT_SOURCES).length,5);
});
function physics(origin){const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});p.refresh(origin,true);return p;}
test('boundary detail stays within native parcels, clears roads/buildings and leaves real gate gaps',()=>{
 assert.ok(SPACE_FENCES.length>200&&SPACE_FENCES.length<450);
 for(const f of SPACE_FENCES){for(const p of [f.a,f.b]){assert.ok(civicInside(p,[f.zone==='park'?PARK_RING:STADIUM_RING]));assert.ok(spaceRoadClear(p,.39));assert.ok(spaceBuildingClear(p,.44));}for(const g of SPACE_GATES[f.zone])assert.ok(projectOnSegment(g,f.a,f.b).distance>=(f.zone==='park'?4.5:7)-1e-6);}
 const arrival=CIVIC_VISITS.find(v=>v.site==='stadium').position,p=physics(arrival);assert.equal(p.collision(arrival,.32,0),null,'saved stadium arrival remains outside the fence');
 for(const gate of SPACE_GATES.park)assert.equal(physics(gate).collision(gate,.28,0),null,'park gate remains open');
});
test('service building and playground have bounded footprints with matching hard obstacles',()=>{
 for(const s of SPACE_SERVICE_SOLIDS)for(const p of spaceRect(s.position,s.width,s.depth,SPACE_SERVICE.rotation)){assert.ok(civicInside(p,[PARK_RING]));assert.ok(spaceRoadClear(p,.3));assert.ok(spaceBuildingClear(p,.3));}
 for(const p of spaceRect(SPACE_PLAY.position,SPACE_PLAY.width,SPACE_PLAY.depth,SPACE_PLAY.rotation))assert.ok(civicInside(p,[PARK_RING]));
 const p=physics(SPACE_PLAY.position);assert.ok(p.collision(SPACE_PLAY.position,.28,0));assert.ok(p.collision(spacePoint(SPACE_PLAY,0,2.7),.28,0));assert.equal(p.collision(spacePoint(SPACE_PLAY,0,8.5),.28,0),null,'visible playground entry gap has no invisible fence');
 assert.ok(physics(SPACE_EGG.position).collision(SPACE_EGG.position,.28,0));
});
test('new paths and covered verges clear solids and carriageways; only two mapped approaches get paint',()=>{
 for(const w of SPACE_PATH_PIECES)for(const p of [w.a,w.b]){assert.ok(civicInside(p,[PARK_RING]));assert.ok(spaceRoadClear(p,1.19));assert.ok(!spaceObstacle(p,1.19));}
 for(const v of SPACE_VERGES)for(const p of [v.a,v.b])assert.ok(spaceRoadClear(p,1.49));
 assert.equal(SPACE_CROSSINGS.length,2);for(const c of SPACE_CROSSINGS){const p=context.roads.find(r=>r.id===c.pathId),r=context.roads.find(r=>r.id===c.roadId);assert.ok(p.geometry.coordinates.slice(1).some((b,i)=>projectOnSegment(c.position,p.geometry.coordinates[i],b).distance<.01));assert.ok(r.geometry.coordinates.slice(1).some((b,i)=>projectOnSegment(c.position,r.geometry.coordinates[i],b).distance<.01));}
});
test('all four tennis courts retain their exact mapped contours and do not occupy buildings',()=>{
 assert.equal(SPACE_COURTS.length,4);for(const c of SPACE_COURTS){assert.deepEqual(c,context.landuses.find(f=>f.id===c.id));for(const p of c.geometry.coordinates[0]){assert.ok(spaceRoadClear(p,.1));assert.ok(spaceBuildingClear(p,.1));}}
});
test('new activities are reachable from the park arrival without crossing fence or sculpture solids',()=>{
 const origin=CIVIC_VISITS.find(v=>v.site==='park').position,p=physics(origin),step=1.5,visited=new Set(['0,0']),queue=[[0,0]],targets=SPACE_ACTIVITIES.filter(a=>a.id.startsWith('nationalism-'));
 const point=(x,y)=>offsetMetres(origin,x*step,y*step);for(let n=0;n<queue.length;n++){const [x,y]=queue[n];for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy,key=X+','+Y;if(visited.has(key)||Math.abs(X)>90||Math.abs(Y)>65)continue;const q=point(X,Y);if(!civicInside(q,[PARK_RING])||p.collision(q,.32,0))continue;visited.add(key);queue.push([X,Y]);}}
 for(const a of targets)assert.ok(queue.some(([x,y])=>distanceMetres(point(x,y),a.position)<1.5),a.id);
 for(const a of SPACE_ACTIVITIES)assert.equal(physics(a.position).collision(a.position,.32,0),null,a.id);
});
test('collider refresh reuses cached shapes and bounds cull remote fence sections',()=>{
 for(const site of CIVIC_SITES.filter(s=>['park','stadium'].includes(s.zone))){const all=civicColliders(site);assert.equal(civicColliders(site),all);assert.ok(all.every(c=>c.bounds?.length===4));const nearby=civicColliders(site,SPACE_LIGHTS[0]);assert.ok(nearby.length<all.length);for(const c of nearby)assert.ok(all.includes(c));}
});

test('Presidential Entrance shares portal geometry with collision and clears the existing approach',()=>{
 const portal=STADIUM_PORTAL;
 const gate=[-.1936981,5.5510424],road=context.roads.find(feature=>feature.id===portal.approachWay).geometry.coordinates;
 assert.ok(road.some(point=>distanceMetres(point,gate)<.01));
 assert.ok(projectOnSegment(portal.position,road[1],road[2]).distance<.06);
 const p=physics(portal.position);
 const site=CIVIC_SITES.find(value=>value.zone==='stadium');
 const canopy=civicColliders(site).find(item=>item.id===portal.id+'-canopy');
 assert.deepEqual(canopy.rings,[spaceRect(portal.position,portal.width,portal.depth,portal.rotation)]);
 assert.equal(canopy.minHeight,portal.underside);
 assert.ok(canopy.minHeight>Math.max(...Object.values(VEHICLE_MODELS).map(model=>model.height)));
 assert.equal(p.collision(portal.position,.28,0),null);
 assert.equal(p.collision(portal.position,.28,portal.underside-.8)?.id,canopy.id);
 for(const [i,support] of portal.supports.entries()){
  const center=spacePoint(portal,support.x,0);
  const ring=spaceRect(center,support.width,support.depth,portal.rotation);
  assert.ok(ring.every(q=>spaceRoadClear(q,.35)&&spaceBuildingClear(q,.35)));
  assert.equal(p.collision(center,.28,0)?.id,portal.id+'-support-'+i);
 }
 for(let i=-16;i<=16;i++){
  const point=spacePoint(portal,0,i/4);
  assert.equal(p.collision(point,.28,0),null);
  assert.equal(p.vehicleCollision(point,77,'truck',portal.approachWay),false);
 }
});

test('May 9 memorial solid and planted margins clear the mapped approach, and viewing stays outside the garden',()=>{
 const m=MAY_NINE_MEMORIAL;
 const pad={...m.gardenPad,position:spacePoint(m,m.gardenPad.x,m.gardenPad.z),rotation:m.rotation};
 for(const part of [m.wall,m.viewingApron,pad,{...m.base,position:m.position,rotation:m.rotation}]){
  const [a,b,,d]=spaceRect(part.position,part.width,part.depth,part.rotation);
  for(const s of [0,.25,.5,.75,1])for(const t of [0,.25,.5,.75,1]){
   const point=a.map((v,i)=>v+(b[i]-v)*s+(d[i]-v)*t);
   assert.ok(spaceRoadClear(point,.3)&&spaceBuildingClear(point,.3),'sample clears roads and buildings');
  }
 }
 for(const ring of m.lawnMargins)for(const [x,z] of ring){
  const point=spacePoint(m,x,z);
  assert.ok(spaceRoadClear(point,.3)&&spaceBuildingClear(point,.3));
 }
 const p=physics(m.position);
 assert.ok(p.collision(m.position,.28,0)?.id.startsWith(m.id));
 assert.equal(p.collision(m.wall.position,.28,0)?.id,m.id+'-garden-wall');
 assert.equal(p.collision(m.viewingApron.position,.28,0),null);
 const spot=persistentPrecinctActivity('stadium-may-nine-remembrance');
 assert.equal(spot.kind,'watch');
 assert.deepEqual(spot.position,m.viewingApron.position);
 assert.deepEqual(spot.target,m.position);
 assert.equal(precinctActivityStartError(spot,{pos_lng:spot.position[0],pos_lat:spot.position[1],driving:0},{elevation:0,health:100}),null);
 assert.equal(restoredPrecinctActivity({id:spot.id,startedAt:1},spot.position,0)?.id,spot.id);
 assert.equal(restoredPrecinctActivity({id:spot.id,startedAt:1},m.position,0),null);
});

test('the stadium tree island shares its walking surface and trunk with movement validation',()=>{
 const island=STADIUM_TREE_ISLAND,p=physics(island.position);
 const apron=MAY_NINE_MEMORIAL.viewingApron.position;
 const stand=offsetMetres(island.position,-2.1,.25);
 const far=offsetMetres(island.position,-1.9,5.5);
 assert.ok(island.rings.flat().every(point=>spaceRoadClear(point,.6)&&spaceBuildingClear(point,.4)));
 assert.equal(floorHeight(apron),0,'existing memorial stop is on the lower approach');
 assert.equal(floorHeight(stand),island.elevation);
 assert.equal(floorHeight(far),0);
 assert.equal(validatedElevation(apron,stand,0,island.elevation),island.elevation);
 assert.equal(validatedElevation(apron,stand,0,0),null);
 assert.equal(validatedElevation(stand,far,island.elevation,0),0);
 const walk=(from,to,height)=>moveOnPrecinct(from,to,height,(a,b,y)=>p.move(a,b,.28,y));
 const step=walk(apron,stand,0);
 assert.ok(distanceMetres(step.position,stand)<.03);
 assert.equal(step.elevation,island.elevation);
 assert.ok(distanceMetres(walk(stand,far,step.elevation).position,far)<.03);
 assert.equal(p.collision(island.position,.28,island.elevation)?.id,island.id+'-trunk');
 assert.equal(p.collision(stand,.3,0,true)?.id,island.id,'a car cannot take the raised walking surface');
 assert.equal(p.collision(stand,.28,island.elevation),null);
});

test('stadium lower walk joins the inner island and keeps the memorial stop and lamp collision',()=>{
 const walk=STADIUM_LOWER_WALK,apron=MAY_NINE_MEMORIAL.viewingApron.position,island=STADIUM_TREE_ISLAND;
 const p=physics(walk.position);
 const step=offsetMetres(apron,1.85,.05);
 const inner=offsetMetres(island.position,-2.1,.25);
 assert.equal(floorHeight(apron),0);
 assert.equal(floorHeight(step),walk.elevation);
 assert.equal(floorHeight(inner),island.elevation);
 assert.equal(validatedElevation(apron,step,0,walk.elevation),walk.elevation);
 assert.equal(validatedElevation(step,inner,walk.elevation,island.elevation),island.elevation);
 assert.equal(validatedElevation(step,apron,walk.elevation,0),0);
 for(const [a,b,elevation] of [[apron,step,0],[step,inner,walk.elevation],[step,apron,walk.elevation]]){
  assert.ok(distanceMetres(p.moveWalker(a,b,elevation).position,b)<.03);
 }
 assert.equal(p.collision(walk.lamp.position,.27,walk.elevation)?.id,walk.id+'-lamp');
 assert.equal(p.collision(step,.27,0,true)?.id,walk.id);
 assert.ok(walk.curb.length>=6);
 for(const edge of walk.rings.flat())assert.ok(spaceRoadClear(edge,1.5)&&spaceBuildingClear(edge,.4));
});

test('both closed stadium wings preserve driveway clearance and collide only within the building envelope',()=>{
 const portal=STADIUM_PORTAL,p=physics(portal.position);
 const site=CIVIC_SITES.find(value=>value.zone==='stadium');
 const colliders=civicColliders(site);
 for(const wing of STADIUM_GATE_WINGS){
  const [x0,x1,z0,z1]=wing.body,x=(x0+x1)/2,z=(z0+z1)/2;
  const inside=spacePoint(portal,x,z),underEave=spacePoint(portal,x,z1+.21);
  assert.equal(p.collision(inside,.12,0)?.id,wing.id);
  assert.equal(p.collision(underEave,.12,0),null);
  assert.equal(p.collision(underEave,.12,wing.roof[0][1]-.55)?.id,wing.id+'-eave');
  assert.equal(colliders.find(c=>c.id===wing.id).noDoor,true);
  assert.ok(wing.roofRings.flat().every(q=>spaceRoadClear(q,1.5)&&spaceBuildingClear(q,.4)));
 }
 assert.ok(STADIUM_GATE_WINGS[1].roof.at(-1)[1]>STADIUM_GATE_WINGS[1].roof[0][1]+.5);
 for(let z=-10;z<=15;z+=.5){
  const x=z>1.25?(z-1.25)*.12:0;
  const position=spacePoint(portal,x,z);
  assert.equal(p.collision(position,.3,0),null);
  assert.equal(p.vehicleCollision(position,77,'truck',portal.approachWay),false);
 }
 assert.equal(p.collision(MAY_NINE_MEMORIAL.viewingApron.position,.28,0),null);
});
