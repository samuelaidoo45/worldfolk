import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import vectorTile from '@mapbox/vector-tile';
import Pbf from 'pbf';
import {buildMapBundle,tileRanges} from '../scripts/maps/build-tiles.mjs';
import {readRoadGraph,createRouter} from '../public/game/osm-routing.js';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function fixture(){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'worldfolk-map-bundle-')),input=path.join(dir,'candidate'),out=path.join(dir,'version-2'),sourcePin=path.join(dir,'pin.json');await fs.mkdir(input);
 const n=2**14,x=Math.floor((-.19+180)/360*n),y=Math.floor((1-Math.asinh(Math.tan(5.55*Math.PI/180))/Math.PI)/2*n),lng=(x+.5)/n*360-180,lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/n)))*180/Math.PI;
 const p=(dx,dy)=>[lng+dx,lat+dy],ring=r=>[p(-r,-r),p(r,-r),p(r,r),p(-r,r),p(-r,-r)],bounds=[lng-.003,lat-.003,lng+.003,lat+.003];
 const building={type:'Feature',id:246,properties:{osm_type:'way',osm_id:123,height:12,'roof:shape':'hipped'},geometry:{type:'Polygon',coordinates:[ring(.001),ring(.0002).reverse()]}};
 const nodes=[p(-.0003,0),p(0,.0002),p(.0003,0)],road={type:'Feature',id:10,properties:{name:'Audited Street',class:'street',surface_raw:'gravel',surface:'unpaved'},geometry:{type:'LineString',coordinates:nodes}};
 const layers={building:[building],road:[road],landuse:[],water:[],waterway:[],vegetation:[],surface:[],poi:[],place:[]};
 const graph={version:1,bounds,nodes,edges:[[0,1,40,8,5,0],[1,2,40,8,5,0]],names:['Audited Street'],restrictions:[]};
 const source={sha256:'a'.repeat(64),source:'https://download.geofabrik.de/africa/ghana-261022.osm.pbf',displayBounds:bounds,regionBounds:[lng-.002,lat-.002,lng+.002,lat+.002],graphBounds:bounds};
 await fs.writeFile(sourcePin,JSON.stringify({sha256:source.sha256,url:source.source,providerDataThrough:'2026-10-22T20:21:33Z'}));
 for(const [name,value] of Object.entries({source,layers,graph,places:[{id:20,name:'Fixture school',lng,lat,type:'school'}]}))await fs.writeFile(path.join(input,name+'.json'),JSON.stringify(value));
 return {dir,input,out,sourcePin,building,graph,source,options:{input,out,sourcePin,minzoom:14,maxzoom:14}};
}
test('immutable bundle preserves source holes/IDs, usable curved graph, search and per-file integrity',async()=>{
 const f=await fixture();try{
  f.source.coverageBounds=[...f.source.displayBounds];f.source.legacySupport={bounds:[...f.source.displayBounds],sourceSha256:'b'.repeat(64)};f.source.accountingCounts={building:{region:1},road:{region:1}};
  const layers=JSON.parse(await fs.readFile(path.join(f.input,'layers.json')));layers.building[0].properties.accounting_scope='region';layers.road[0].properties.accounting_scope='region';f.building.properties.accounting_scope='region';
  await fs.writeFile(path.join(f.input,'layers.json'),JSON.stringify(layers));await fs.writeFile(path.join(f.input,'source.json'),JSON.stringify(f.source));
  const originalGraph=await fs.readFile(path.join(f.input,'graph.json')),manifest=await buildMapBundle(f.options);
  assert.deepEqual(manifest.bounds,f.source.displayBounds);assert.notDeepEqual(manifest.bounds,manifest.regionBounds);
  assert.deepEqual(manifest.legacySupport,f.source.legacySupport);assert.deepEqual(manifest.accountingCounts,f.source.accountingCounts);assert.deepEqual(manifest.coverageBounds,f.source.coverageBounds);
  assert.equal(manifest.mapActivationAccepted,false);assert.equal(manifest.source,f.source.source);assert.equal(manifest.tiles,1);
  const integrityBytes=await fs.readFile(path.join(f.out,'integrity.json')),integrity=JSON.parse(integrityBytes);assert.equal(hash(integrityBytes),manifest.integrity.sha256);
  for(const [name,record] of Object.entries(integrity)){const bytes=await fs.readFile(path.join(f.out,name));assert.equal(bytes.length,record.bytes);assert.equal(hash(bytes),record.sha256);}
  const downloads=JSON.parse(await fs.readFile(path.join(f.out,'downloads.json'))),source=JSON.parse(gunzipSync(await fs.readFile(path.join(f.out,downloads.find(n=>n.startsWith('source-building-'))))));
  assert.deepEqual(source.features,[f.building],'archive contains original uncut polygon and hole');
  const tilePath=Object.keys(integrity).find(n=>n.endsWith('.pbf')),tile=new vectorTile.VectorTile(new Pbf(await fs.readFile(path.join(f.out,tilePath)))),building=tile.layers.building.feature(0);
  assert.equal(building.id,246);assert.equal(building.properties.osm_id,123);assert.equal(building.loadGeometry().length,2,'tile keeps the courtyard hole');assert.equal(building.properties['roof:shape'],'hipped');
  const bytes=await fs.readFile(path.join(f.out,'graph.bin')),graph=readRoadGraph(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),route=createRouter(graph).route(f.graph.nodes[0],f.graph.nodes[2],'driving');
  assert.equal(graph.edgeData[4],5,'forward driving/walking flags preserved');assert.equal(route.geometry.coordinates.length,3,'compaction retains the curved native path');assert.equal(route.distance,80);assert.ok(route.geometry.coordinates[1][1]>route.geometry.coordinates[0][1]);
  assert.ok(JSON.parse(await fs.readFile(path.join(f.out,'streets.json'))).some(r=>r.name==='Audited Street'));
  assert.deepEqual(await fs.readFile(path.join(f.input,'graph.json')),originalGraph,'source graph is not compacted in place');
  await assert.rejects(fs.access(path.join(f.out,'graph.json')),'raw build-only graph is not shipped');
  await assert.rejects(buildMapBundle(f.options),/overwrite/);assert.equal(hash(await fs.readFile(path.join(f.out,'integrity.json'))),manifest.integrity.sha256);
 }finally{await fs.rm(f.dir,{recursive:true,force:true});}
});
test('bad provenance, tile budgets and incomplete builds cannot publish or leave an output lock',async()=>{
 const f=await fixture();try{
  await assert.rejects(buildMapBundle({...f.options,out:undefined}),/Explicit/);
  await assert.rejects(buildMapBundle({...f.options,minzoom:10,maxzoom:15,maxTiles:1}),/Tile budget/);
  const pin=JSON.parse(await fs.readFile(f.sourcePin));await fs.writeFile(f.sourcePin,JSON.stringify({...pin,sha256:'b'.repeat(64)}));await assert.rejects(buildMapBundle(f.options),/pinned/);await fs.writeFile(f.sourcePin,JSON.stringify(pin));
  await fs.writeFile(path.join(f.input,'source.json'),JSON.stringify({...f.source,accountingCounts:{building:{region:99}}}));await assert.rejects(buildMapBundle(f.options),/accounting counts/);await fs.writeFile(path.join(f.input,'source.json'),JSON.stringify(f.source));
  await fs.writeFile(path.join(f.input,'places.json'),JSON.stringify([{name:'x'.repeat(3000)}]));await assert.rejects(buildMapBundle({...f.options,maxAssetBytes:1024}),/Asset exceeds/);
  await assert.rejects(fs.access(f.out));await assert.rejects(fs.access(f.out+'.lock'));assert.ok(!(await fs.readdir(f.dir)).some(n=>n.includes('staging-')));
 }finally{await fs.rm(f.dir,{recursive:true,force:true});}
});
test('concurrent builds never overwrite the same immutable version',async()=>{
 const f=await fixture();try{const results=await Promise.allSettled([buildMapBundle(f.options),buildMapBundle(f.options)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1);assert.equal(JSON.parse(await fs.readFile(path.join(f.out,'manifest.json'))).mapActivationAccepted,false);}finally{await fs.rm(f.dir,{recursive:true,force:true});}
});
test('tile range validation bounds coordinates and handles the world edge',()=>{
 assert.throws(()=>tileRanges([0,0,0,1],10,15),/bounds/);assert.throws(()=>tileRanges([0,0,1,90],10,15),/bounds/);
 assert.deepEqual(tileRanges([-180,-85,180,85],0,0),[{z:0,x0:0,x1:0,y0:0,y1:0,count:1}]);
});
test('independent feature batches merge into the same tile without duplicated or lost contours',async()=>{
 const f=await fixture();try{
  const layers=JSON.parse(await fs.readFile(path.join(f.input,'layers.json')));
  layers.building=[0,1,2].map(i=>({...f.building,id:246+i*2,properties:{...f.building.properties,osm_id:123+i}}));
  await fs.writeFile(path.join(f.input,'layers.json'),JSON.stringify(layers));
  const large=await buildMapBundle(f.options),smallOut=f.out+'-small';await buildMapBundle({...f.options,out:smallOut,batchFeatures:1});
  const integrity=JSON.parse(await fs.readFile(path.join(f.out,'integrity.json'))),name=Object.keys(integrity).find(n=>n.endsWith('.pbf'));
  const expected=await fs.readFile(path.join(f.out,name)),actual=await fs.readFile(path.join(smallOut,name));assert.deepEqual(actual,expected,'batch size cannot change tile content');
  const tile=new vectorTile.VectorTile(new Pbf(actual));assert.equal(tile.layers.building.length,3);assert.deepEqual([0,1,2].map(i=>tile.layers.building.feature(i).id),[246,248,250]);assert.equal(large.layers.building,3);
 }finally{await fs.rm(f.dir,{recursive:true,force:true});}
});
