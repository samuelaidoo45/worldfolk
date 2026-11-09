import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import pc from 'polygon-clipping';
import {MINISTRIES_PUBLIC_VISIT as visit,MINISTRIES_PUBLIC_ACTIVITIES} from '../public/game/ministries-visit-data.js';
import {MINISTRIES_COURTYARD as site,ministriesRoadsidePoint as at} from '../public/game/ministries-courtyard-data.js';
import {CIVIC_VISITS,CIVIC_PLACES,civicForPlace,civicPeople} from '../public/game/independence-neighbourhood-data.js';
import {CITY_DESTINATIONS} from '../public/game/city-destinations.js';import {PRECINCT_ACTIVITIES,nearPrecinctActivity} from '../public/game/precinct-life.js';
import {persistentPrecinctActivity,precinctActivityStartError,restoredPrecinctActivity,peerPrecinctActivity} from '../public/game/persistent-precinct-activity.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';import {precinctFloors} from '../public/game/precinct-navigation.js';import {distanceMetres,offsetMetres} from '../public/game/motion.js';import {roadWidth} from '../public/game/street-safety.js';
const ids=[visit.id+'-guide',MINISTRIES_PUBLIC_ACTIVITIES[0].id];

test('public courtyard destination resolves the legacy source label to the roadside and keeps earlier catalogue identities',()=>{
 assert.equal(CIVIC_VISITS.filter(v=>v.id===visit.id).length,1);assert.equal(CIVIC_PLACES.filter(v=>v.id===visit.id).length,1);assert.equal(CITY_DESTINATIONS.filter(v=>v.id===visit.id).length,1);
 assert.equal(civicForPlace({name:"Ministry of Women & Children's Affairs",lng:site.position[0],lat:site.position[1]}).id,visit.id);
 assert.equal(civicForPlace({name:"Ministry of Women & Children's Affairs",lng:1,lat:1}),undefined);
 assert.deepEqual([CITY_DESTINATIONS.find(v=>v.id===visit.id).lng,CITY_DESTINATIONS.find(v=>v.id===visit.id).lat],visit.position);
 assert.equal(visit.sourceId,site.sourceId);assert.equal(visit.publicAdmissionGranted,false);assert.equal(visit.legacyAliasNotCurrentTenant,true);assert.equal(visit.placementEstimated,true);
 for(const id of['photo-arch','photo-memorial','finance-frontage-photo'])assert.ok(persistentPrecinctActivity(id),'old saved activity remains resolvable');
});

test('both exterior activity rings and their connected public-side approach clear geometry, roads and the held pavement',()=>{
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});physics.refresh(visit.position,true);
 const report=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json')),held=JSON.parse(fs.readFileSync('docs/realism/ministries-roadside.seed.json')).pavement;
 for(const id of ids){const spot=persistentPrecinctActivity(id);assert.ok(spot);assert.deepEqual(precinctFloors(spot.position),[0]);assert.equal(physics.collision(spot.position,.42,0),null);assert.equal(nearPrecinctActivity(spot.position,0)?.id,id);
  const p=spot.position,r=.42,sx=111320*Math.cos(p[1]*Math.PI/180),ring=[[-r,-r],[r,-r],[r,r],[-r,r],[-r,-r]].map(([x,y])=>[p[0]+x/sx,p[1]+y/111320]);
  assert.deepEqual(pc.intersection([ring],[held.ring]),[],'arrival never relies on unbuilt pavement');
  for(const row of report.records.filter(v=>v.layer==='road'))for(const f of row.fragments){const c=f.geometry.coordinates;if(f.geometry.type!=='LineString')continue;for(let i=1;i<c.length;i++){const a=c[i-1],b=c[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);if(!L)continue;const w=(roadWidth(f.sourceProperties.class)+.6)/2,n=[-dy/L*w,dx/L*w],road=[offsetMetres(a,...n),offsetMetres(b,...n),offsetMetres(b,...n.map(v=>-v)),offsetMetres(a,...n.map(v=>-v)),offsetMetres(a,...n)];assert.deepEqual(pc.intersection([ring],[road]),[],row.key);}}
 }
 let pos=at(-5,23.2);for(let u=-4.75;u<=1;u+=.25){const target=at(u,23.2),m=physics.moveWalker(pos,target,0);assert.equal(m.blocked,false);assert.ok(distanceMetres(m.position,target)<.001);pos=m.position;}
 assert.equal(physics.moveWalker(at(0,23.2),at(0,21),0).blocked,true,'view point does not create an entrance through the fence');
});

test('view/photo are server-catalogued persistent actions with canonical position/floor and reject distant, driving or fabricated starts',()=>{
 for(const id of ids){const spot=persistentPrecinctActivity(id);assert.ok(PRECINCT_ACTIVITIES.some(v=>v.id===id));const player={pos_lng:spot.position[0],pos_lat:spot.position[1],driving:0},life={health:100,elevation:0};
  assert.equal(precinctActivityStartError(spot,player,life),null);assert.ok(precinctActivityStartError(spot,{...player,driving:1},life));assert.ok(precinctActivityStartError(spot,{...player,pos_lng:player.pos_lng+.01},life));assert.ok(precinctActivityStartError(spot,player,{...life,elevation:2}));
  const saved={id,startedAt:12345};assert.equal(restoredPrecinctActivity(JSON.parse(JSON.stringify(saved)),spot.position,0)?.id,id);assert.equal(restoredPrecinctActivity(saved,site.position,2.1),null);
  assert.equal(peerPrecinctActivity({activityId:id,lng:spot.position[0],lat:spot.position[1],elevation:0,driving:false})?.id,id);
 }
 assert.equal(persistentPrecinctActivity('ministries-interior-enter'),null);
});

test('adding the exterior visit introduces no implicit visitor or private-room actor',()=>{
 assert.equal(visit.ambientVisitors,false);for(const t of[0,30,600]){const people=civicPeople(t,visit.position)||[];assert.ok(people.every(p=>p.id!=='civic-visitor-ministries-courtyard'));}
 assert.deepEqual(MINISTRIES_PUBLIC_ACTIVITIES.map(v=>v.kind),['photo']);assert.equal(persistentPrecinctActivity(ids[0]).kind,'watch');
});
