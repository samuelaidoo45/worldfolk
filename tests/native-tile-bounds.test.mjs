import test from 'node:test';
import assert from 'node:assert/strict';
import {bundledTileBounds,bundledTileQuery} from '../public/game/native-tile-bounds.js';
import {nativeCollisionSnapshot} from '../public/game/building-physics.js';
import {createArchitecture} from '../public/game/real-buildings.js';
import {offsetMetres} from '../public/game/motion.js';
import {loadBuildingTiles,lazyBuildings,referenceNativeSnapshot,tileCoordinate} from './helpers/native-building-reference.mjs';

test('unknown tile metadata keeps the exact fallback; buffered neighbours cannot be rejected at seams',()=>{
 const origin=[-.192573,5.550543],query=bundledTileQuery(origin,90);
 for(const tile of [undefined,null,{},0,{z:9,x:0,y:0},{z:16,x:0,y:0},{z:15,x:-1,y:0},{z:15,x:0,y:32768}])assert.equal(query(tile),true);
 const tile=tileCoordinate(origin,15),b=bundledTileBounds(tile);
 assert.equal(query(tile),true);
 for(const [lng,lat] of [[b[0],b[1]],[b[2],b[3]],[b[0],b[3]],[b[2],b[1]]])assert.equal(bundledTileQuery([lng,lat],0)(tile),true);
 assert.equal(bundledTileQuery(offsetMetres(origin,15000,15000),90)(tile),false);
 assert.equal(bundledTileQuery(offsetMetres(origin,15000,15000),90,{id:'unreviewed',sourceSha256:'a'.repeat(64)})(tile),true,'unreviewed releases never discard geometry');
});

test('actual native tiles retain exact collision IDs, ordering, clipped rings, holes and bounds',()=>{
 let selected=0,avoided=0,holes=0;
 for(const origin of [[-.192573,5.550543],[-.175,5.624],[-.1813,5.6169],[-.189,5.549],[-.187,5.556]])for(const z of [14,15]){
  const tiles=loadBuildingTiles(origin,z),oldStats={decodes:0},newStats={decodes:0};
  const expected=referenceNativeSnapshot(lazyBuildings(tiles,oldStats),origin),actual=nativeCollisionSnapshot(lazyBuildings(tiles,newStats),origin);
  assert.deepEqual(actual,expected,`native ${z} at ${origin}`);
  assert.ok(newStats.decodes<=oldStats.decodes);selected+=actual.length;avoided+=oldStats.decodes-newStats.decodes;holes+=actual.filter(f=>f.rings.length>1).length;
 }
 assert.ok(selected>100,'exercises real nearby footprints');assert.ok(holes>0,'actual courtyard holes are compared');assert.ok(avoided>10000,'actually avoids coordinate decoding');
});

test('far lazy geometry is not touched by collision or facade refresh, while missing metadata still decodes',()=>{
 const origin=[-.192573,5.550543],tile=tileCoordinate(offsetMetres(origin,20000,0),15);let reads=0;
 const ring=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(p=>offsetMetres(origin,...p));
 const make=metadata=>({id:987654321011,properties:{height:5},tile:metadata,get geometry(){reads++;return {type:'Polygon',coordinates:[ring]};}});
 assert.deepEqual(nativeCollisionSnapshot([make(tile)],origin),[]);assert.equal(reads,0);
 assert.equal(nativeCollisionSnapshot([make(undefined)],origin).length,1);assert.equal(reads,1);
 const oldClock=Date.now,oldMedia=globalThis.matchMedia;Date.now=()=>2000;globalThis.matchMedia=()=>({matches:false});
 try{
  const model=createArchitecture({on(){},querySourceFeatures:()=>[make(tile)]});model.update(origin);
  assert.equal(model.details.length,0);assert.equal(reads,1,'facades also reject before the getter');
 }finally{Date.now=oldClock;globalThis.matchMedia=oldMedia;}
});

test('native-tile rejection retains the same selected facade geometry and design as the full fallback',()=>{
 const oldClock=Date.now,oldMedia=globalThis.matchMedia;Date.now=()=>2000;globalThis.matchMedia=()=>({matches:false});
 try{
  for(const origin of [[-.187,5.556],[-.1813,5.6169]]){
   const tiles=loadBuildingTiles(origin,15),raw=lazyBuildings(tiles);
   const fallback=raw.map(f=>({id:f.id,properties:f.properties,get geometry(){return f.geometry;}}));
   const model=features=>{const a=createArchitecture({on(){},querySourceFeatures:()=>features});a.update(origin);return a.details;};
   const selected=model(raw);assert.ok(selected.length>50);assert.deepEqual(selected,model(fallback));
  }
 }finally{Date.now=oldClock;globalThis.matchMedia=oldMedia;}
});
