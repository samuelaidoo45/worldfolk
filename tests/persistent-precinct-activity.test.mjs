import test from 'node:test';
import assert from 'node:assert/strict';
import {persistentPrecinctActivities,persistentPrecinctActivity,precinctActivityStartError,restoredPrecinctActivity,peerPrecinctActivity,groundPeerActor} from '../public/game/persistent-precinct-activity.js';
import {offsetMetres} from '../public/game/motion.js';
import {precinctCollision,precinctFloors} from '../public/game/precinct-navigation.js';

const spot=persistentPrecinctActivity('finance-frontage-photo');
const player={pos_lng:spot.position[0],pos_lat:spot.position[1],driving:0};
const life={elevation:spot.elevation,health:100};
test('persistent catalogue contains only real reachable pose activities, never private entrances or service actions',()=>{
 const all=persistentPrecinctActivities();assert.equal(new Set(all.map(a=>a.id)).size,all.length);
 for(const a of all){assert.ok(['sit','photo','watch','dance'].includes(a.kind));assert.equal(precinctCollision(a.position,.28,a.elevation),null,a.id);assert.ok(precinctFloors(a.position).some(y=>Math.abs(y-a.elevation)<.01),a.id)}
 assert.equal(persistentPrecinctActivity('regus-enter'),null);assert.equal(persistentPrecinctActivity({id:spot.id}),null);
});
test('authoritative proximity, floor and incompatible life modes reject forged outdoor activity starts',()=>{
 assert.equal(precinctActivityStartError(spot,player,life),null);
 const far=offsetMetres(spot.position,2,0);
 for(const [p,l] of [[{...player,pos_lng:far[0]},life],[player,{...life,elevation:2}],[{...player,driving:1},life],
  [player,{...life,rest:{kind:'sleep'}}],[player,{...life,shift:{}}],[player,{...life,flight:{}}],
  [player,{...life,transit:{}}],[player,{...life,explorationPending:true}],[player,{...life,health:0}]])assert.ok(precinctActivityStartError(spot,p,l));
 assert.ok(precinctActivityStartError(null,player,life));
});
test('saved activities restore without expiry or teleporting and require explicit stop even after a long absence',()=>{
 const saved={id:spot.id,startedAt:1};const pose=restoredPrecinctActivity(saved,spot.position,spot.elevation);
 assert.equal(pose.id,spot.id);assert.equal(pose.persistedStartedAt,1);assert.equal(pose.persistent,true);
 assert.deepEqual(restoredPrecinctActivity(JSON.parse(JSON.stringify(saved)),spot.position,spot.elevation),pose);
 for(const bad of [null,{id:'unknown',startedAt:1},{id:spot.id,startedAt:NaN},{id:spot.id,startedAt:-1}])assert.equal(restoredPrecinctActivity(bad,spot.position,spot.elevation),null);
 assert.equal(restoredPrecinctActivity(saved,offsetMetres(spot.position,3,0),spot.elevation),null);
 assert.equal(restoredPrecinctActivity(saved,spot.position,spot.elevation+2),null);
});


test('remote pose lookup rejects stale place/floor and throttled animation never accumulates world height',()=>{
 const peer={activityId:spot.id,lng:spot.position[0],lat:spot.position[1],elevation:spot.elevation};
 assert.equal(peerPrecinctActivity(peer).id,spot.id);assert.equal(peerPrecinctActivity({...peer,lng:peer.lng+.01}),null);
 assert.equal(peerPrecinctActivity({...peer,elevation:11}),null);assert.equal(peerPrecinctActivity({...peer,driving:true}),null);
 const actor={model:{group:{position:{y:0}}}};
 for(let frame=0;frame<600;frame++){
  const animated=frame%4===0;if(animated)actor.model.group.position.y=.025;
  groundPeerActor(actor,11,-.45,animated);
  assert.ok(Math.abs(actor.model.group.position.y-10.575)<1e-9);
 }
 actor.model.group.position.y=0;groundPeerActor(actor,0,0,true);assert.equal(actor.model.group.position.y,0);
});
