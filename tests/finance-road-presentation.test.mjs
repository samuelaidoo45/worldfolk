import * as T from '../public/game/three.module.js';
import {precinctLocal} from '../public/game/precinct-navigation.js';
import {PRECINCT_STREET_SCENE} from '../public/game/precinct-streets.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateStyleMin} from '@maplibre/maplibre-gl-style-spec';
import {FINANCE_ROAD_PRESENTATION as profile} from '../public/game/finance-road-presentation-data.js';
import {roadPresentationSpans,suppressGenericRoadExtras} from '../public/game/road-presentation.js';
import {roadPolygons,roadPresentationGeometry} from '../public/game/road-geometry.js';
import {roadFeatures} from '../public/game/road-cache.js';
import {roadPotholes} from '../public/game/road-surface.js';
import {createPrecinctStreets} from '../public/game/precinct-streets.js';
import {PRECINCT_STREETS} from '../public/game/precinct-streets-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {installRealBuildings} from '../public/game/real-buildings.js';
import {distanceMetres} from '../public/game/motion.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const drive=profile.roads.find(r=>r.id===11691142),centre=[-.1968,5.54925];
const feature=(road,id=road.id)=>({id,properties:{class:road.class,surface:road.surface},geometry:{type:'LineString',coordinates:road.coordinates}});

test('Finance presentation is pinned to four unchanged native roads and does not certify missing surfaces or feature absence',()=>{
 assert.deepEqual(profile.roadIds,[11691142,439346944,607815920,607865935]);
 for(const [p,sha] of Object.entries(profile.sourceSha256))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+p,import.meta.url))).digest('hex'),sha);
 for(const r of profile.roads){
  assert.deepEqual(r.coordinates,CIVIC_ROADS.find(c=>c.id===r.id).coordinates);
  assert.equal(r.widthVerified,false);assert.equal(r.currentAppearanceVerified,false);
  assert.equal(r.sourceSurface,r.id===11691142?'asphalt':null);
  if(r.id!==11691142)assert.equal(r.surfaceEvidence,'derived-baseline-unverified');
 }
 assert.equal(profile.activeMapChanged,false);assert.equal(profile.physicalAbsenceVerified,false);assert.equal(profile.currentAppearanceVerified,false);
});

test('presentation cuts preserve the original line, reverse correctly and hold only reviewed spans',()=>{
 const a=[-.1976,5.5493],b=[-.196,5.54922],original=structuredClone({a,b}),spans=roadPresentationSpans(11691142,a,b);
 assert.equal(spans.length,3);assert.deepEqual(spans.map(s=>s.suppressGenericExtras),[false,true,false]);
 assert.deepEqual(spans[0].a,a);assert.deepEqual(spans.at(-1).b,b);
 for(let i=1;i<spans.length;i++){assert.deepEqual(spans[i-1].b,spans[i].a);assert.equal(spans[i-1].end,spans[i].start);}
 const reverse=roadPresentationSpans('11691142',b,a);assert.deepEqual(reverse.map(s=>s.suppressGenericExtras),[false,true,false]);
 assert.ok(distanceMetres(reverse[1].a,spans[1].b)<1e-7);assert.ok(distanceMetres(reverse[1].b,spans[1].a)<1e-7);
 assert.deepEqual({a,b},original);assert.equal(roadPresentationSpans(42,a,b).length,1);
 assert.equal(suppressGenericRoadExtras(42,centre),false);assert.equal(suppressGenericRoadExtras(11691142,[-.2,5.55]),false);
 assert.equal(roadPresentationSpans(11691142,[-.198,5.55],[-.198,5.548])[0].suppressGenericExtras,false);
});

test('actual Finance carriageway remains metre-wide while invented outer paving and centre stripes are held',()=>{
 const road={...drive,coordinates:drive.coordinates.slice(1,3)},selected=feature(road),baseline=feature(road,0);
 const surfaces=roadPolygons([selected,selected],centre),base=roadPolygons([baseline],centre);
 assert.equal(surfaces.length,1);assert.equal(surfaces[0].properties.pavement,false);assert.equal(surfaces[0].properties.color,'#343638');
 const ring=surfaces[0].geometry.coordinates[0];assert.ok(Math.abs(distanceMetres(ring[0],ring[3])-7)<.02);
 assert.equal(base.length,2);assert.ok(base.some(s=>s.properties.pavement));
 assert.equal(roadPresentationGeometry([selected],centre).filter(s=>s.properties.roadMarking).length,0);
 assert.equal(roadPresentationGeometry([baseline],centre).filter(s=>s.properties.roadMarking).length,1);
 const crossing=feature({...drive,coordinates:[[-.1976,5.5493],[-.196,5.54922]]});
 const marks=roadPresentationGeometry([crossing],centre).filter(s=>s.properties.roadMarking);assert.equal(marks.length,2);
 for(const m of marks){const [a,b]=m.geometry.coordinates;assert.equal(suppressGenericRoadExtras(drive.id,a.map((v,k)=>(v+b[k])/2)),false);}
});

test('3D service-road kerbs and edge paint use the same evidence boundary without removing the real road surface',()=>{
 const road=profile.roads.find(r=>r.id===439346944),r={id:road.id,kind:'service',oneway:0,coordinates:[road.coordinates[0],[-.19672,5.5489]]};
 const held=createPrecinctStreets({streets:[r]}),base=createPrecinctStreets({streets:[{...r,id:0}]}),full=createPrecinctStreets();
 try{
  assert.equal(modelCost(held.group).vertices,0,'no unsupported floating kerb or edge stripe remains');assert.ok(modelCost(base.group).vertices>0);
  assert.ok(roadPolygons([feature({...road,coordinates:r.coordinates})],centre).length>0,'carriageway still renders');
  assert.equal(full.group.userData.precinct.mappedSections,PRECINCT_STREETS.length);assert.ok(full.group.userData.precinct.suppressedGenericSegments>0);
  assert.equal(full.group.userData.precinct.physicalAbsenceVerified,false);assert.ok(modelCost(full.group).draws<=3);
 }finally{for(const m of [held,base,full])disposeScene(m.group);}
});

test('actual native wear sample is held locally while outside wear and unreviewed roads remain unchanged',()=>{
 const roads=profile.roads.map(r=>feature(r)),baseline=roadPotholes(roads.map(r=>({...r,id:0})),centre),selected=roadPotholes(roads,centre);
 assert.ok(baseline.length>selected.length);assert.ok(selected.length>0);
 const retained=new Set(selected.map(h=>h.id));
 for(const hole of baseline.filter(h=>!retained.has(h.id)))assert.equal(suppressGenericRoadExtras(11691142,hole.position),true);
 for(const hole of selected)assert.equal(suppressGenericRoadExtras(11691142,hole.position),false);
 const unrelated=roads.map(r=>({...r,id:123}));assert.deepEqual(roadPotholes(unrelated,centre),baseline);
});

test('traffic, safety and surface consumers recover the exact pinned native line from simplified duplicate tiles',()=>{
 const simplified={id:'439346944',properties:{class:'service'},geometry:{type:'LineString',coordinates:[profile.roads[1].coordinates[0],profile.roads[1].coordinates.at(-1)]}},other=feature(drive,123),features=[simplified,simplified,other],before=structuredClone(features);
 const map={querySourceFeatures:()=>features},out=roadFeatures(map,3000);
 assert.equal(out.length,2);assert.deepEqual(out[0].geometry.coordinates,profile.roads[1].coordinates);assert.equal(out[0].properties.surfaceEvidence,'derived-baseline-unverified');
 assert.equal(out[1],other);assert.deepEqual(features,before);assert.equal(roadFeatures(map,3200),out);
});

test('MapLibre receives valid shared-source road paint and polygon-only texture styling',t=>{
 t.mock.method(performance,'now',()=>3000);
 const style={version:8,glyphs:'https://example.test/{fontstack}/{range}.pbf',sources:{'accralife-streets':{type:'vector',tiles:['https://example.test/{z}/{x}/{y}.pbf']}},layers:[{id:'worldfolk-road-labels',type:'symbol',source:'accralife-streets','source-layer':'road',layout:{'text-field':''}}]};
 const values=new Map(),map={getSource:id=>style.sources[id]?{setData:data=>values.set(id,data)}:null,getLayer:id=>style.layers.find(l=>l.id===id),addSource(id,s){style.sources[id]=s;},addLayer(l,before){style.layers.splice(style.layers.findIndex(x=>x.id===before),0,l);},querySourceFeatures:()=>[feature(drive)]};
 const geometry=installRealBuildings(map);geometry.update(centre);
 assert.deepEqual(validateStyleMin(style).map(e=>e.message),[]);
 const markings=map.getLayer('worldfolk-road-markings');assert.equal(markings.source,'worldfolk-road-surfaces');assert.equal(markings['source-layer'],undefined);
 assert.deepEqual(map.getLayer('worldfolk-road-surface-detail').filter,['==',['geometry-type'],'Polygon']);
 assert.ok(values.get('worldfolk-road-surfaces').features.some(f=>f.geometry.type==='Polygon'));
 for(const m of values.get('worldfolk-road-surfaces').features.filter(f=>f.properties.roadMarking)){
  const [a,b]=m.geometry.coordinates;assert.equal(suppressGenericRoadExtras(drive.id,a.map((v,k)=>(v+b[k])/2)),false);
 }
});


test('a presentation boundary inside a junction clearance does not create an artificial new kerb mouth',()=>{
 const road=profile.roads.find(r=>r.id===607865935),[a,b]=road.coordinates,r={id:road.id,kind:'service',oneway:0,coordinates:[a,b]};
 const branches=[{id:1,kind:'service',coordinates:[a,[a[0]-.0002,a[1]]]},{id:2,kind:'service',coordinates:[a,[a[0],a[1]+.0002]]}];
 const model=createPrecinctStreets({streets:[r,...branches]});
 try{
  model.group.updateMatrixWorld(true);const A=precinctLocal(PRECINCT_STREET_SCENE,a),B=precinctLocal(PRECINCT_STREET_SCENE,b),dx=B[0]-A[0],dz=B[1]-A[1],L=Math.hypot(dx,dz),nx=dz/L,nz=-dx/L;
  const hits=distance=>new T.Raycaster(new T.Vector3(A[0]+dx*distance/L+nx*3.05,1,A[1]+dz*distance/L+nz*3.05),new T.Vector3(0,-1,0),0,2).intersectObject(model.group,true);
  assert.equal(hits(5).length,0,'clearance continues beyond the three-metre presentation cut');assert.ok(hits(12).length>0,'ordinary baseline kerb resumes after native junction clearance');
 }finally{disposeScene(model.group);}
});
