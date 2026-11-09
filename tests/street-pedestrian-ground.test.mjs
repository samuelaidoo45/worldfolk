import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCityLife} from '../public/game/city-life.js';
import {sidewalkMove,roadIntrusion} from '../public/game/pedestrian-paths.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {CIVIC_FINANCE_COMPOUND_WALL as wall} from '../public/game/civic-roadside-map.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {offsetMetres,distanceMetres,bearingTo} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';

// Actual Finance ground, native obstacles and mapped roads. The short synthetic
// patrol/seed lines below exercise movement; they do not create a public route.
const fixture=JSON.parse(readFileSync(new URL('./fixtures/independence-neighbourhood-context.json',import.meta.url)));
const at=(u,v)=>offsetMetres(wall.a,wall.axis[0]*u+wall.normal[0]*v,wall.axis[1]*u+wall.normal[1]*v);
const roads=CIVIC_ROADS.map(r=>({line:r.coordinates,width:roadWidth(r.class),roadClass:r.class,roadId:r.id}));
const physicsFor=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});
const origin=[-.18,5.56],seedPoint=(x,y)=>offsetMetres(origin,x,y);
function patrol(){
  const source=physicsFor();let seeding=true;
  const physics={...source,get count(){return seeding?1:0}};
  const features=[{geometry:{type:'LineString',coordinates:[seedPoint(0,-80),seedPoint(0,80)]},properties:{class:'street'}},...CIVIC_ROADS.map(r=>({id:r.id,geometry:{type:'LineString',coordinates:r.coordinates},properties:{class:r.class}}))];
  const city=createCityLife({querySourceFeatures:()=>features},physics);
  city.tick(0,seedPoint(35,0),3000);seeding=false;
  const npc=city.actors.find(a=>!a.driving);assert.ok(npc);
  for(const a of city.actors)if(a!==npc)a.position=seedPoint(1000,1000);
  const line=[at(20.68,2.6),at(20.68,.65)];
  Object.assign(npc,{position:line[0],elevation:floorHeight(line[0],0),line,index:1,direction:1,side:0,speed:1.1,maxSpeed:1.1,heading:bearingTo(...line),pauseUntil:0});
  const step=(dt,now,player=at(16,10),height=0)=>{source.refresh(npc.position,true);city.tick(dt,player,now,'walk',height)};
  return {city,npc,source,step};
}
function validStep(before,npc){
  assert.equal(validatedElevation(before.position,npc.position,before.elevation,npc.elevation),npc.elevation);
  assert.equal(roadIntrusion(npc.position,roads),0,'the actual mapped carriageways remain excluded');
}

test('street movement climbs and descends the actual Finance cover with valid floors and its original footprint',()=>{
  const source=physicsFor(),calls=[],physics={move:(a,b,r,y)=>{calls.push({r,y});return source.move(a,b,r,y)}};
  const route=[at(20.68,2.6),at(20.68,1.3),at(20.68,.85),at(20.68,1.3),at(20.68,2.6)];
  let position=route[0],elevation=floorHeight(position,0),max=0;const initialElevation=elevation;
  for(const end of route.slice(1)){
    const start=position,steps=Math.ceil(distanceMetres(start,end)/.04);
    for(let i=1;i<=steps;i++){
      const target=start.map((v,k)=>v+(end[k]-v)*i/steps);source.refresh(position,true);
      const result=sidewalkMove(position,target,physics,roads,elevation);
      assert.ok(distanceMetres(result.position,target)<.001);
      validStep({position,elevation},result);assert.equal(source.collision(result.position,.42,result.elevation),null);
      position=result.position;elevation=result.elevation;max=Math.max(max,elevation);
    }
  }
  assert.ok(max>.33);assert.equal(elevation,initialElevation);
  assert.ok(calls.length>50);assert.ok(calls.every(c=>c.r===.42&&Number.isFinite(c.y)));
});

test('rejected tiny footsteps cannot change position or climb an unaccepted floor',()=>{
  const position=at(20.68,1.1),elevation=floorHeight(position,.3),physics={move:(a)=>({position:a,blocked:true})};
  const result=sidewalkMove(position,at(20.68,1.098),physics,roads,elevation);
  assert.ok(distanceMetres(position,result.position)<1e-7);assert.equal(result.elevation,elevation);assert.equal(result.blocked,true);
  const p=(x,y)=>offsetMetres(origin,x,y),road={line:[p(0,-100),p(0,100)],roadClass:'street',width:7};
  let q=p(3.901,0);const start=[...q],open={move:(a,b)=>({position:b,blocked:false})};
  for(let i=0;i<30;i++){const next=sidewalkMove(q,offsetMetres(q,-.002,0),open,[road]);q=next.position;assert.equal(roadIntrusion(q,[road]),0)}
  assert.ok(distanceMetres(start,q)<.0011,'sub-centimetre steps never leak through the carriageway veto');
});

test('ambient spawning resolves low shared floors and keeps finite obstacles and crowd caps',()=>{
  const source=physicsFor(),line=[at(0,4),at(40,4)],features=[{geometry:{type:'LineString',coordinates:line},properties:{class:'path'}}];
  const physics={...source,count:1},city=createCityLife({querySourceFeatures:()=>features},physics);
  source.refresh(at(20,2),true);city.tick(0,at(-20,10),3000);
  const people=city.actors.filter(a=>!a.driving);assert.ok(people.length>0&&people.length<=18);
  assert.ok(people.some(a=>a.elevation>.01),'public low ground can host a resident without treating its mesh as a solid wall');
  for(const npc of people){assert.equal(npc.elevation,floorHeight(npc.position,0));assert.equal(source.collision(npc.position,.5,npc.elevation),null)}
  assert.equal(city.actors.filter(a=>a.driving).length,0,'footpath seeds never create traffic');
});

test('ordinary patrol motion and its turnaround retain the shared ramp floor',()=>{
  const {npc,step}=patrol();npc.line=[at(20.68,1.1),at(20.68,2.6)];npc.position=npc.line[0];npc.elevation=floorHeight(npc.position,.3);let max=0,min=Infinity,reversed=false;
  for(let i=0;i<500;i++){
    const before=structuredClone(npc);step(.02,3001+i*20);validStep(before,npc);max=Math.max(max,npc.elevation);min=Math.min(min,npc.elevation);
    if(npc.direction<0)reversed=true;
  }
  assert.ok(max-min>.1,'ordinary simulation descends the actual ramp instead of retaining its initial floor');assert.ok(reversed);
});

test('yielding, impact movement and player nudges adopt position and floor together',()=>{
  for(const kind of ['yield','impact','nudge']){
    const {city,npc,source,step}=patrol();npc.position=at(20.68,1.1);npc.elevation=floorHeight(npc.position,.3);source.refresh(npc.position,true);
    const before=structuredClone(npc),player=at(20.68,1.45);
    if(kind==='nudge')city.nudgePedestrians(player,player,false,.14);
    else{if(kind==='impact')npc.impactVelocity=wall.normal.map(v=>-v*.7);step(.05,4000,kind==='yield'?player:at(16,10),.14)}
    assert.ok(distanceMetres(before.position,npc.position)>.01,kind+' actually moves the body');
    assert.ok(npc.elevation>before.elevation+.005,kind+' updates its floor');validStep(before,npc);
  }
});

test('players on a different vertical level cannot nudge or trigger yielding below them',()=>{
  const {city,npc,source,step}=patrol();npc.position=at(20.68,1.1);npc.elevation=floorHeight(npc.position,.3);npc.pauseUntil=10000;source.refresh(npc.position,true);
  const before=structuredClone(npc),player=at(20.68,1.45);
  city.nudgePedestrians(player,player,false,7);step(.05,4000,player,7);
  assert.deepEqual(npc.position,before.position);assert.equal(npc.elevation,before.elevation);
});
