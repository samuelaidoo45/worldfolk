import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {roadPotholes,potholeImpact} from '../public/game/road-surface.js';
import {offsetMetres} from '../public/game/motion.js';
const origin=[-.19,5.56],p=(x,y)=>offsetMetres(origin,x,y);
const roads=Array.from({length:12},(_,i)=>({properties:{class:'street'},geometry:{type:'LineString',coordinates:[p(i*8,-70),p(i*8,70)]}}));
test('potholes have stable road positions and exclude dirt, bridges and footpaths',()=>{
 const holes=roadPotholes(roads,origin);assert.ok(holes.length>0);assert.deepEqual(holes,roadPotholes([...roads,...roads],origin));
 assert.equal(roadPotholes(roads.map(r=>({...r,properties:{class:'street',surface:'unpaved'}})),origin).length,0);
 assert.equal(roadPotholes(roads.map(r=>({...r,properties:{class:'street',structure:'bridge'}})),origin).length,0);
 assert.equal(roadPotholes(roads.map(r=>({...r,properties:{class:'path'}})),origin).length,0);
});
test('a fast vehicle crossing a pothole triggers a jolt; parked and distant vehicles do not',()=>{
 const hole={id:'test',position:origin,radius:.8};assert.equal(potholeImpact([hole],p(0,-30),p(0,30),60),hole);assert.equal(potholeImpact([hole],p(5,-30),p(5,30),60),null);assert.equal(potholeImpact([hole],origin,origin,0),null);
});
test('pothole suspension jolts decay and do not repeat while stopped in the hole',async t=>{
 const {createRoadSurface}=await import('../public/game/road-surface.js');let now=2000;t.mock.method(performance,'now',()=>now);const map={addSource(){},addLayer(){},querySourceFeatures:()=>roads,getSource:()=>({setData(){}})},surface=createRoadSurface(map);surface.update(origin);const hole=surface.holes[0];assert.ok(hole);
 surface.hit(offsetMetres(hole.position,0,-4),offsetMetres(hole.position,0,4),15);now+=40;assert.ok(Math.abs(surface.sample().bounce)>.01);now+=1500;assert.equal(surface.sample().bounce,0);surface.hit(hole.position,hole.position,0);assert.equal(surface.sample().bounce,0);
});
test('nearby wear stays byte-identical at range edges throughout the active map',()=>{
 // Recorded from the original unfiltered generator. Covers reversed/duplicate
 // native lines, range boundaries, nearest-32 selection and moving viewpoints.
 const results=[];
 for(const origin of [[-.4,5.4],[-.17,5.62],[.12,5.83]]){
  const point=(x,y)=>offsetMetres(origin,x,y),features=[];
  for(let i=0;i<240;i++){
   const angle=i*Math.PI/53,radius=[0,20,175,180,181.25,183,184,185,400,2000][i%10];
   const a=point(Math.cos(angle)*radius,Math.sin(angle)*radius),b=point(Math.cos(angle)*radius+Math.cos(i)*80,Math.sin(angle)*radius+Math.sin(i)*80);
   features.push({properties:{class:'street'},geometry:{type:i%2?'LineString':'MultiLineString',coordinates:i%2?[a,b]:[[a,b],[b,a]]}});
  }
  features.push({properties:{class:'primary'},geometry:{type:'LineString',coordinates:[point(-3000,0),point(3000,0)]}});
  for(const position of [origin,point(15,10),point(-180,180)])results.push(roadPotholes(features,position));
 }
 assert.equal(createHash('sha256').update(JSON.stringify(results)).digest('hex'),'567aed3ef3cc3ddc597d135fb197796356751d856031958bbb220b263e5dda10');
});
test('long segments crossing the neighbourhood retain wear even with both endpoints far away',()=>{
 const features=Array.from({length:128},(_,i)=>({properties:{class:'street'},geometry:{type:'LineString',coordinates:[p(-500,i-64),p(500,i-64)]}}));
 const holes=roadPotholes(features,origin);assert.ok(holes.length>0);
 assert.ok(holes.every(h=>Math.abs(h.position[0]-origin[0])<.002));
});
