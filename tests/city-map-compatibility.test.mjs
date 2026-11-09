import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
function python(code){const r=spawnSync('python3',['-c',code],{cwd:root,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout;}
test('regional layer reader survives tiny chunk boundaries and rejects truncated, oversized or trailing input',()=>{
 python(`
import io,json,sys
sys.path.insert(0,'scripts/city')
from json_layers import JsonStream
data={'building':[{'type':'Feature','id':20,'properties':{'name':'Café } [ \\" quote'},'geometry':{'type':'Point','coordinates':[0,5]}}],'road':[]}
text=json.dumps(data,ensure_ascii=False)
stream=JsonStream(io.StringIO(text),chunk_size=7,max_value_chars=1024)
assert list(stream.features())==[('building',data['building'][0])]
assert stream.peak_buffer_chars<1024
for bad in [text[:-1],text+' trailing',text.replace('"Feature"','"Unknown"'),'{"road":[],"road":[]}','{"road":[],}',text.replace('}],','},],')]:
 try: list(JsonStream(io.StringIO(bad),chunk_size=3).features())
 except ValueError: pass
 else: raise AssertionError('malformed input accepted')
try: list(JsonStream(io.StringIO(text),chunk_size=7,max_value_chars=16).features())
except ValueError: pass
else: raise AssertionError('unbounded feature accepted')
`);
});
test('streamed candidate summary keeps typed locality IDs and refuses a mutable or mismatched provenance URL',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worldfolk-map-summary-'));
 try{
  const candidate=path.join(dir,'candidate'),pin=path.join(dir,'pin.json'),boundaries=path.join(dir,'boundaries.json'),output=path.join(dir,'summary.json'),csv=path.join(dir,'localities.csv');fs.mkdirSync(candidate);
  fs.writeFileSync(pin,JSON.stringify({sha256:'b'.repeat(64),url:'https://example.org/snapshot.osm.pbf',providerDataThrough:'2026-10-22T20:21:33Z'}));
  const metadata={sha256:'b'.repeat(64),source:'https://example.org/snapshot.osm.pbf'};fs.writeFileSync(path.join(candidate,'source.json'),JSON.stringify(metadata));
  fs.writeFileSync(boundaries,JSON.stringify({bounds:[-.4,5.4,.1,5.8],districts:[{id:1,properties:{name:'Fixture district'}}]}));
  fs.writeFileSync(path.join(candidate,'layers.json'),JSON.stringify({road:[{type:'Feature',id:1,properties:{surface:'asphalt',width:8,sidewalk:'both'}}],place:[{type:'Feature',id:20,geometry:{type:'Point',coordinates:[-.2,5.6]},properties:{name:'Fixture suburb',type:'suburb',osm_type:'node',osm_id:20}}]}));
  const args=['scripts/city/summarize-map-candidate.py','--candidate',candidate,'--source-pin',pin,'--boundaries',boundaries,'--output',output,'--localities-output',csv];
  let r=spawnSync('python3',args,{cwd:root,encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const summary=JSON.parse(fs.readFileSync(output));assert.equal(summary.nativeDistrictCount,1);assert.equal(summary.roadsWithMappedWidth,1);assert.equal(summary.roadsWithSidewalkTags,1);assert.equal(summary.featureCounts.place,1);assert.equal(summary.status,'staged-not-activated');
  assert.match(fs.readFileSync(csv,'utf8'),/20,node,20,Fixture suburb/);
  const before=fs.readFileSync(output,'utf8');metadata.source='https://example.org/latest.osm.pbf';fs.writeFileSync(path.join(candidate,'source.json'),JSON.stringify(metadata));
  r=spawnSync('python3',args,{cwd:root,encoding:'utf8'});assert.notEqual(r.status,0);assert.match(r.stderr,/provenance differs/);assert.equal(fs.readFileSync(output,'utf8'),before,'failed provenance cannot overwrite an existing report');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('footprint comparison preserves holes while ignoring winding, start vertices, ordering and integral number serialization',()=>{
 python(`
import importlib.util,sys
sys.path.insert(0,'scripts/city')
spec=importlib.util.spec_from_file_location('audit','scripts/city/audit-map-candidate.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
outer=[[0,0],[10,0],[10,10],[0,10],[0,0]];hole=[[2,2],[3,2],[3,3],[2,3],[2,2]]
shift=lambda ring:ring[2:-1]+ring[:3]
a={'type':'Polygon','coordinates':[outer,hole]}
b={'type':'MultiPolygon','coordinates':[[list(reversed(shift(outer))),list(reversed(hole))]]}
assert m.digest(m.canonical_geometry(a))==m.digest(m.canonical_geometry(b))
assert m.digest(m.canonical_geometry(a))!=m.digest(m.canonical_geometry({'type':'Polygon','coordinates':[outer]}))
assert m.digest({'height':16})==m.digest({'height':16.0})
assert m.digest(5.623115)!=m.digest(5.6231150001)
assert m.validate_native_identity('building',{'id':20,'properties':{'osm_type':'way','osm_id':10}})=='validated'
assert m.validate_native_identity('building',{'id':43,'properties':{'osm_type':'relation','osm_id':21}})=='validated'
assert m.validate_native_identity('poi',{'id':20,'properties':{'osm_type':'node','osm_id':20}})=='validated'
try: m.validate_native_identity('building',{'id':10,'properties':{'osm_type':'way','osm_id':10}})
except ValueError: pass
else: raise AssertionError('raw ID silently replaced a published area ID')
`);
});
test('compatibility CLI identifies unchanged, enriched, moved, missing and differently tagged buildings without accepting activation',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worldfolk-map-audit-'));
 try{
  const active=path.join(dir,'active'),candidate=path.join(dir,'candidate'),output=path.join(dir,'report.json'),pin=path.join(dir,'pin.json');fs.mkdirSync(active);fs.mkdirSync(candidate);
  const polygon={type:'Polygon',coordinates:[[[0,5],[.001,5],[.001,5.001],[0,5.001],[0,5]]]};
  const feature=(id,props={})=>({type:'Feature',id,geometry:structuredClone(polygon),properties:{height:16,min_height:0,class:'house',...props}});
  const old=[20,22,24,26,28].map(id=>feature(id));
  const changed=feature(24);changed.geometry.coordinates[0][1][0]+=.0001;
  const next=[feature(20),changed,feature(26,{height:20}),feature(28,{'roof:shape':'hipped'}),feature(999)];
  next[0].geometry.coordinates[0].reverse();
  fs.writeFileSync(path.join(active,'source-building-0.geojson.gz'),gzipSync(JSON.stringify({type:'FeatureCollection',features:old})));
  fs.writeFileSync(path.join(candidate,'layers.json'),JSON.stringify({building:next,road:[]}));
  fs.writeFileSync(path.join(candidate,'source.json'),JSON.stringify({sha256:'a'.repeat(64),source:'https://example.org/pinned.osm.pbf'}));
  fs.writeFileSync(pin,JSON.stringify({sha256:'a'.repeat(64),url:'https://example.org/pinned.osm.pbf',providerDataThrough:'2026-10-22T20:21:33Z'}));
  const owners=[20,22,24,26,28,30].map(id=>({id:'site-'+id,sourceIds:[id]}));owners.push({id:'no-source',sourceIds:[]});
  const r=spawnSync('python3',['scripts/city/audit-map-candidate.py','--active',active,'--candidate',candidate,'--source-pin',pin,'--output',output],{cwd:root,input:JSON.stringify(owners),encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(fs.readFileSync(output));
  assert.deepEqual(report.sourceStatusCounts,{'source-compatible':1,'missing-candidate-building':1,'geometry-changed':1,'physical-tags-changed':1,'enriched-physical-tags':1,'not-an-active-building':1});
  assert.equal(report.mapActivationAccepted,false);assert.equal(report.authoredGeometryCompatible,false);assert.equal(report.candidateFeatureCounts.building,5);
  assert.deepEqual(report.sitesWithoutClaimedSourceIds,['no-source']);assert.equal(report.sources.find(f=>f.featureId==='20').osmReference.id,10);
  assert.equal(report.sources.find(f=>f.featureId==='28').physicalTagChanges[0].kind,'newly-retained-tag');
  assert.ok(report.decoderPeakBufferCharacters<131072);assert.ok(Object.values(report.sourceHashes).every(h=>/^[a-f0-9]{64}$/.test(h)));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
