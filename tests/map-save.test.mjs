import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {ACTIVE_MAP_RELEASE,mapIdentity} from '../public/game/map-release.js';
import {savedMapIdentity,savedMapCompatible,assertSavedMap,stampSavedMapLife,SAVED_MAP_SQL,savedMapSqlValues} from '../public/game/map-save.js';
import {startingLife} from '../public/game/life-catalog.js';

const next={id:'accra-20261022-v3',sourceSha256:'a'.repeat(64)};
const current=mapIdentity();
test('untagged historical positions and trips belong only to exact v1',()=>{
  const old={home:'osu',rest:{kind:'sleep'},transit:{coordinates:[[0,0],[1,1]],progress:.4},flight:null};
  assert.deepEqual(savedMapIdentity(old),current);
  assert.equal(savedMapCompatible(JSON.stringify(old)),true);
  assert.equal(savedMapCompatible({flight:false,transit:false}),true,'idle legacy socket attachments remain usable');
  assert.equal(savedMapCompatible(old,next),false);
  assert.equal(savedMapCompatible({...old,mapRelease:next},next),false,'an old trip cannot inherit a new position release');
  const upgraded=stampSavedMapLife(old);
  assert.deepEqual(upgraded.mapRelease,current);assert.deepEqual(upgraded.transit.mapRelease,current);
  assert.equal(old.mapRelease,undefined);assert.equal(old.transit.mapRelease,undefined);
  assert.deepEqual(upgraded.rest,old.rest);assert.deepEqual(upgraded.transit.coordinates,old.transit.coordinates);
});
test('current, future and rollback provenance cannot silently cross releases',()=>{
  const future={mapRelease:next,transit:{mapRelease:next,progress:.7},flight:null,money:100000,inventory:{rice:4}};
  assert.equal(savedMapCompatible(future,next),true);
  assert.equal(savedMapCompatible(future),false);
  assert.throws(()=>stampSavedMapLife(future),error=>error.code==='MAP_SAVE_MIGRATION_REQUIRED'&&error.status===409);
  assert.deepEqual(stampSavedMapLife(future,next),future);
  for(const mapRelease of [null,{},'accra-v1',{id:current.id},{...current,sourceSha256:'b'.repeat(64)}])assert.equal(savedMapCompatible({mapRelease}),false);
  for(const value of ['broken','null','[]','1',null,[],false])assert.equal(savedMapCompatible(value),false);
  assert.equal(savedMapCompatible({mapRelease:current,flight:{mapRelease:next}}),false);
  assert.equal(savedMapCompatible({mapRelease:current,transit:true}),false);
  assert.throws(()=>assertSavedMap({mapRelease:next}),/migration/);
});
test('new characters receive server-selected position provenance',()=>{
  for(const place of [null,{id:'mall',lng:-.17,lat:5.62}]){
    const start=startingLife(.3,.5,place);
    assert.deepEqual(start.life.mapRelease,current);assert.equal(savedMapCompatible(start.life),true);
    assert.equal(start.money,100000);
  }
});
test('SQLite checkpoint guard preserves mismatched, corrupt and concurrently migrated saves',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('CREATE TABLE players(id TEXT PRIMARY KEY, life_json TEXT NOT NULL, pos_lng REAL, revision INTEGER, last_move_at INTEGER)');
    const insert=db.prepare('INSERT INTO players VALUES(?,?,?,?,?)');
    const update=db.prepare(`UPDATE players SET pos_lng=?,life_json=json_set(life_json,'$.elevation',?,'$.mapRelease',json(?)),last_move_at=? WHERE id=? AND revision=? AND last_move_at<=? AND ${SAVED_MAP_SQL}`);
    const originals=[{}, {mapRelease:current,inventory:{rice:5},rest:{kind:'sleep'},home:'osu'}, {mapRelease:next}, {mapRelease:null}, [], null, 'broken'];
    for(const [i,life] of originals.entries()){
      const raw=life==='broken'?'broken':JSON.stringify(life),id=String(i);insert.run(id,raw,-.18,2,1000);
      const changed=update.run(-.17999,0,JSON.stringify(current),2000,id,2,1000,...savedMapSqlValues());
      const row=db.prepare('SELECT * FROM players WHERE id=?').get(id);
      assert.equal(changed.changes,i<2?1:0);
      if(i<2){assert.deepEqual(JSON.parse(row.life_json),{...life,elevation:0,mapRelease:current});assert.equal(row.pos_lng,-.17999)}
      else {assert.equal(row.life_json,raw);assert.equal(row.pos_lng,-.18)}
    }
    // A map metadata transition racing an old socket is blocked even if a
    // faulty caller failed to increment revision. Ordinary revision CAS remains.
    db.prepare('UPDATE players SET life_json=? WHERE id=?').run(JSON.stringify({mapRelease:next}),'0');
    assert.equal(update.run(-.17,0,JSON.stringify(current),3000,'0',2,2000,...savedMapSqlValues()).changes,0);
    assert.equal(update.run(-.17,0,JSON.stringify(next),3000,'1',2,2000,...savedMapSqlValues(next)).changes,0);
    db.prepare('UPDATE players SET life_json=?,revision=revision+1 WHERE id=?').run(JSON.stringify({mapRelease:next}),'1');
    assert.equal(update.run(-.17,0,JSON.stringify(next),3000,'1',2,2000,...savedMapSqlValues(next)).changes,0);
    assert.equal(update.run(-.17,0,JSON.stringify(next),3000,'1',3,2000,...savedMapSqlValues(next)).changes,1);
    assert.equal(ACTIVE_MAP_RELEASE.id,'accra-v1','fixtures must not activate prepared geography');
  }finally{db.close()}
});
