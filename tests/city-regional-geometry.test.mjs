import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRouter} from '../public/game/osm-routing.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const python=process.env.CITY_MAP_PYTHON||path.join(root,'.cache/city-map-tools/bin/python');
const options={skip:!fs.existsSync(python)};
function run(code){const r=spawnSync(python,['-c',code],{cwd:root,encoding:'utf8'});assert.equal(r.status,0,r.stderr);return r.stdout;}

test('directed shore creates offshore water, preserves an island hole and rejects gaps or contradictory direction',options,()=>{
 run(`
import sys
sys.path.insert(0,'scripts/maps')
from regional_geometry import coverage_context,directed_ocean
from shapely.geometry import box,LineString,Point
region=box(-.2,5.55,-.18,5.56)
frame,roads,display=coverage_context(region,500,3000)
coast=LineString([(-.3,5.55),(-.08,5.55)])
island=LineString(box(-.195,5.54,-.185,5.545).exterior.coords)
ocean,meta=directed_ocean(display,[(1,coast),(2,island)],frame)
assert ocean.contains(Point(-.19,5.53))
assert not ocean.contains(Point(-.19,5.555))
assert not ocean.contains(Point(-.19,5.542))
assert ocean.is_valid and meta['sideSamples']>=10
assert meta['cuts']==meta['dangles']==meta['invalidRings']==0
assert region.bounds[1]>display.bounds[1]
bad=[[(1,LineString([(-.3,5.55),(-.19,5.55)]))],[(1,LineString([(-.3,5.55),(-.19,5.55)])),(2,LineString([(-.08,5.55),(-.19,5.55)]))]]
for lines in bad:
 try:directed_ocean(display,lines,frame)
 except ValueError:pass
 else:raise AssertionError('an unresolved coast was silently filled')
assert directed_ocean(display,[],frame)[0].is_empty
`);
});

test('boundary routing preserves consecutive native crossings but never joins separately retained runs',options,()=>{
 run(`
import sys
sys.path.insert(0,'scripts/maps')
from regional_geometry import retained_road_pairs,retained_road_geometry,coverage_context
from shapely.geometry import box
from shapely.ops import unary_union
from shapely.prepared import prep
coverage=prep(unary_union([box(0,0,1,1),box(3,0,4,1)]))
assert retained_road_pairs([1,2,3,4],[(.5,.5),(1.2,.5),(2.8,.5),(3.5,.5)],coverage)==[(1,2),(3,4)]
geometry=retained_road_geometry([1,2,3,4],[(.5,.5),(1.2,.5),(2.8,.5),(3.5,.5)],[(1,2),(3,4)])
assert geometry.geom_type=='MultiLineString' and len(geometry.geoms)==2
assert list(geometry.geoms[0].coords)==[(.5,.5),(1.2,.5)]
assert retained_road_pairs([5,6],[(-1,.5),(5,.5)],coverage)==[(5,6)]
assert retained_road_pairs([7,8],[(2,2),(2,3)],coverage)==[]
for road,offshore in [(-1,3000),(2001,3000),(500,10001),(float('nan'),3000)]:
 try:coverage_context(box(0,5,1,6),road,offshore)
 except ValueError:pass
 else:raise AssertionError('unbounded context accepted')
`);
});

test('actual OSM extraction includes a shoreline outside the legal polygon and a native through-road with no internal nodes',options,()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worldfolk-boundary-osm-'));
 try{
  const region=path.join(dir,'region.json'),source=path.join(dir,'fixture.osm'),output=path.join(dir,'output');
  fs.writeFileSync(region,JSON.stringify({region:{type:'Feature',geometry:{type:'Polygon',coordinates:[[[-.4,5.4],[-.399,5.4],[-.399,5.401],[-.4,5.401],[-.4,5.4]]]}}}));
  fs.writeFileSync(source,'<osm version="0.6"><node id="1" lon="-.401" lat="5.4005"/><node id="2" lon="-.398" lat="5.4005"/><node id="3" lon="-.41" lat="5.3998"/><node id="4" lon="-.39" lat="5.3998"/><way id="10"><nd ref="1"/><nd ref="2"/><tag k="highway" v="residential"/><tag k="surface" v="gravel"/><tag k="oneway" v="yes"/></way><way id="11"><nd ref="3"/><nd ref="4"/><tag k="natural" v="coastline"/></way></osm>');
  const r=spawnSync(python,['scripts/maps/extract.py',source,output,'--region-json',region,'--source-url','https://example.org/ghana-261022.osm.pbf','--road-context-metres','0','--offshore-context-metres','500'],{cwd:root,encoding:'utf8',timeout:30000});assert.equal(r.status,0,r.stderr);
  const layers=JSON.parse(fs.readFileSync(path.join(output,'layers.json'))),graph=JSON.parse(fs.readFileSync(path.join(output,'graph.json'))),provenance=JSON.parse(fs.readFileSync(path.join(output,'graph-provenance.json'))),metadata=JSON.parse(fs.readFileSync(path.join(output,'source.json')));
  assert.equal(layers.road.length,1);assert.equal(layers.road[0].properties.surface,'unpaved');assert.equal(layers.road[0].properties.surface_raw,'gravel');
  assert.ok(layers.water.some(f=>f.id===0&&f.properties.class==='ocean'));assert.equal(metadata.ocean.seaFaces,1);
  assert.deepEqual(provenance.nodeIds,[1,2]);assert.deepEqual(provenance.wayIds,[10]);assert.deepEqual(graph.nodes,[[-.401,5.4005],[-.398,5.4005]]);assert.equal(graph.edges.length,1);
  assert.deepEqual(layers.road[0].geometry.coordinates,graph.nodes,'rendered connector retains the same endpoints as routing');
  assert.ok(graph.bounds[0]<metadata.regionBounds[0]&&graph.bounds[2]>metadata.regionBounds[2]);
  const router=createRouter(graph);assert.ok(router.route(graph.nodes[0],graph.nodes[1],'driving').distance>300);
  assert.equal(graph.edges[0][4]&1,1);assert.equal(graph.edges[0][4]&2,0,'one-way access survives boundary retention');
  // This router snaps to usable nodes within 400 m; a reverse request on this
  // sparse fixture can snap to the other endpoint. Its reported road path must
  // still run in the native allowed direction, never against the one-way edge.
  assert.deepEqual(router.route(graph.nodes[1],graph.nodes[0],'driving').geometry.coordinates,graph.nodes);
  assert.match(metadata.extractor_sha256,/^[a-f0-9]{64}$/);assert.match(metadata.geometry_recipe_sha256,/^[a-f0-9]{64}$/);
  const pin=path.join(dir,'pin.json'),controls=path.join(dir,'controls.json'),report=path.join(dir,'audit.json');
  fs.writeFileSync(pin,JSON.stringify({sha256:metadata.sha256,url:metadata.source}));
  fs.writeFileSync(controls,JSON.stringify([{id:'land',position:[-.3995,5.4005],water:false},{id:'sea',position:[-.3995,5.3995],water:true}]));
  const audit=()=>spawnSync(python,['scripts/city/audit-regional-context.py','--candidate',output,'--native-source',source,'--source-pin',pin,'--controls',controls,'--output',report],{cwd:root,encoding:'utf8',timeout:30000});
  const good=audit();assert.equal(good.status,0,good.stderr);
  const witness=JSON.parse(fs.readFileSync(report));assert.equal(witness.nativeConsecutiveEdges,1);assert.equal(witness.graphNodesWitnessed,2);assert.ok(witness.coastSideSamples>=2);assert.equal(witness.mapActivationAccepted,false);
  const acceptedReport=fs.readFileSync(report,'utf8');
  const graphFile=path.join(output,'graph.json'),layersFile=path.join(output,'layers.json');
  for(const [file,mutate,pattern] of [
   [graphFile,v=>{v.bounds[0]+=.000001},/Graph bounds differ from retained nodes/],
   [graphFile,v=>{v.nodes.reverse()},/Graph node differs from native coordinate/],
   [graphFile,v=>{[v.edges[0][0],v.edges[0][1]]=[v.edges[0][1],v.edges[0][0]]},/Invented or duplicated native road segment/],
   [graphFile,v=>{v.edges[0][4]=7},/access\/direction flags differ/],
   [graphFile,v=>{v.restrictions.push([0,0,0,'no_left_turn'])},/turn restrictions differ/],
   [layersFile,v=>{v.road[0].geometry.coordinates[0][0]+=.000001},/Rendered road and graph segments differ/],
   [layersFile,v=>{v.water.find(f=>f.id===0).geometry={type:'Polygon',coordinates:[[[-.41,5.39],[-.39,5.39],[-.39,5.41],[-.41,5.41],[-.41,5.39]]]}},/violates native coastline direction/],
  ]){
   const original=fs.readFileSync(file,'utf8'),changed=JSON.parse(original);mutate(changed);fs.writeFileSync(file,JSON.stringify(changed));
   const bad=audit();assert.notEqual(bad.status,0);assert.match(bad.stderr,pattern);assert.equal(fs.readFileSync(report,'utf8'),acceptedReport,'failed audit preserves prior report');fs.writeFileSync(file,original);
  }
  fs.writeFileSync(pin,JSON.stringify({sha256:'0'.repeat(64),url:metadata.source}));const badPin=audit();assert.notEqual(badPin.status,0);assert.match(badPin.stderr,/checksum/);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
