import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const python='.cache/city-map-tools/bin/python';
const installed=fs.existsSync(python);
test('snapshot signatures preserve holes/directions and clip both sources consistently',{skip:!installed},()=>{
 const code=`
import importlib.util,sys
sys.path.insert(0,'scripts/city')
spec=importlib.util.spec_from_file_location('comparison','scripts/city/compare-map-snapshots.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
w=m.box(0,0,10,10)
ring=[[1,1],[9,1],[9,9],[1,9],[1,1]];hole=[[2,2],[3,2],[3,3],[2,3],[2,2]]
g={'type':'Polygon','coordinates':[ring,hole]}
a=m.signature(g,w)
assert a==m.signature({'type':'Polygon','coordinates':[ring[::-1],hole[::-1]]},w)
assert a[0]!=m.signature({'type':'Polygon','coordinates':[ring]},w)[0]
a=m.signature({'type':'LineString','coordinates':[[0,5],[10,5]]},w)
b=m.signature({'type':'LineString','coordinates':[[-2,5],[12,5]]},w)
assert a==b
b=m.signature({'type':'LineString','coordinates':[[10,5],[0,5]]},w)
assert a[0]==b[0] and a[1]!=b[1]
assert m.signature({'type':'Point','coordinates':[20,20]},w)==(None,None,None)
try:m.signature({'type':'Polygon','coordinates':[[[0,0],[1,1],[1,0],[0,1],[0,0]]]},w)
except ValueError:pass
else:raise AssertionError('invalid contour repaired silently')
`;
 const r=spawnSync(python,['-c',code],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
});
test('full comparison classifies every record and refuses ambiguous IDs, bad pins or unsafe outputs',{skip:!installed},()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worldfolk-snapshot-'));
 try{
  const active=path.join(dir,'active'),candidate=path.join(dir,'candidate');fs.mkdirSync(active);fs.mkdirSync(candidate);
  const output=path.join(dir,'report.json'),details=path.join(dir,'changes.csv'),pin=path.join(dir,'pin.json');
  const polygon={type:'Polygon',coordinates:[[[.1,5.1],[.9,5.1],[.9,5.9],[.1,5.9],[.1,5.1]],[[.2,5.2],[.3,5.2],[.3,5.3],[.2,5.3],[.2,5.2]]]};
  const f=(id,geometry,properties)=>({type:'Feature',id,geometry:structuredClone(geometry),properties});
  const oldBuilding=[20,22,24,26,28,28].map(id=>f(id,polygon,{height:16,class:'house'}));
  const building=[20,22,24,28,30].map(id=>f(id,polygon,{height:id===24?20:16,class:'house',osm_type:'way',osm_id:id/2,accounting_scope:'region','roof:shape':'hipped'}));
  building[0].geometry.coordinates.forEach(r=>r.reverse());building[1].geometry.coordinates.pop();
  const line={type:'LineString',coordinates:[[0,5.5],[1,5.5]]};
  const oldRoad=[10,11,12].map(id=>f(id,line,{class:'primary',oneway:1,surface:'asphalt'}));
  const road=[10,11,12].map(id=>f(id,line,{class:'primary',oneway:1,surface:id===12?'':'asphalt',osm_type:'way',osm_id:id,accounting_scope:'region'}));
  road[0].geometry.coordinates.reverse();road[1].geometry.coordinates=[[-1,5.5],[2,5.5]];
  const point={type:'Point',coordinates:[.5,5.5]},oldPoi=[f(40,point,{name:'Ambiguous',class:'shop',type:'shop'}),f(42,point,{name:'Label',class:'shop',type:'shop'})];
  const poi=[f(40,point,{name:'Ambiguous',class:'shop',type:'shop',osm_type:'node',osm_id:40}),f(40,point,{name:'Ambiguous',class:'shop',type:'shop',osm_type:'way',osm_id:20}),f(42,point,{name:'Label',class:'shop',type:'shop',osm_type:'node',osm_id:42})];
  const names=[];for(const [layer,features] of Object.entries({building:oldBuilding,road:oldRoad,poi:oldPoi})){
   const name=`source-${layer}-0.geojson.gz`;names.push(name);fs.writeFileSync(path.join(active,name),gzipSync(JSON.stringify({type:'FeatureCollection',features})));
  }
  fs.writeFileSync(path.join(active,'downloads.json'),JSON.stringify(names));fs.writeFileSync(path.join(active,'manifest.json'),JSON.stringify({sourceSha256:'b'.repeat(64),bounds:[0,5,1,6]}));
  const source={sha256:'a'.repeat(64),url:'https://example.org/ghana-261022.osm.pbf',providerDataThrough:'2026-10-22T20:21:33Z'};
  fs.writeFileSync(pin,JSON.stringify(source));fs.writeFileSync(path.join(candidate,'source.json'),JSON.stringify({sha256:source.sha256,source:source.url}));
  fs.writeFileSync(path.join(candidate,'layers.json'),JSON.stringify({building,road,poi}));
  const args=['scripts/city/compare-map-snapshots.py','--active',active,'--candidate',candidate,'--source-pin',pin,'--output',output,'--details',details];
  const run=()=>spawnSync(python,args,{encoding:'utf8'});
  const r=run();assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(fs.readFileSync(output));
  assert.deepEqual(report.legacyStatusCounts.building,{'legacy-baseline-compatible':1,'geometry-differs':1,'legacy-properties-differ':1,'missing-published-id':1,'ambiguous-legacy-published-id':2});
  assert.deepEqual(report.legacyStatusCounts.road,{'line-orientation-differs':1,'legacy-baseline-compatible':1,'legacy-properties-differ':1});
  assert.deepEqual(report.legacyStatusCounts.poi,{'ambiguous-candidate-published-id':1,'legacy-baseline-compatible':1});
  assert.equal(report.legacyPointNamespaceUnresolvedRecords,2);assert.equal(report.duplicateCandidatePublishedKeys.poi,1);
  assert.equal(report.mapActivationAccepted,false);assert.equal(report.candidateRecordsWithNoLegacyPublishedKey.find(r=>r.layer==='building').records,1);
  assert.ok(report.boundedResources.sqliteBytes<1024*1024);assert.ok(report.boundedResources.candidateDecoderPeakCharacters<131072);
  const before=fs.readFileSync(output),beforeDetails=fs.readFileSync(details);
  fs.writeFileSync(pin,JSON.stringify({...source,url:'https://example.org/ghana-latest.osm.pbf'}));
  assert.notEqual(run().status,0);assert.deepEqual(fs.readFileSync(output),before);assert.deepEqual(fs.readFileSync(details),beforeDetails);
  assert.equal(fs.existsSync(output+'.lock'),false);
  const unsafe=[...args];unsafe[unsafe.indexOf('--output')+1]=path.join(candidate,'layers.json');
  assert.notEqual(spawnSync(python,unsafe,{encoding:'utf8'}).status,0);
  fs.writeFileSync(path.join(active,'downloads.json'),JSON.stringify(['../source-building-0.geojson.gz']));
  assert.notEqual(run().status,0);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('missing-key diagnostics distinguish native tag exclusions, area gaps and unresolved point aliases',{skip:!installed},()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worldfolk-missing-source-'));
 const hash=value=>createHash('sha256').update(value).digest('hex');
 try{
  const source=path.join(dir,'source.osm'),pin=path.join(dir,'pin.json'),changes=path.join(dir,'changes.csv'),comparison=path.join(dir,'comparison.json'),output=path.join(dir,'report.json'),details=path.join(dir,'details.csv');
  const xml='<osm version="0.6"><node id="1" lat="5" lon="0" version="1"/><node id="2" lat="5" lon="1" version="1"/><node id="3" lat="6" lon="1" version="1"/><way id="10" version="2"><nd ref="1"/><nd ref="2"/><nd ref="3"/><nd ref="1"/><tag k="building" v="yes"/></way><way id="31" version="1"><nd ref="1"/><nd ref="2"/><tag k="highway" v="construction"/><tag k="construction" v="primary"/></way><way id="32" version="1"><nd ref="2"/><nd ref="3"/><tag k="amenity" v="parking"/></way></osm>';
  fs.writeFileSync(source,xml);fs.writeFileSync(pin,JSON.stringify({url:'https://example.org/ghana-261022.osm.pbf',sha256:hash(xml),providerDataThrough:'2026-10-22T20:21:33Z'}));
  const csv='layer,published_id,status,active_clipped_bounds\nbuilding,20,missing-published-id,[]\nroad,31,missing-published-id,[]\nroad,32,missing-published-id,[]\nroad,33,missing-published-id,[]\npoi,64,missing-published-id,[]\n';
  fs.writeFileSync(changes,csv);fs.writeFileSync(comparison,JSON.stringify({candidateSourceSha256:hash(xml),detailsSha256:hash(csv)}));
  const args=['scripts/city/diagnose-missing-map-features.py','--comparison',comparison,'--changes',changes,'--source-pin',pin,'--source',source,'--output',output,'--details',details];
  const r=spawnSync(python,args,{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(fs.readFileSync(output));
  assert.equal(report.missingRecordsExamined,5);assert.equal(report.nativeObjectsFound,3);assert.equal(report.nativeNodeReferencesExamined,3);
  assert.equal(report.statusCounts.building['native-building-still-tagged-needs-area-review'],1);
  assert.equal(report.statusCounts.road['native-highway-tag-excluded-from-playable-road-layer'],1);
  assert.equal(report.statusCounts.road['native-highway-tag-absent'],1);
  assert.equal(report.statusCounts.road['absent-from-examined-pinned-native-keys'],1);
  assert.equal(report.statusCounts.poi['legacy-point-native-lineage-unresolved'],1);
  assert.deepEqual(report.examples['building:native-building-still-tagged-needs-area-review'][0].found[0].bounds,[0,5,1,6]);
  assert.equal(report.mapActivationAccepted,false);
  const previous=fs.readFileSync(output);fs.appendFileSync(changes,'road,34,missing-published-id,[]\n');
  assert.notEqual(spawnSync(python,args,{encoding:'utf8'}).status,0);assert.deepEqual(fs.readFileSync(output),previous);assert.equal(fs.existsSync(output+'.lock'),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('spatial successor review combines split geometry but excludes a crossing bridge and never accepts identity',{skip:!installed},()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worldfolk-map-successor-'));
 const hash=value=>createHash('sha256').update(value).digest('hex');
 try{
  const active=path.join(dir,'active'),candidate=path.join(dir,'candidate');fs.mkdirSync(active);fs.mkdirSync(candidate);
  const f=(id,geometry,properties)=>({type:'Feature',id,geometry,properties});
  const line=(a,b)=>({type:'LineString',coordinates:[a,b]});
  const rectangle=(w,s,e,n)=>({type:'Polygon',coordinates:[[[w,s],[e,s],[e,n],[w,n],[w,s]]]});
  const old={building:[f(20,rectangle(.1,5.1,.2,5.2),{class:'house'})],road:[11,12,14].map((id,i)=>f(id,line([.3,5.5+i*.1],[.4,5.5+i*.1]),{class:'street',structure:'none',layer:0}))};
  const next={building:[f(40,rectangle(.1,5.1,.15,5.2),{class:'house',osm_type:'way',osm_id:20}),f(42,rectangle(.15,5.1,.2,5.2),{class:'house',osm_type:'way',osm_id:21})],road:[
   f(100,line([.3,5.5],[.35,5.5]),{class:'street',structure:'none',layer:0,osm_type:'way',osm_id:100}),
   f(101,line([.35,5.5],[.4,5.5]),{class:'street',structure:'none',layer:0,osm_type:'way',osm_id:101}),
   f(102,line([.3,5.6],[.35,5.6]),{class:'street',structure:'none',layer:0,osm_type:'way',osm_id:102}),
   f(103,line([.3,5.7],[.4,5.7]),{class:'street',structure:'bridge',layer:1,osm_type:'way',osm_id:103}),
  ]};
  const names=[];for(const [layer,features] of Object.entries(old)){const name=`source-${layer}-0.geojson.gz`;names.push(name);fs.writeFileSync(path.join(active,name),gzipSync(JSON.stringify({type:'FeatureCollection',features})))}
  fs.writeFileSync(path.join(active,'downloads.json'),JSON.stringify(names));fs.writeFileSync(path.join(active,'manifest.json'),JSON.stringify({sourceSha256:'b'.repeat(64),bounds:[0,5,1,6]}));
  const pin=path.join(dir,'pin.json'),comparison=path.join(dir,'comparison.json'),changes=path.join(dir,'changes.csv'),output=path.join(dir,'report.json'),details=path.join(dir,'spatial.csv');
  fs.writeFileSync(pin,JSON.stringify({sha256:'a'.repeat(64),url:'https://example.org/dated-261022.osm.pbf',providerDataThrough:'2026-10-22T20:21:33Z'}));
  fs.writeFileSync(path.join(candidate,'source.json'),JSON.stringify({sha256:'a'.repeat(64),source:'https://example.org/dated-261022.osm.pbf'}));fs.writeFileSync(path.join(candidate,'layers.json'),JSON.stringify(next));
  const compare=['scripts/city/compare-map-snapshots.py','--active',active,'--candidate',candidate,'--source-pin',pin,'--output',comparison,'--details',changes];
  let r=spawnSync(python,compare,{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const args=['scripts/city/find-spatial-map-successors.py','--active',active,'--candidate',candidate,'--comparison',comparison,'--changes',changes,'--output',output,'--details',details];
  r=spawnSync(python,args,{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(fs.readFileSync(output));assert.equal(report.reviewedTargets,4);
  assert.deepEqual(report.coverageCounts.building,{'at-least-99-percent-overlap':1});
  assert.deepEqual(report.coverageCounts.road,{'at-least-99-percent-overlap':1,'50-to-95-percent-overlap':1,'no-overlap':1});
  assert.equal(report.targetsAtCandidateLimit,0);assert.equal(report.mapActivationAccepted,false);
  assert.match(report.limitations.join(' '),/does not prove/);
  const before=fs.readFileSync(output);fs.appendFileSync(path.join(candidate,'layers.json'),' ');
  assert.notEqual(spawnSync(python,args,{encoding:'utf8'}).status,0);assert.deepEqual(fs.readFileSync(output),before);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('review queue keeps every source gap, prioritizes authored/road gaps and rejects mixed evidence',{skip:!installed},()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worldfolk-map-review-'));
 const hash=value=>createHash('sha256').update(value).digest('hex');
 const json=(name,value)=>{const file=path.join(dir,name+'.json');fs.writeFileSync(file,JSON.stringify(value));return file};
 const fileHash=file=>hash(fs.readFileSync(file));
 try{
  const boundaries=json('boundaries',{districts:[{id:17,properties:{name:'Fixture district'},geometry:{type:'Polygon',coordinates:[[[0,5],[1,5],[1,6],[0,6],[0,5]]]}}]});
  const metadata=json('metadata',{sha256:'a'.repeat(64),accountingRegionSha256:fileHash(boundaries)});
  const changes=path.join(dir,'changes.csv');fs.writeFileSync(changes,'layer,published_id,status,active_clipped_bounds\nbuilding,20,missing-published-id,"[0,5,1,6]"\nroad,11,missing-published-id,"[0,5,1,6]"\nroad,12,missing-published-id,"[0,5,1,6]"\nroad,626883867,missing-published-id,"[0,5,1,6]"\n');
  const native=path.join(dir,'native.csv');fs.writeFileSync(native,'layer,published_id,status\nbuilding,20,absent\nroad,11,absent\nroad,12,absent\nroad,626883867,absent\n');
  const spatialDetails=path.join(dir,'spatial.csv');fs.writeFileSync(spatialDetails,'layer,legacy_published_id,coverage_band,target_overlap_fraction\nbuilding,20,no-overlap,0\nroad,11,no-overlap,0\nroad,12,at-least-99-percent-overlap,1\nroad,626883867,no-overlap,0\n');
  const comparison=json('comparison',{detailsSha256:fileHash(changes),candidateDataThrough:'2026-10-22T20:21:33Z',candidateSourceSha256:'a'.repeat(64),inputSha256:{candidateMetadata:fileHash(metadata)}});
  const diagnostic=json('diagnostic',{detailsSha256:fileHash(native),inputSha256:{comparison:fileHash(comparison)},missingRecordsExamined:4});
  const spatial=json('spatial',{detailsSha256:fileHash(spatialDetails),inputSha256:{comparison:fileHash(comparison)}});
  const ownership=json('ownership',{candidateSource:{sha256:'a'.repeat(64)},sources:[{featureId:'20',sites:['authored-fixture']}]});
  const localities=path.join(dir,'localities.csv');fs.writeFileSync(localities,'name,longitude,latitude,source_data_through\nFixture locality,0.5,5.5,2026-10-22T20:21:33Z\n');
  const output=path.join(dir,'review.json'),queue=path.join(dir,'review.csv');
  const args=['scripts/city/build-map-change-review.py',...Object.entries({comparison,changes,diagnostic,'native-details':native,spatial,'spatial-details':spatialDetails,boundaries,localities,ownership,'candidate-metadata':metadata,output,queue}).flatMap(([key,value])=>['--'+key,value])];
  const r=spawnSync(python,args,{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(fs.readFileSync(output));assert.equal(report.rows,4);assert.equal(report.acceptedRecords,0);assert.equal(report.mapActivationAccepted,false);assert.equal(report.missingRoadsCoveredByExistingClosureContract,1);
  assert.deepEqual(report.priorities,{'P1-authored-source-disposition':1,'P1-road-without-spatial-overlap':1,'P3-overlap-candidate-validation':1,'P3-existing-closure-contract':1});
  assert.deepEqual(report.approximatePlanningDistrictCounts,{'17':4});assert.match(fs.readFileSync(queue,'utf8'),/approximate/);
  const before=fs.readFileSync(output);fs.appendFileSync(native,'road,13,absent\n');
  assert.notEqual(spawnSync(python,args,{encoding:'utf8'}).status,0);assert.deepEqual(fs.readFileSync(output),before);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
