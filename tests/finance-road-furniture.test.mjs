import test from 'node:test';
import assert from 'node:assert/strict';
import {createScenery} from '../public/game/scenery.js';
import {junctionSignals,signalSpeedLimit} from '../public/game/traffic-signals.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {CIVIC_FINANCE_POLE} from '../public/game/civic-roadside-map.js';
import {FINANCE_ROAD_PRESENTATION as profile} from '../public/game/finance-road-presentation-data.js';
import {offsetMetres} from '../public/game/motion.js';
const centre=[-.19685,5.54915],physics={collision:()=>false,findOpen:p=>p};
const feature=(r,id=r.id)=>{const {coordinates,...properties}=r;return {id,properties,geometry:{type:'LineString',coordinates}};};
const sample=features=>{const scene=createScenery({querySourceFeatures:()=>features},physics);scene.update(centre);return scene;};
const inBlock=p=>p[0]>=profile.bounds[0]&&p[0]<=profile.bounds[2]&&p[1]>=profile.bounds[1]&&p[1]<=profile.bounds[3];

test('actual native-road Finance fixture drops only the three unbound procedural objects and retains neighbouring placements/ads',()=>{
 const source=CIVIC_ROADS.map(r=>feature(r)),before=structuredClone(source);
 // Same native coordinates/class, but an unreviewed ID exercises the existing
 // procedural baseline without relying on ignored screenshots or snapshots.
 const baseline=sample(source.map(f=>profile.roadIds.includes(f.id)?{...f,id:f.id+1000000000}:f));
 const actual=sample(source),removed=baseline.items.filter(i=>!actual.items.some(j=>j.id===i.id));
 assert.equal(removed.length,3);assert.deepEqual(removed.map(i=>i.kind).sort(),['billboard','billboard','lamp']);
 assert.ok(removed.every(i=>inBlock(i.position)));assert.deepEqual(actual.items,baseline.items.filter(i=>!removed.includes(i)));
 assert.ok(actual.items.length>0);assert.deepEqual(source,before);
 for(const item of removed)assert.equal(actual.collides(item.position,.25),false);
 for(const item of actual.items)assert.equal(actual.collides(item.position,.25),true);
});

test('unreviewed coincident roads retain ordinary scenery and authored utility data remains separate',()=>{
 const roads=profile.roads.map(r=>feature(r,999));const scene=sample(roads);
 assert.ok(scene.items.some(i=>inBlock(i.position)&&['lamp','billboard'].includes(i.kind)));
 assert.equal(CIVIC_FINANCE_POLE.referenceId,'finance-drive-pole-2016');
 assert.ok(CIVIC_FINANCE_POLE.colliders.length>0);
});

function cross(point,id){return [{id,properties:{class:'primary'},geometry:{type:'LineString',coordinates:[offsetMetres(point,0,-70),point,offsetMetres(point,0,70)]}},{id:999,properties:{class:'secondary'},geometry:{type:'LineString',coordinates:[offsetMetres(point,-70,0),point,offsetMetres(point,70,0)]}}];}
test('only reviewed junctions are held and retained junction phase/braking stays collision-safe',()=>{
 const ordinary=cross(centre,999),before=structuredClone(ordinary),signals=junctionSignals(ordinary,centre);
 assert.equal(signals.length,4);assert.deepEqual(ordinary,before);
 assert.deepEqual(junctionSignals(cross(centre,profile.roadIds[0]),centre),[]);
 const outside=offsetMetres(centre,160,0);
 assert.deepEqual(junctionSignals(cross(outside,profile.roadIds[0]),outside),junctionSignals(cross(outside,999),outside));
 const red={...signals[0],offset:30,heading:0,stop:centre,width:10};
 assert.ok(signalSpeedLimit(offsetMetres(centre,0,-10),0,[red],0)<8);
 assert.equal(signalSpeedLimit(offsetMetres(centre,0,-10),0,[],0),Infinity);
});

test('holding a junction preserves the bounded density slots and does not create replacement poles nearby',()=>{
 const second=offsetMetres(centre,0,95),features=[...cross(centre,profile.roadIds[0]),...cross(second,555)];
 const control=features.map(f=>f.id===profile.roadIds[0]?{...f,id:999}:f);
 const baseline=junctionSignals(control,centre),actual=junctionSignals(features,centre);
 const removedKeys=new Set(junctionSignals(cross(centre,999),centre).map(s=>s.id));
 assert.deepEqual(actual,baseline.filter(s=>!removedKeys.has(s.id)));
 assert.equal(actual.length,4);
});
