import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import * as T from '../public/game/three.module.js';
import {MALAM_AWUDU_SURFACES,MALAM_AWUDU_WALK} from '../public/game/malam-awudu-data.js';
import {MALAM_AWUDU_BOUNDARY} from '../public/game/malam-awudu-boundary-data.js';
import {KINBU_STARLETS} from '../public/game/kinbu-starlets-data.js';
import {KINBU_NEIGHBOUR} from '../public/game/kinbu-neighbour-data.js';
import {KINBU_BEND} from '../public/game/kinbu-bend-data.js';
import {STARLETS_WEST_PASSAGE} from '../public/game/starlets-west-passage-data.js';
import {VALCO_YELLOW_FRONTAGE} from '../public/game/valco-yellow-frontage-data.js';
import {VALCO_PWD_LINK} from '../public/game/valco-pwd-link-data.js';
import {VALCO_CLOGSAG} from '../public/game/valco-clogsag-data.js';
import {STARLETS_JUNCTION} from '../public/game/starlets-junction-data.js';
import {suppressGenericRoadExtras} from '../public/game/road-presentation.js';
import {nearPrecinctActivity} from '../public/game/precinct-life.js';
import {distanceMetres,offsetMetres} from '../public/game/motion.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {CIVIC_SITES,CIVIC_BUILDINGS,CIVIC_MASTS,CIVIC_SEATS,CIVIC_LAMPS,CIVIC_VISITS,CIVIC_ACTIVITIES,CIVIC_MONUMENTS,CIVIC_WALK_PIECES,CIVIC_LAND,civicRoadClear,civicBuildingClear,civicLocal,civicForPlace,civicColliders,civicInside,civicPeople} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_RETAINED_IDS} from '../public/game/independence-neighbourhood-map.js';
import {CITY_LANDMARKS,createCityLandmark} from '../public/game/city-landmarks.js';
import {START_PLACES} from '../public/game/city-places.js';
import {landmarkArrival,isOutdoorLandmark} from '../public/game/landmark-arrival.js';
import {indexPlaces,searchPlaceIndex} from '../public/game/place-search.js';
import {modelCost} from '../public/game/world-streaming.js';import {disposeScene} from '../public/game/render-utils.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
const context=JSON.parse(readFileSync(new URL('./fixtures/independence-neighbourhood-context.json',import.meta.url)));
function physics(origin){const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});p.refresh(origin,true);return p;}
test('bounded inventory accounts for every native plate with a single authoring owner',()=>{
 assert.equal(context.buildings.length,158);assert.equal(CIVIC_BUILDINGS.length,148);
 assert.deepEqual(new Set([...CIVIC_BUILDINGS.map(b=>b.id),...CIVIC_RETAINED_IDS]),new Set(context.buildings.map(f=>f.id)));
 for(const f of context.buildings){const owners=CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).some(id=>String(id)===String(f.id)));assert.equal(owners.length,1,`${f.id} owners: ${owners.map(v=>v.id)}`);}
 for(const b of CIVIC_BUILDINGS)assert.deepEqual(b.rings,context.buildings.find(f=>f.id===b.id).geometry.coordinates);
 assert.equal(CITY_LANDMARKS.filter(s=>s.id==='accra-stadium').length,1);
});
test('native stadium crescent leaves the mapped pitch open and retains two separate structures',()=>{
 const s=CIVIC_SITES.find(s=>s.id==='accra-stadium');assert.deepEqual(s.sourceIds,[339732240,339732262]);
 const pitch=CIVIC_LAND.find(f=>f.id===339732280).geometry.coordinates[0];const center=[0,1].map(k=>pitch.slice(0,-1).reduce((sum,p)=>sum+p[k],0)/4);
 assert.ok(!civicColliders(s).some(c=>civicInside(center,c.rings)));
 const finance=CIVIC_BUILDINGS.find(b=>b.family==='finance');assert.equal(finance.rings.length,3);for(const hole of finance.rings.slice(1)){const p=[0,1].map(k=>hole.slice(0,-1).reduce((n,p)=>n+p[k],0)/(hole.length-1));assert.ok(!civicInside(p,finance.rings));}
});
test('new outdoor arrivals and guides clear native buildings, drive lanes and authored solids',()=>{
 for(const a of [...CIVIC_VISITS,...CIVIC_ACTIVITIES]){assert.ok(civicRoadClear(a.position,.32),`${a.id} road`);assert.ok(civicBuildingClear(a.position,.32),`${a.id} building`);assert.ok(!physics(a.position).collision(a.position,.32,a.elevation||0),`${a.id} physics`);}
 for(const a of CIVIC_VISITS){assert.deepEqual(landmarkArrival(START_PLACES.find(p=>p.id===a.id)).position,a.position);assert.equal(isOutdoorLandmark(START_PLACES.find(p=>p.id===a.id)),a.site!=='stadium');}
});
test('park paths stay inside mapped park and clear carriageways and buildings',()=>{
 const park=CIVIC_LAND.find(f=>f.properties.name==='Nationalism Park');assert.ok(CIVIC_WALK_PIECES.length>10);
 for(const w of CIVIC_WALK_PIECES)for(const p of [w.a,w.b]){assert.ok(civicInside(p,park.geometry.coordinates));assert.ok(civicRoadClear(p,w.width/2+.29));assert.ok(civicBuildingClear(p,w.width/2+.29));}
 for(const p of [...CIVIC_MASTS,...CIVIC_LAMPS,...CIVIC_SEATS]){assert.ok(civicRoadClear(p,.8));assert.ok(civicBuildingClear(p,.8));}
 for(const m of CIVIC_MONUMENTS){assert.ok(civicInside(m.position,park.geometry.coordinates));assert.ok(civicRoadClear(m.position,m.width/2));assert.ok(civicBuildingClear(m.position,2));}
});
test('canonical search retains stadium identity and distinguishes other branches',()=>{
 const results=searchPlaceIndex(indexPlaces([{id:'mapped-stadium',name:'Accra Sports Stadium',lng:-.1923,lat:5.5515},{id:'other-water',name:'Ghana Water Company Head Office',lng:-.25,lat:5.6}]),'Accra Sports Stadium').items;assert.equal(results.length,1);assert.equal(results[0].id,'g_-1918_55516');
 assert.equal(civicForPlace({name:'Ghana Club',lng:-.25,lat:5.6}),undefined);
 assert.equal(START_PLACES.filter(p=>p.id==='g_-1918_55516').length,1);
});
test('scenery visitors remain bounded and off the carriageway throughout their path',()=>{
 for(const v of CIVIC_VISITS)for(const t of [0,1,5,10,30,60,90]){for(const p of civicPeople(t,v.position)||[]){assert.ok(civicRoadClear(p.position,.3),p.id+' road');assert.ok(civicBuildingClear(p.position,.3),p.id+' building');assert.ok(!physics(p.position).collision(p.position,.3,0),p.id+' collision');}}
 assert.equal(civicPeople(0,[-.15,5.65]),null);
});
test('all precinct models have finite geometry and bounded static cost',()=>{
 let vertices=0;for(const s of CIVIC_SITES){const m=createCityLandmark(s),cost=modelCost(m.group);vertices+=cost.vertices;assert.ok(!m.update);assert.ok(cost.vertices<120000,s.id+' vertex budget');assert.ok(cost.draws<=18,s.id+' draw budget');m.group.updateMatrixWorld();const box=new T.Box3().setFromObject(m.group);assert.ok(Number.isFinite(box.max.y));m.group.traverse(o=>{if(!o.isMesh)return;for(const a of Object.values(o.geometry.attributes))for(const v of a.array)assert.ok(Number.isFinite(v),s.id+' finite');});disposeScene(m.group);}assert.ok(vertices<500000,'whole precinct cost');
});

test('Malam Awudu civic frontage retains native ownership, shared walk height and closed buildings',()=>{
 const source=JSON.parse(readFileSync(new URL('../docs/realism/malam-awudu-source.json',import.meta.url)));
 assert.equal(source.currentAppearanceAccepted,false);
 assert.deepEqual(MALAM_AWUDU_SURFACES,source.surfaces.map(({pixels,...s})=>s));
 const site=CIVIC_SITES.find(s=>s.zone==='east-north'),colliders=civicColliders(site);
 for(const id of [1767274390,1219844190]){
  const b=CIVIC_BUILDINGS.find(x=>x.id===id),collider=colliders.find(x=>x.id==='civic:'+id);
  assert.equal(b.name,'');
  assert.equal(b.currentAppearanceVerified,false);
  assert.equal(b.wallHeight,9);
  assert.deepEqual(collider.rings,b.rings);
  assert.equal(collider.noDoor,true);
  assert.equal(collider.height,b.wallHeight+b.roofRise);
 }
 const grass=MALAM_AWUDU_SURFACES.find(s=>s.kind==='grass'),mid=ring=>ring[0].slice(0,-1).reduce((p,q)=>p.map((v,i)=>v+q[i]/4),[0,0]);
 const a=mid(grass.rings),b=MALAM_AWUDU_WALK.position;
 assert.equal(floorHeight(a),0);
 assert.equal(floorHeight(b),MALAM_AWUDU_WALK.elevation);
 assert.equal(validatedElevation(a,b,0,MALAM_AWUDU_WALK.elevation),MALAM_AWUDU_WALK.elevation);
 assert.equal(validatedElevation(b,a,MALAM_AWUDU_WALK.elevation,0),0);
 assert.ok(source.nativeAudit.clearanceMetres[11155713]>=1.5);
});

test('Malam Awudu blue gates block the enclosure and the shared footing stays walkable from the road side',()=>{
 const {segments,foot,colliders}=MALAM_AWUDU_BOUNDARY;
 const review=JSON.parse(readFileSync(new URL('../docs/realism/malam-awudu-boundary-review.json',import.meta.url)));
 assert.equal(review.currentAppearanceAccepted,false);
 assert.equal(review.privateAccess,false);
 assert.equal(review.colliderCount,colliders.length);
 assert.ok(review.clearanceMetres[169135203]>4);
 const gate=segments.find(s=>s.kind==='double'),center=gate.a.map((v,i)=>(v+gate.b[i])/2);
 const p=physics(foot.position);
 assert.equal(p.collision(center,.28,.05)?.id,gate.id);
 assert.equal(p.collision(foot.position,.28,.05),null);
 assert.equal(floorHeight(foot.position),foot.elevation);
 const before=offsetMetres(foot.position,1.4,0);
 assert.equal(floorHeight(before),0);
 assert.equal(validatedElevation(before,foot.position,0,foot.elevation),foot.elevation);
 const {position,elevation}=p.moveWalker(before,foot.position,0);
 assert.ok(distanceMetres(position,foot.position)<.02);
 assert.equal(elevation,foot.elevation);
 assert.ok(distanceMetres(p.moveWalker(position,center,elevation).position,center)>.18,'Closed main gate blocks entry');
 assert.equal(validatedElevation(foot.position,before,foot.elevation,0),0);
});

test('Starlets louvred frontage keeps the native courtyard and admits a continuous pavement walk',()=>{
 const {sourceId,roofTriangles,walk,path}=KINBU_STARLETS;
 const site=CIVIC_SITES.find(s=>s.zone==='east-south'),b=CIVIC_BUILDINGS.find(x=>x.id===sourceId);
 const collider=civicColliders(site).find(x=>x.id==='civic:'+sourceId);
 const native=context.buildings.find(x=>x.id===sourceId);
 assert.equal(b.currentAppearanceVerified,false);
 assert.deepEqual(collider.rings,native.geometry.coordinates);
 assert.equal(collider.height,4.5);
 assert.equal(collider.noDoor,true);
 assert.equal(Math.max(...roofTriangles.flat().map(point=>point[1])),collider.height);
 const approach=offsetMetres(path[0],.87,2.3);
 assert.equal(floorHeight(approach),0);
 assert.equal(validatedElevation(approach,path[0],0,walk.elevation),walk.elevation);
 const p=physics(approach);
 let {position,elevation}=p.moveWalker(approach,path[0],0);
 assert.ok(distanceMetres(position,path[0])<.02);
 assert.equal(elevation,walk.elevation);
 for(const end of path.slice(1)){
  const from=position,n=Math.ceil(distanceMetres(from,end)/.5);
  for(let i=1;i<=n;i++){
   const to=from.map((v,k)=>v+(end[k]-v)*i/n);
   p.refresh(position,true);
   ({position,elevation}=p.moveWalker(position,to,elevation));
   assert.ok(distanceMetres(position,to)<.02);
   assert.equal(elevation,walk.elevation);
  }
 }
 const exit=offsetMetres(position,1.8,-.68);
 assert.equal(validatedElevation(position,exit,elevation,0),0);
 const wallPoint=offsetMetres(walk.position,-.85,-1.88);
 p.refresh(wallPoint,true);
 assert.equal(p.collision(wallPoint,.28,0)?.id,collider.id);
});

test('Starlets west return shares pedestrian elevation and keeps the road grate passable',()=>{
 const {walk,westPath,grate}=KINBU_STARLETS;
 const p=physics(westPath[0]);
 let position=westPath[0],elevation=walk.elevation;
 for(const end of westPath.slice(1)){
  const start=position,steps=Math.ceil(distanceMetres(start,end)/.25);
  for(let i=1;i<=steps;i++){
   const next=start.map((v,k)=>v+(end[k]-v)*i/steps);
   p.refresh(position,true);
   assert.equal(validatedElevation(position,next,elevation,walk.elevation),walk.elevation);
   ({position,elevation}=p.moveWalker(position,next,elevation));
   assert.ok(distanceMetres(position,next)<.02);
   assert.equal(elevation,walk.elevation);
  }
 }
 const lane=offsetMetres(position,-2.45,1.02);
 assert.equal(floorHeight(lane),0);
 assert.equal(validatedElevation(position,lane,elevation,0),0);
 const stepDown=p.moveWalker(position,lane,elevation);
 assert.ok(distanceMetres(stepDown.position,lane)<.02);
 assert.equal(stepDown.elevation,0);
 p.refresh(grate.position,true);
 assert.equal(floorHeight(grate.position),0);
 assert.ok(!p.collision(grate.position,.32,0));
});

test('walk from Kinbu across the service lane to the adjoining apron and its roadside activity',()=>{
 const {walk,route,activity,grate,trees,frontId,rearId}=KINBU_NEIGHBOUR;
 for(const id of [frontId,rearId]){
  const building=CIVIC_BUILDINGS.find(x=>x.id===id);
  const solid=civicColliders(CIVIC_SITES.find(x=>x.zone===building.zone)).find(x=>x.id==='civic:'+id);
  assert.deepEqual(solid.rings,context.buildings.find(x=>x.id===id).geometry.coordinates);
  assert.equal(solid.height,4.5);
  assert.equal(solid.noDoor,true);
 }
 const origin=KINBU_STARLETS.westPath[1],p=physics(origin);
 let position=origin,elevation=floorHeight(origin),crossedAtStreetLevel=false;
 const move=end=>{
  const start=position,steps=Math.ceil(distanceMetres(start,end)/.27);
  for(let i=1;i<=steps;i++){
   const next=start.map((v,k)=>v+(end[k]-v)*i/steps);
   const expected=floorHeight(next,elevation);
   p.refresh(position,true);
   const moved=p.moveWalker(position,next,elevation);
   assert.ok(distanceMetres(moved.position,next)<.02);
   assert.equal(moved.elevation,expected);
   assert.equal(validatedElevation(position,next,elevation,expected),expected);
   crossedAtStreetLevel ||= expected===0;
   ({position,elevation}=moved);
  }
 };
 const approach=[[-.194783,5.551099],[-.194805,5.551095]];
 for(const end of [...approach,...route])move(end);
 assert.ok(crossedAtStreetLevel);
 assert.equal(elevation,walk.elevation);
 for(const end of route.slice(0,-1).reverse()){
  move(end);
  if(end===activity.position)assert.equal(nearPrecinctActivity(position,elevation)?.id,activity.id);
 }
 assert.equal(nearPrecinctActivity(activity.position,walk.elevation)?.id,activity.id);
 for(const end of [...approach.reverse(),origin])move(end);
 assert.equal(elevation,KINBU_STARLETS.walk.elevation);
 for(const tree of trees){
  p.refresh(tree.position,true);
  assert.equal(p.collision(tree.position,.30,walk.elevation)?.id,tree.id);
 }
 p.refresh(grate.position,true);
 assert.equal(floorHeight(grate.position),0);
 assert.equal(p.collision(grate.position,.30,0),null);
});

test('Starlets west passage keeps the raised pavement continuous and reaches the existing public photo stop',()=>{
 const {walk,route,fixtures,treeSolid,grate}=STARLETS_WEST_PASSAGE;
 const p=physics(route[0]);
 let position=route[0],elevation=walk.elevation;
 const follow=(points,changesGround)=>{
  let raised=0,ground=0;
  for(const end of points){
   const start=position,steps=Math.ceil(distanceMetres(start,end)/.24);
   for(let i=1;i<=steps;i++){
    const next=start.map((v,j)=>v+(end[j]-v)*i/steps);
    p.refresh(position,true);
    const moved=p.moveWalker(position,next,elevation),expected=floorHeight(next,elevation);
    assert.ok(distanceMetres(moved.position,next)<.02,`Blocked at ${JSON.stringify(next)}`);
    assert.equal(moved.elevation,expected);
    assert.equal(validatedElevation(position,next,elevation,expected),expected);
    if(expected===walk.elevation)raised++;
    else{assert.equal(expected,0);ground++;}
    ({position,elevation}=moved);
   }
  }
  assert.ok(raised>0);
  if(changesGround)assert.ok(ground>0);
  else assert.equal(ground,0);
 };
 follow(route.slice(1,-1),false);
 follow(route.slice(-1),true);
 assert.equal(nearPrecinctActivity(position,elevation)?.id,'civic-south-office-photo');
 follow(route.slice(0,-1).reverse(),true);
 assert.equal(elevation,walk.elevation);
 for(const fixture of [...fixtures,treeSolid]){
  const center=fixture.a.map((n,i)=>(n+fixture.b[i])/2);
  p.refresh(center,true);
  assert.ok(p.collision(center,.1,0)?.noDoor,`Missing closed boundary at ${fixture.id}`);
 }
 p.refresh(grate.position,true);
 assert.equal(floorHeight(grate.position),0);
 assert.equal(p.collision(grate.position,.3,0),null);
});

test('Starlets junction connects the office walk to the northern path across two clear marked carriageways',()=>{
 const {walks,crossArms,route,southFence}=STARLETS_JUNCTION;
 assert.deepEqual(crossArms.map(a=>[a.way,a.stripeCount]),[[352410323,8],[11155713,7]]);
 for(const arm of crossArms){
  const p=arm.rings[2][0][0];
  assert.ok(suppressGenericRoadExtras(arm.way,p));
  assert.equal(suppressGenericRoadExtras(123266665,p),false);
 }
 const p=physics(route[0]);
 let position=route[0],elevation=floorHeight(position),refugeSteps=0,streetSteps=0;
 const follow=(points,offRoad=false)=>{for(const end of points){
  const start=position,n=Math.ceil(distanceMetres(start,end)/.22);
  for(let i=1;i<=n;i++){
   const next=start.map((v,j)=>v+(end[j]-v)*i/n);
   p.refresh(position,true);
   const moved=p.moveWalker(position,next,elevation),expected=floorHeight(next,elevation);
   assert.ok(distanceMetres(next,moved.position)<.02);
   assert.equal(moved.elevation,expected);
   assert.equal(validatedElevation(position,next,elevation,expected),expected);
   if(expected===.095&&!civicRoadClear(next,.25))assert.fail('Raised ground occupies the carriageway');
   if(expected===.095&&next[1]>5.55124)refugeSteps++;
   if(!civicRoadClear(next,.25)&&expected===0)streetSteps++;
   if(offRoad)assert.ok(civicRoadClear(next,.25),'The office approach must stay out of traffic');
   ({position,elevation}=moved);
  }
 }};
 follow(route.slice(1,6),true);
 follow(route.slice(6));
 assert.equal(elevation,.14);
 assert.ok(refugeSteps>5&&streetSteps>20);
 follow(route.slice(5,-1).reverse());
 follow(route.slice(0,5).reverse(),true);
 assert.equal(nearPrecinctActivity(position,elevation)?.id,'civic-south-office-photo');
 const collider=civicColliders(CIVIC_SITES.find(s=>s.zone==='west-north'));
 for(const w of walks)assert.equal(collider.find(c=>c.id===w.id)?.pedestrianSurface,true);
 p.refresh(southFence.a,true);
 assert.ok(p.collision(southFence.a,.1,0)?.noDoor);
});

test('Valco public walk crosses the service lane at road level and preserves the three closed footprints',()=>{
 const {head,wing,rear,walks,route,watch}=VALCO_CLOGSAG;
 const shapes=civicColliders(CIVIC_SITES.find(s=>s.zone==='west-south'));
 for(const {id} of [head,wing,rear]){
  const building=CIVIC_BUILDINGS.find(b=>b.id===id);
  const solid=shapes.find(s=>s.id==='civic:'+id);
  assert.deepEqual(solid.rings,context.buildings.find(f=>f.id===id).geometry.coordinates);
  assert.equal(solid.height,building.wallHeight+building.roofRise);
  assert.equal(solid.noDoor,true);
 }
 const canopy=shapes.find(s=>s.id==='valco-clogsag-rooftop-cover');
 assert.equal(canopy.minHeight,head.cover.base);
 assert.equal(canopy.noDoor,true);
 assert.equal(nearPrecinctActivity(watch.position,watch.elevation)?.id,watch.id);
 for(const walk of walks)assert.equal(shapes.find(s=>s.id===walk.id)?.pedestrianSurface,true);
 const p=physics(route[0]);
 let position=route[0],elevation=floorHeight(position),serviceSteps=0;
 assert.equal(elevation,.095);
 for(const end of [...route.slice(1),...route.slice(0,-1).reverse()]){
  const start=position,steps=Math.ceil(distanceMetres(start,end)/.25);
  for(let i=1;i<=steps;i++){
   const next=start.map((v,k)=>v+(end[k]-v)*i/steps);
   p.refresh(position,true);
   const expected=floorHeight(next,elevation),moved=p.moveWalker(position,next,elevation);
   assert.ok(distanceMetres(moved.position,next)<.02);
   assert.equal(moved.elevation,expected);
   assert.equal(validatedElevation(position,next,elevation,expected),expected);
   if(!civicRoadClear(next,.25)){
    assert.equal(expected,0);
    serviceSteps++;
   }
   ({position,elevation}=moved);
  }
  assert.equal(elevation,.095);
 }
 assert.ok(serviceSteps>8);
});
test('Valco forecourt fixtures are closed solids outside the vehicle and walking routes',()=>{
 const {kiosk,wall,shrub,surfaces}=VALCO_CLOGSAG.forecourt;
 const p=physics(kiosk.position);
 for(const solid of [kiosk,wall,shrub]){
  p.refresh(solid.position,true);
  assert.equal(p.collision(solid.position,.16,0)?.id,solid.id);
  assert.ok(p.collision(solid.position,.16,0)?.noDoor);
  assert.ok(civicRoadClear(solid.position,.28));
  assert.equal(floorHeight(solid.position),0);
 }
 assert.ok(surfaces.some(s=>s.kind==='forecourt-paving'));
 assert.ok(surfaces.some(s=>s.kind==='worn-earth'));
 const audit=JSON.parse(readFileSync(new URL('../docs/realism/valco-clogsag-review.json',import.meta.url))).forecourt;
 for(const id of ['grate','pole']){
  const position=audit.controls[id].position;
  p.refresh(position,true);
  assert.equal(floorHeight(position),0);
  assert.equal(p.collision(position,.2,0),null);
 }
});
test('Valco Drive connects the Starlets approach to the PWD viewing spot without entering a compound',()=>{
 const {route,trees,boundary,covers}=VALCO_PWD_LINK;
 const p=physics(route[0]);
 let position=route[0],elevation=floorHeight(position);
 assert.equal(elevation,.095);
 for(const end of [...route.slice(1),...route.slice(0,-1).reverse()]){
  const start=position,steps=Math.ceil(distanceMetres(start,end)/.25);
  for(let i=1;i<=steps;i++){
   const next=start.map((v,k)=>v+(end[k]-v)*i/steps);
   p.refresh(position,true);
   const moved=p.moveWalker(position,next,elevation);
   const expected=floorHeight(next,elevation);
   assert.ok(distanceMetres(moved.position,next)<.02);
   assert.equal(moved.elevation,expected);
   assert.equal(validatedElevation(position,next,elevation,expected),expected);
   assert.ok(civicRoadClear(next,.25));
   ({position,elevation}=moved);
  }
  if(end===route.at(-1)){
   assert.equal(elevation,0);
   assert.equal(nearPrecinctActivity(position,elevation)?.id,'valco-service-frontage-photo');
  }
 }
 assert.equal(elevation,.095);
 const middle=boundary.a.map((v,i)=>(v+boundary.b[i])/2);
 for(const [id,point] of [[boundary.id,middle],...trees.map(tree=>[tree.id,tree.position])]){
  p.refresh(point,true);
  assert.equal(p.collision(point,.13,0)?.id,id);
  assert.ok(p.collision(point,.13,0)?.noDoor);
 }
 for(const [ring] of covers){
  const centre=ring[0].map((_,i)=>ring.slice(0,-1).reduce((sum,q)=>sum+q[i],0)/4);
  p.refresh(centre,true);
  assert.ok(civicRoadClear(centre,.30));
  assert.equal(p.collision(centre,.22,0),null);
  assert.equal(floorHeight(centre),0);
 }
});
test('Valco western apron renders as flat ground and can be walked clear of the carriageway',()=>{
 const patch=VALCO_PWD_LINK.surfaces.find(s=>s.kind==='west-north-bare-apron');
 const site=CIVIC_SITES.find(s=>s.id==='independence-west-south');
 const start=[-.196671,5.550828],end=[-.196663,5.550902],p=physics(start);
 let position=start;
 for(let i=1;i<=32;i++){
  const next=start.map((v,k)=>v+(end[k]-v)*i/32);
  assert.ok(civicInside(next,patch.rings));
  assert.ok(civicRoadClear(next,.3));
  assert.ok(civicBuildingClear(next,.3));
  p.refresh(position,true);
  const moved=p.moveWalker(position,next,0);
  assert.ok(distanceMetres(moved.position,next)<.02);
  assert.equal(moved.elevation,0);
  assert.equal(validatedElevation(position,next,0,0),0);
  position=moved.position;
 }
 for(const detail of ['near','medium']){
  const {group}=createCityLandmark(site,{detail});
  try{
   group.updateMatrixWorld(true);
   const [x,z]=civicLocal(site,end);
   const hit=new T.Raycaster(new T.Vector3(x,.10,z),new T.Vector3(0,-1,0),0,.1).intersectObject(group,true)[0];
   assert.ok(hit&&Math.abs(hit.point.y-.016)<.001);
  }finally{disposeScene(group);}
 }
});

test('northern Valco third-origin controls retain dated evidence and the unverified road datum',()=>{
 const source=JSON.parse(readFileSync('docs/realism/valco-north-section-source.json'));
 const review=JSON.parse(readFileSync('docs/realism/valco-north-section-review.json'));
 assert.equal(source.captures.filter(c=>c.captureMonth==='2024-08').length,1);
 assert.equal(new Set(source.captures.map(c=>JSON.stringify(c.position))).size,3);
 for(const c of Object.values(review.thirdOriginControls)){
  assert.equal(c.independentThirdRay,true);
  assert.ok(c.maxHorizontalResidualMetres<.1);
  assert.ok(c.relativeHeightSpreadMetres>.25);
  assert.equal(c.runtimeActivationAllowed,false);
  assert.ok(c.offsetMetres<3.5);
 }
 assert.equal(review.roadSectionActivated,false);
 assert.equal(review.sharedVerticalDatumVerified,false);
 assert.equal(review.currentConditionAccepted,false);
});
test('Valco mouth bare apron stays outside the road with an unchanged shared walking floor',()=>{
 const patch=VALCO_PWD_LINK.surfaces.find(s=>s.kind==='west-mouth-bare-apron');
 const points=patch.rings[0].slice(0,-1);
 const centre=[0,1].map(k=>points.reduce((sum,p)=>sum+p[k],0)/points.length);
 assert.ok(civicInside(centre,patch.rings));
 assert.ok(civicRoadClear(centre,.3));
 assert.ok(civicBuildingClear(centre,.3));
 const start=VALCO_PWD_LINK.route.at(-2),p=physics(start);
 let position=start;
 for(let i=1;i<=64;i++){
  const next=start.map((v,k)=>v+(centre[k]-v)*i/64);
  p.refresh(position,true);
  const moved=p.moveWalker(position,next,0);
  assert.ok(distanceMetres(moved.position,next)<.02);
  assert.equal(moved.elevation,0);
  assert.equal(validatedElevation(position,next,0,0),0);
  position=moved.position;
 }
 const site=CIVIC_SITES.find(s=>s.id==='independence-west-south');
 for(const detail of ['near','medium']){
  const {group}=createCityLandmark(site,{detail});
  try{
   group.updateMatrixWorld(true);
   const [x,z]=civicLocal(site,centre);
   const hit=new T.Raycaster(new T.Vector3(x,.10,z),new T.Vector3(0,-1,0),0,.1).intersectObject(group,true)[0];
   assert.ok(hit&&Math.abs(hit.point.y-.016)<.001);
  }finally{disposeScene(group);}
 }
});
test('historical northeast fragment retains raw source identity while the connected body supersedes its old finish renderer',()=>{
 const finish=VALCO_YELLOW_FRONTAGE,building=CIVIC_BUILDINGS.find(b=>b.id===finish.sourceId);
 assert.deepEqual(finish.rings,building.rings);assert.equal(finish.retainedHeightMetres,building.sourceWallHeight);assert.equal(finish.fullBuildingAccepted,false);
 const lod=JSON.parse(readFileSync('public/game/assets/lods/manifest.json'));
 for(const file of ['valco-yellow-frontage','valco-yellow-frontage-data','valco-supermarket-main','valco-supermarket-main-data'])assert.ok(lod.sourceFiles['public/game/'+file+'.js']);
 const review=JSON.parse(readFileSync('docs/realism/valco-yellow-frontage-review.json'));
 assert.ok(review.southCorner.independentThirdRay);assert.ok(review.southToNativeMetres>6);assert.equal(review.largerBodyBuilt,true);assert.match(review.supersededBy,/main-runtime-review/);assert.equal(review.stairBuilt,false);assert.equal(review.publicAdmissionGranted,false);assert.equal(review.overhead[0].capturedOn,'2025-04-11');assert.equal(review.overhead[0].recentConfirmedCapture,false);
});
test('Starlets bend pavement connects across the mapped service mouth and keeps gate fixtures solid',()=>{
 const {walks,route,activity,fixtures,treeSolid,grate,main,wing,rear}=KINBU_BEND;
 for(const spec of [main,wing,rear]){
  const building=CIVIC_BUILDINGS.find(b=>b.id===spec.id);
  const solid=civicColliders(CIVIC_SITES.find(s=>s.zone===building.zone)).find(s=>s.id==='civic:'+spec.id);
  assert.deepEqual(solid.rings,context.buildings.find(f=>f.id===spec.id).geometry.coordinates);
  assert.equal(solid.height,building.wallHeight+building.roofRise);
  assert.equal(solid.noDoor,true);
 }
 let position=route[0],elevation=floorHeight(position),groundCrossings=0;
 const p=physics(position);
 const follow=points=>{for(const end of points){
  const start=position,steps=Math.ceil(distanceMetres(start,end)/.25);
  for(let i=1;i<=steps;i++){
   const next=start.map((v,k)=>v+(end[k]-v)*i/steps);
   p.refresh(position,true);
   const expected=floorHeight(next,elevation),moved=p.moveWalker(position,next,elevation);
   assert.ok(distanceMetres(moved.position,next)<.02);
   assert.equal(moved.elevation,expected);
   assert.equal(validatedElevation(position,next,elevation,expected),expected);
   groundCrossings+=expected===0?1:0;
   ({position,elevation}=moved);
  }
 }};
 follow(route.slice(1));
 assert.ok(groundCrossings>3);
 assert.equal(elevation,walks[1].elevation);
 follow(route.slice(0,-1).reverse());
 assert.equal(elevation,KINBU_NEIGHBOUR.walk.elevation);
 assert.equal(nearPrecinctActivity(activity.position,activity.elevation)?.id,activity.id);
 for(const shape of [...fixtures,treeSolid]){
  const position=shape.a.map((x,i)=>(x+shape.b[i])/2);
  p.refresh(position,true);
  const collision=p.collision(position,.12,shape===treeSolid?walks[1].elevation:0);
  assert.ok(collision?.id===shape.id||fixtures.some(f=>f.id===collision?.id));
 }
 p.refresh(grate.position,true);
 assert.equal(floorHeight(grate.position),0);
 assert.equal(p.collision(grate.position,.3,0),null);
});
