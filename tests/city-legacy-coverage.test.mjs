import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const python=process.env.CITY_MAP_PYTHON||path.join(root,'.cache/city-map-tools/bin/python');
const options={skip:!fs.existsSync(python)};

test('legacy coverage classification respects polygon holes and keeps regional geometry unchanged',options,()=>{
 const result=spawnSync(python,['-c',`
import sys,importlib.util
sys.path.insert(0,'scripts/city');sys.path.insert(0,'scripts/maps')
spec=importlib.util.spec_from_file_location('legacy','scripts/city/audit-legacy-coverage.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);classify=module.classify
from regional_geometry import retained_coverage
from shapely.geometry import Polygon,box,Point,LineString
from shapely.prepared import prep
region=Polygon([(0,0),(10,0),(10,10),(0,10),(0,0)],[[(3,3),(7,3),(7,7),(3,7),(3,3)]])
original=region.wkb;coverage=retained_coverage(region,[-1,-2,12,11])
assert region.wkb==original and coverage.covers(box(-1,-2,12,11))
assert classify(Point(5,5),prep(region))=='outside-region'
assert classify(box(1,1,2,2),prep(region))=='inside-region'
assert classify(LineString([(1,1),(5,5)]),prep(region))=='crosses-region'
for bounds in [[0,0,0,1],[0,0,float('nan'),1],[False,0,1,1],[0,-90,1,1]]:
 try:retained_coverage(region,bounds)
 except ValueError:pass
 else:raise AssertionError('invalid legacy envelope accepted')
`],{cwd:root,encoding:'utf8'});assert.equal(result.status,0,result.stderr);
});

test('fresh extraction retains labelled legacy support, courtyard holes and native road edges without inflating regional counts',options,()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worldfolk-legacy-coverage-'));
 try{
  const source=path.join(dir,'fixture.osm'),region=path.join(dir,'region.json'),legacy=path.join(dir,'legacy.json'),pin=path.join(dir,'pin.json'),out=path.join(dir,'candidate');
  const core=[[-.3999,5.4001],[-.3998,5.4001],[-.3998,5.4002],[-.3999,5.4002]],outer=[[-.3988,5.4001],[-.3982,5.4001],[-.3982,5.4008],[-.3988,5.4008]],hole=[[-.3986,5.4003],[-.3984,5.4003],[-.3984,5.4006],[-.3986,5.4006]],outside=[[-.3976,5.4001],[-.3975,5.4001],[-.3975,5.4002],[-.3976,5.4002]];
  const nodes=[...core.map((p,i)=>[1+i,...p]),...outer.map((p,i)=>[20+i,...p]),...hole.map((p,i)=>[30+i,...p]),...outside.map((p,i)=>[40+i,...p])];
  const loop=ids=>[...ids,ids[0]].map(id=>`<nd ref="${id}"/>`).join('');
  fs.writeFileSync(source,`<osm version="0.6">${nodes.map(([id,lon,lat])=>`<node id="${id}" lon="${lon}" lat="${lat}"/>`).join('')}<node id="90" lon="-.3985" lat="5.4014"><tag k="name" v="Legacyville"/><tag k="place" v="village"/></node><node id="91" lon="-.3986" lat="5.4012"><tag k="natural" v="tree"/></node><way id="10"><nd ref="1"/><nd ref="20"/><tag k="highway" v="residential"/></way><way id="100">${loop([1,2,3,4])}<tag k="building" v="house"/></way><way id="200">${loop([20,21,22,23])}</way><way id="201">${loop([30,31,32,33])}</way><way id="300">${loop([40,41,42,43])}<tag k="building" v="house"/></way><relation id="400"><member type="way" ref="200" role="outer"/><member type="way" ref="201" role="inner"/><tag k="type" v="multipolygon"/><tag k="building" v="yes"/><tag k="name" v="Support Courtyard"/></relation></osm>`);
  const coreBounds=[-.4,5.4,-.399,5.401],legacyBounds=[-.4,5.4,-.398,5.402];
  fs.writeFileSync(region,JSON.stringify({region:{geometry:{type:'Polygon',coordinates:[[[-.4,5.4],[-.399,5.4],[-.399,5.401],[-.4,5.401],[-.4,5.4]]]}}}));
  fs.writeFileSync(legacy,JSON.stringify({bounds:legacyBounds,sourceSha256:'a'.repeat(64)}));
  const url='https://example.org/ghana-261022.osm.pbf',sha=createHash('sha256').update(fs.readFileSync(source)).digest('hex');fs.writeFileSync(pin,JSON.stringify({url,sha256:sha}));
  const args=['scripts/maps/extract.py',source,out,'--region-json',region,'--legacy-manifest',legacy,'--source-url',url,'--source-pin',pin,'--road-context-metres','0','--offshore-context-metres','500'];
  const run=()=>spawnSync(python,args,{cwd:root,encoding:'utf8',timeout:30000});
  const result=run();assert.equal(result.status,0,result.stderr);
  const layers=JSON.parse(fs.readFileSync(path.join(out,'layers.json'))),metadata=JSON.parse(fs.readFileSync(path.join(out,'source.json'))),graph=JSON.parse(fs.readFileSync(path.join(out,'graph.json'))),places=JSON.parse(fs.readFileSync(path.join(out,'places.json')));
  assert.deepEqual(layers.building.map(f=>f.id).sort((a,b)=>a-b),[200,801]);
  const support=layers.building.find(f=>f.id===801);assert.equal(support.properties.osm_type,'relation');assert.equal(support.properties.osm_id,400);assert.equal(support.properties.accounting_scope,'legacy-support');
  const polygons=support.geometry.type==='Polygon'?[support.geometry.coordinates]:support.geometry.coordinates;assert.equal(polygons.length,1);assert.equal(polygons[0].length,2,'courtyard is not filled');
  assert.deepEqual(metadata.accountingCounts.building,{region:1,'legacy-support':1});assert.deepEqual(metadata.regionBounds,coreBounds);assert.deepEqual(metadata.legacySupport.bounds,legacyBounds);assert.equal(metadata.sha256,sha);
  assert.ok(metadata.displayBounds[1]<legacyBounds[1]);assert.ok(metadata.displayBounds[2]>legacyBounds[2]);
  assert.equal(layers.vegetation.find(f=>f.id===91).properties.accounting_scope,'legacy-support');
  const locality=places.find(p=>p.name==='Legacyville');assert.equal(locality.accounting_scope,'legacy-support');assert.equal(locality.detail,'Legacy map support');
  assert.deepEqual(graph.nodes,[core[0],outer[0]]);assert.equal(graph.edges.length,1);assert.deepEqual(layers.road[0].geometry.coordinates,graph.nodes);
  const previous=fs.readFileSync(path.join(out,'source.json'),'utf8');assert.notEqual(run().status,0);assert.equal(fs.readFileSync(path.join(out,'source.json'),'utf8'),previous,'existing candidate is immutable');
  fs.writeFileSync(pin,JSON.stringify({url,sha256:'0'.repeat(64)}));args[2]=path.join(dir,'bad-pin');assert.notEqual(run().status,0);assert.equal(fs.existsSync(args[2]),false);assert.equal(fs.existsSync(args[2]+'.lock'),false);
  fs.writeFileSync(source,'<osm version="0.6"><node');fs.writeFileSync(pin,JSON.stringify({url,sha256:createHash('sha256').update(fs.readFileSync(source)).digest('hex')}));args[2]=path.join(dir,'bad-xml');
  assert.notEqual(run().status,0);assert.equal(fs.existsSync(args[2]),false);assert.equal(fs.existsSync(args[2]+'.lock'),false);
  assert.equal(fs.readdirSync(dir).filter(name=>name.startsWith('.bad-xml.extract-')).length,0,'failed extraction does not leave a published or staging candidate');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
