import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync,gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {loadTerrainChunk,TerrainSampler,terrainPosition,terrainCoordinate,TERRAIN_BYTES,TERRAIN_NO_DATA} from '../public/game/terrain-data.js';
import {createTerrainReviewModel} from '../public/game/terrain-model.js';
import {disposeScene} from '../public/game/render-utils.js';
const root=new URL('../',import.meta.url),base=new URL('public/game/assets/terrain/',root);
const manifest=JSON.parse(await readFile(new URL('manifest.json',base)));
const checksum=bytes=>createHash('sha256').update(bytes).digest('hex');

test('regional DEM pins, byte budgets and overlapping borders agree; artifacts stay missing',async()=>{
  assert.equal(manifest.status,'prepared-not-gameplay-enabled');
  assert.equal(manifest.chunks.length,112); assert.equal(manifest.source.sourcePins.length,135);
  assert.equal(manifest.source.acquisitionDate,null); assert.equal(manifest.gridSize,257);
  const tiles=new Map();let bytes=0,invalid=0;
  for(const entry of manifest.chunks){
    const packed=await readFile(new URL(entry.url,base)),raw=gunzipSync(packed);
    assert.equal(raw.length,TERRAIN_BYTES);assert.equal(checksum(raw),entry.sha256);
    assert.equal(packed.length,entry.compressedBytes);assert.ok(packed.length<=100000);bytes+=packed.length;
    const values=new Int32Array(257**2);let missing=0;
    for(let i=0;i<values.length;i++){values[i]=raw.readInt32LE(i*4);if(values[i]===TERRAIN_NO_DATA)missing++;else assert.ok(values[i]>=-2500&&values[i]<=15000);}
    assert.equal(missing,entry.noDataSamples);invalid+=missing;tiles.set(entry.key,values);
  }
  assert.equal(bytes,manifest.compressedBytes);assert.ok(bytes<=8000000);
  assert.equal(invalid,manifest.noDataSamplesIncludingSharedEdges);assert.ok(invalid>0);
  for(const entry of manifest.chunks){
    const own=tiles.get(entry.key),east=tiles.get(`${entry.x+1}/${entry.y}`),south=tiles.get(`${entry.x}/${entry.y+1}`);
    for(let i=0;i<257;i++){if(east)assert.equal(own[i*257+256],east[i*257]);if(south)assert.equal(own[256*257+i],south[i]);}
  }
});

test('height sampling is bilinear in metres, continuous at chunk edges, bounded and never silently flat',()=>{
  const sampler=new TerrainSampler(manifest,{maxTiles:2}),x=2047,y=1984;
  const make=(tx)=>({key:`${tx}/${y}`,x:tx,y,values:Int32Array.from({length:257**2},(_,i)=>(tx-x)*2560+(i%257)*10+Math.floor(i/257)*20)});
  sampler.set(make(x));sampler.set(make(x+1));
  const sample=(u,v)=>sampler.sample(...terrainCoordinate(x*256+u,y*256+v,12));
  assert.ok(Math.abs(sample(12.25,30.5)-73.25)<1e-6);
  assert.ok(Math.abs(sample(255.999,20)-sample(256.001,20))<.003);
  assert.equal(sampler.sample(0,0),null);assert.equal(sampler.sample(NaN,5.7),null);
  const p=terrainPosition(-.1768,5.6234,12),c=terrainCoordinate(...p,12);assert.ok(Math.abs(c[0]+.1768)<1e-10);assert.ok(Math.abs(c[1]-5.6234)<1e-10);
  const tile=make(x);tile.values[10*257+10]=TERRAIN_NO_DATA;sampler.set(tile);assert.equal(sample(10.2,10.2),null);
  sampler.set(make(x+2));assert.equal(sampler.tiles.size,2);assert.equal(sampler.bytes,2*TERRAIN_BYTES);
  assert.equal(sample(256.1,20),null);sampler.clear();assert.equal(sampler.bytes,0);assert.equal(sample(5,5),null);
});

test('terrain decode checks gzip, automatic HTTP decode, checksums, cancellation and bounded failures',async()=>{
  const entry=manifest.chunks.find(e=>e.noDataSamples>0),packed=await readFile(new URL(entry.url,base)),raw=gunzipSync(packed);
  const options=body=>({base,fetcher:async()=>new Response(body)});
  for(const body of [packed,raw]){const tile=await loadTerrainChunk(entry,options(body));assert.equal(tile.values.length,257**2);assert.ok(tile.values.includes(TERRAIN_NO_DATA));}
  const corrupt=Buffer.from(raw);corrupt[100]^=1;
  await assert.rejects(loadTerrainChunk(entry,options(corrupt)),/checksum/);
  await assert.rejects(loadTerrainChunk(entry,options(new Uint8Array(TERRAIN_BYTES+1))),/budget/);
  await assert.rejects(loadTerrainChunk(entry,options(gzipSync(new Uint8Array(TERRAIN_BYTES+1)))),/budget/);
  await assert.rejects(loadTerrainChunk({...entry,url:'../escape'},options(raw)),/prefix/);
  await assert.rejects(loadTerrainChunk(entry,{...options(raw),signal:AbortSignal.abort()}),{name:'AbortError'});
  await assert.rejects(loadTerrainChunk(entry,{base,fetcher:async()=>new Response('missing',{status:404})}),/404/);
});

test('review terrain retains real heights at both mesh LODs and leaves missing samples as holes',async()=>{
  const entry=manifest.chunks.find(e=>e.key==='2042/1978'),tile=await loadTerrainChunk(entry,{base,fetcher:async()=>new Response(await readFile(new URL(entry.url,base)))});
  const origin=terrainCoordinate(tile.x*256+128,tile.y*256+128,manifest.zoom);
  for(const step of [4,8]){
    const model=createTerrainReviewModel([tile],{origin,zoom:manifest.zoom,step});
    assert.ok(model.cost.vertices<=4225);assert.equal(model.cost.draws,1);assert.equal(model.cost.heightExaggeration,1);
    const geometry=model.group.children[0].geometry,positions=geometry.getAttribute('position');
    assert.ok(Math.abs(positions.getY(0)-tile.values[0]/10)<.0001);
    tile.values[0]=TERRAIN_NO_DATA;
    const holed=createTerrainReviewModel([tile],{origin,zoom:manifest.zoom,step});
    assert.ok(!Array.from(holed.group.children[0].geometry.index.array).includes(0));
    disposeScene(model.group);disposeScene(holed.group);
    tile.values[0]=Math.round(positions.getY(0)*10);
  }
});
