import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {createEntryClearanceProbe} from '../scripts/city/entry-clearance.mjs';
import {createOfflineTileScene,nearbyWalkingStarts} from '../scripts/city/audit-entry-clearance.mjs';
import {buildExplicitAliasClaims} from '../scripts/city/save-reference-aliases.mjs';
import {CITY_PLACES} from '../public/game/city-places.js';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
import {spawnSync} from 'node:child_process';

const centre = [-.32, 5.75];
const at = (x, z) => [centre[0] + x / (111320 * Math.cos(centre[1] * Math.PI / 180)), centre[1] + z / 111320];
const ring = (x, z, w, d) => [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],[x-w/2,z-d/2]].map(p => at(...p));
const feature = (id, rings, properties = {}) => ({id, properties: {height: 4.5, ...properties}, geometry: {type: 'Polygon', coordinates: rings}});
const probe = buildings => createEntryClearanceProbe(async () => ({complete: true, buildings}));

test('ground probe retains exact native holes and the player-radius clearance at a courtyard edge', async () => {
  const p = probe([feature(123, [ring(0,0,20,20), ring(0,0,6,6)])]);
  assert.equal((await p.point(at(0,0))).status, 'clear-under-current-ground-contract');
  assert.equal((await p.point(at(2.7,0))).status, 'blocked');
  assert.equal((await p.point(at(5,0))).status, 'blocked');
  assert.equal((await p.point(at(11,0))).status, 'clear-under-current-ground-contract');
});

test('neighbouring native walls and overhang height rules use the actual runtime collision contract', async () => {
  const own = feature(123, [ring(-8,0,4,4)]), neighbour = feature(124, [ring(0,0,4,4)]);
  assert.equal((await probe([own,neighbour]).point(at(0,0))).status, 'blocked');
  const roof = feature(124, [ring(0,0,4,4)], {min_height: 6});
  assert.equal((await probe([own,roof]).point(at(0,0))).status, 'clear-under-current-ground-contract');
});

test('a clear endpoint cannot conceal a wall across its straight approach', async () => {
  const p = probe([feature(123, [ring(0,0,3,10)])]);
  assert.equal((await p.point(at(-12,0))).collider, null); assert.equal((await p.point(at(12,0))).collider, null);
  const result = await p.straightApproach(at(-12,0), at(12,0));
  assert.equal(result.status, 'straight-approach-blocked'); assert.equal(result.accepted, false);
  assert.ok(result.distanceFromStartMetres > 9 && result.distanceFromStartMetres < 12);
});

test('curved-route availability is not inferred from direct approach failure and distant probes remain bounded', async () => {
  const p = probe([]), direct = await p.straightApproach(at(0,0),at(20,0));
  assert.equal(direct.status, 'straight-approach-clear-under-current-ground-contract'); assert.equal(direct.accepted, false);
  assert.equal((await p.straightApproach(at(0,0),at(700,0))).status, 'held');
});

test('bounded curved discovery goes around a wall and replays the unchanged obstacles at full radius', async () => {
  const p=probe([feature(123,[ring(0,0,3,10)])]),from=at(-12,0),to=at(12,0);
  const result=await p.curvedApproach(from,to);
  assert.equal(result.status,'curved-approach-clear-under-current-ground-contract');
  assert.equal(result.accepted,false);assert.deepEqual(result.coordinates[0],from);assert.deepEqual(result.coordinates.at(-1),to);
  assert.ok(result.coordinates.some(point=>Math.abs((point[1]-centre[1])*111320)>5.5));
  assert.ok(result.lengthMetres>24);assert.ok(result.visited<=20000);
});

test('a clear courtyard enclosed by native walls remains held when no ground approach exists', async () => {
  const p=probe([feature(123,[ring(0,0,20,20),ring(0,0,6,6)])]);
  assert.equal((await p.point(at(0,0))).collider,null);
  const result=await p.curvedApproach(at(-20,0),at(0,0));
  assert.equal(result.status,'held');assert.equal(result.reason,'no-ground-path-in-bounded-window');
});

test('a fixed discovery snapshot cannot certify a path that fails refreshed-context replay', async () => {
  let reads=0;
  const p=createEntryClearanceProbe(async()=>({complete:true,buildings:++reads===1?[]:[feature(123,[ring(0,0,3,10)])]}));
  const result=await p.curvedApproach(at(-12,0),at(12,0));
  assert.equal(result.status,'held');assert.equal(result.reason,'curved-runtime-replay-blocked');assert.equal(result.coordinates,undefined);
});

test('missing context, unapproved tile shortcuts and refresh decode failure never publish a clear point', async () => {
  await assert.rejects(createEntryClearanceProbe(async () => ({complete:false,buildings:[]})).point(centre), /Incomplete/);
  await assert.rejects(probe([{...feature(123,[ring(0,0,4,4)]),tile:{z:15,x:1,y:1}}]).point(centre), /conservative/);
  let broken = false;
  const p = createEntryClearanceProbe(async () => ({complete:true,buildings:broken?[{id:123,properties:{},get geometry(){throw Error('Fixture decode failure');}}]:[]}));
  assert.equal((await p.point(centre)).collider,null);broken=true;
  await assert.rejects(p.point(centre),/failed to refresh/);
  broken=false;assert.equal((await p.point(centre)).collider,null);
});

test('tile inventory mismatch is held, and bounded cache evidence is rechecked after reading', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'worldfolk-entry-'));
  const z=15,x=Math.floor((centre[0]+180)/360*2**z),y=Math.floor((1-Math.asinh(Math.tan(centre[1]*Math.PI/180))/Math.PI)/2*2**z);
  const inventory={},sha=createHash('sha256').update(Buffer.alloc(0)).digest('hex');
  try{
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      const name=`${z}/${x+dx}/${y+dy}.pbf`;await fs.mkdir(path.dirname(path.join(dir,name)),{recursive:true});await fs.writeFile(path.join(dir,name),Buffer.alloc(0));inventory[name]={sha256:sha,bytes:0};
    }
    const mismatch=structuredClone(inventory);mismatch[Object.keys(mismatch)[0]].sha256='0'.repeat(64);
    await assert.rejects(createOfflineTileScene(dir,z,mismatch).at(centre),/inventory/);
    const scene=createOfflineTileScene(dir,z,inventory);assert.equal((await scene.at(centre)).complete,true);await scene.verify();
    await fs.writeFile(path.join(dir,Object.keys(inventory)[0]),Buffer.from([1]));
    await assert.rejects(scene.verify(),/changed/);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('all eleven aliases use explicit model/source bindings, including the separate Polo land-use field', () => {
  const before=JSON.stringify(CITY_PLACES),claims=buildExplicitAliasClaims(CITY_PLACES,CITY_LANDMARKS);
  assert.equal(claims.length,11);assert.ok(claims.every(c=>c.accepted===false&&c.legacySearchNamespaceProven===false));
  const field=claims.find(c=>c.id==='g_-1735_56163');assert.equal(field.layer,'landuse');assert.deepEqual(field.sourceIds,[890787154]);
  assert.equal(claims.filter(c=>c.packageId==='holy-trinity').length,2,'both established cathedral aliases remain');
  assert.equal(JSON.stringify(CITY_PLACES),before);
});

test('alias name/package/source changes require explicit review rather than nearest-name substitution', () => {
  const places=structuredClone(CITY_PLACES);places.find(p=>p.id==='g_-2121_55331').name='Another lighthouse';
  assert.throws(()=>buildExplicitAliasClaims(places,CITY_LANDMARKS),/explicit review/);
  assert.throws(()=>buildExplicitAliasClaims(CITY_PLACES,CITY_LANDMARKS.filter(l=>l.id!=='holy-trinity')),/explicit review/);
  const models=CITY_LANDMARKS.map(l=>l.id==='holy-trinity'?{...l,sourceIds:[]}:l);
  assert.throws(()=>buildExplicitAliasClaims(CITY_PLACES,models),/native source/);
});

test('alternative approach discovery uses bounded real walking-node queries and never invents a spawn',()=>{
  let calls=0;const observed=[];
  const router={walkingArrival(p){calls++;const node=at(Math.round((p[0]-centre[0])*110000/10)*10,Math.round((p[1]-centre[1])*111320/10)*10);observed.push(node);return node;}};
  const before=[...centre],result=nearbyWalkingStarts(router,centre,centre);
  assert.equal(calls,24);assert.ok(result.length<=8);assert.deepEqual(centre,before);
  assert.ok(result.every(p=>observed.some(q=>JSON.stringify(p)===JSON.stringify(q))));
  assert.ok(result.every(p=>JSON.stringify(p)!==JSON.stringify(centre)));
});

test('the native alias audit cannot mark an empty source claim as witnessed by vacuous agreement',()=>{
  const code=`import importlib.util,sys
sys.path.insert(0,'scripts/city')
s=importlib.util.spec_from_file_location('audit','scripts/city/audit-save-aliases.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
rows=[{'id':str(i),'layer':'building','sourceIds':[2*i+2]} for i in range(11)]
m.validate_claims(rows)
for invalid in ([],[0],[-1],[True],[2,2]):
 rows[0]['sourceIds']=invalid
 try:m.validate_claims(rows)
 except ValueError:pass
 else:raise AssertionError('invalid native claim accepted')`;
  const result=spawnSync('python3',['-c',code],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);
});
