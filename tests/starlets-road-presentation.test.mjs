import {LIBERIA_JUNCTION} from '../public/game/liberia-junction-controls-data.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {STARLETS_ROAD_PRESENTATION as profile} from '../public/game/starlets-road-presentation-data.js';
import hold from '../docs/realism/starlets-south-boundary.seed.json' with {type:'json'};
import {roadPresentationSpans,suppressGenericRoadExtras} from '../public/game/road-presentation.js';
import {roadPolygons,roadPresentationGeometry} from '../public/game/road-geometry.js';
import {roadFeatures} from '../public/game/road-cache.js';
import {roadWidth} from '../public/game/street-safety.js';
import {distanceMetres} from '../public/game/motion.js';
import {createPrecinctStreets} from '../public/game/precinct-streets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {FrontageSurvey,geometryHash} from '../scripts/city/civic-frontage-survey.mjs';
const road=profile.roads[0],centre=[-.1983,5.55104];
const feature=(coordinates=road.coordinates,id=road.id)=>({id,properties:{...road},geometry:{type:'LineString',coordinates}});

test('Starlets profile retains the pinned native line, dated tag provenance and unverified width rather than clearing the wall by narrowing it',()=>{
 assert.deepEqual(profile.roadIds,[1096884134]);
 for(const [file,hash] of Object.entries(profile.sourceSha256))assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),hash,file);
 assert.deepEqual(road.coordinates,[[-.1985725,5.5510335],[-.1980295,5.551048]]);
 assert.equal(road.lanes,2);assert.equal(road.oneway,1);assert.equal(road.sourceSurface,'asphalt');assert.equal(road.sourceVersion,4);
 assert.equal(road.sourceWidth,null);assert.equal(road.widthVerified,false);assert.equal(roadWidth(road.class),9);
 assert.equal(hold.conflictingRoad,road.id);assert.equal(hold.constructed,false);assert.equal(hold.translatedOrClipped,false);
 for(const key of ['currentAppearanceVerified','physicalAbsenceVerified','activeMapChanged'])assert.equal(profile[key],false);
});

test('Starlets render intervals conserve both native endpoints, reverse and continuity, without affecting the opposite road or adjacent sections',()=>{
 const [a,b]=road.coordinates,before=structuredClone(road.coordinates),spans=roadPresentationSpans(road.id,a,b),reverse=roadPresentationSpans(String(road.id),b,a);
 assert.deepEqual(spans.map(s=>s.suppressGenericExtras),[false,true,false]);assert.deepEqual(spans[0].a,a);assert.deepEqual(spans.at(-1).b,b);
 assert.ok(Math.abs(spans.reduce((n,s)=>n+s.end-s.start,0)-1)<1e-12);
 for(let i=1;i<spans.length;i++)assert.deepEqual(spans[i-1].b,spans[i].a);
 assert.ok(distanceMetres(reverse[1].a,spans[1].b)<1e-7);assert.ok(distanceMetres(reverse[1].b,spans[1].a)<1e-7);
 assert.deepEqual(road.coordinates,before);assert.equal(suppressGenericRoadExtras(11155713,centre),false);
 assert.equal(roadPresentationSpans(11155713,a,b).length,1);assert.equal(suppressGenericRoadExtras(road.id,a),false);
 assert.equal(roadPresentationSpans(road.id,[-.199,5.551],[-.1988,5.551])[0].suppressGenericExtras,false);
});

test('selected carriageway keeps its nine-metre asphalt while only unsupported local pavement and paint are held',()=>{
 const held=roadPresentationSpans(road.id,...road.coordinates)[1],f=feature([held.a,held.b]),surfaces=roadPolygons([f],centre),baseline=roadPolygons([{...f,id:0}],centre);
 assert.equal(surfaces.length,1);assert.equal(surfaces[0].properties.pavement,false);assert.equal(surfaces[0].properties.surface,'asphalt');
 const ring=surfaces[0].geometry.coordinates[0];assert.ok(Math.abs(distanceMetres(ring[0],ring[3])-9)<.02);assert.equal(baseline.length,2);
 assert.equal(roadPresentationGeometry([f],centre).filter(f=>f.properties.roadMarking).length,0);
 assert.equal(roadPresentationGeometry([{...f,id:0}],centre).filter(f=>f.properties.roadMarking).length,1);
 const all=roadPresentationGeometry([feature()],centre);assert.equal(all.filter(f=>f.properties.roadMarking).length,2);assert.equal(all.filter(f=>f.properties.pavement).length,2);
 const streets={id:road.id,kind:'secondary',coordinates:[held.a,held.b]},model=createPrecinctStreets({streets:[streets]}),base=createPrecinctStreets({streets:[{...streets,id:0}]});
 try{assert.equal(modelCost(model.group).vertices,0);assert.ok(modelCost(base.group).vertices>0);}finally{disposeScene(model.group);disposeScene(base.group);}
});

test('traffic and safety recover the unchanged full native line from duplicate simplified tile records without mutating source features',()=>{
 const f=feature([road.coordinates[0],centre,road.coordinates.at(-1)],String(road.id)),other=feature(undefined,'unbound-street-fixture'),newlyBound=feature(undefined,11155713),before=structuredClone(f),map={querySourceFeatures:()=>[f,f,other,newlyBound]},out=roadFeatures(map,3000);
 assert.equal(out.length,3);assert.deepEqual(out[2].geometry.coordinates,LIBERIA_JUNCTION.roads.find(r=>r.id===11155713).coordinates);assert.deepEqual(out[0].geometry.coordinates,road.coordinates);assert.equal(out[0].properties.oneway,1);assert.equal(out[0].properties.sourceSurface,'asphalt');assert.equal(out[1],other);assert.deepEqual(f,before);assert.equal(roadFeatures(map,3200),out);
});

test('typed road construction inventory cannot borrow same-number building ownership or unsupported component/photo bindings',()=>{
 const geometry=feature().geometry,record={type:'road',sourceId:road.id,ownerId:profile.id,geometrySha256:geometryHash(geometry),components:[{kind:'road',status:'built-estimate',referenceIds:['view']}]},binding={status:'bound',records:[{type:'road',sourceId:road.id,components:['road']}],note:'Selected historical carriageway context only.'};
 const options={bounds:[-.1988,5.5505,-.1978,5.5514],owners:{[road.id]:['unrelated-building']},roadOwners:{[road.id]:[profile.id]},references:[{id:'view',native_binding:binding}],separateAuthored:[record]},s=new FrontageSurvey(options);s.add('road',feature(),'source');
 s.add('building',{id:road.id,properties:{},geometry:{type:'Polygon',coordinates:[[[-.1984,5.5508],[-.1983,5.5508],[-.1983,5.5509],[-.1984,5.5508]]] }},'source');
 const report=s.finish(),r=report.records.find(r=>r.layer==='road');assert.deepEqual(r.ownerIds,[profile.id]);assert.equal(r.components[0].status,'built-estimate');assert.equal(r.currentAppearanceAccepted,false);assert.equal(report.counts.separateAuthoredEstimateRoads,1);assert.equal(report.counts.separateAuthoredEstimateProperties,0);assert.equal(report.acceptance.completionPercent,null);
 const wrong=new FrontageSurvey({...options,references:[{id:'view',native_binding:{...binding,records:[{type:'building',sourceId:road.id,components:['structure']}]}}]});assert.throws(()=>wrong.add('road',feature(),'source'),/binding/i);
 const badComponent=new FrontageSurvey({...options,separateAuthored:[{...record,components:[{kind:'facade',status:'built-estimate',referenceIds:['view']}]}]});assert.throws(()=>badComponent.add('road',feature(),'source'),/component/);
 assert.throws(()=>new FrontageSurvey({...options,separateAuthored:[record,record]}),/Duplicate/);assert.throws(()=>new FrontageSurvey({...options,separateAuthored:[{...record,type:'water'}]}),/Typed/);
});
