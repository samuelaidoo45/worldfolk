import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSavedReferenceCatalog, reviewSavedReferences} from '../scripts/city/saved-reference-catalog.mjs';
import {CITY_PLACES} from '../public/game/city-places.js';
import {HOMES, JOBS, TERMINALS, propertyId} from '../public/game/life-catalog.js';
import {PUBLIC_PLACE_COORDS, publicPlacePosition} from '../public/game/place-coordinates.js';
import {mapIdentity} from '../public/game/map-release.js';
import {spawnSync} from 'node:child_process';

const inputs = {places: CITY_PLACES, homes: HOMES, jobs: JOBS, terminals: TERMINALS, mapRelease: mapIdentity()};
const catalog = buildSavedReferenceCatalog(inputs), playerId = '00000000-0000-0000-0000-000000000123';
function row(life = {}, changes = {}) {
  return {id: playerId, revision: 4, pos_lng: HOMES[0].lng, pos_lat: HOMES[0].lat, heading: 30, driving: 0,
    place_id: propertyId(playerId, 'starter'), last_move_at: 1000, last_action_at: 1000,
    life_json: JSON.stringify({home: 'starter', properties: ['starter'], inventory: {rice: 4}, ...life}), ...changes};
}
const copy = value => JSON.parse(JSON.stringify(value));

test('all current public/work/property/terminal references have bounded stable identities and independent positions', () => {
  assert.equal(catalog.places.length, 138); assert.equal(catalog.homes.length, 4); assert.equal(catalog.jobs.length, 31); assert.equal(catalog.terminals.length, 3);
  assert.equal(catalog.mapActivationAccepted, false);
  assert.equal(catalog.places.filter(p => p.id === 'ministries-courtyard-public-visit').length, 1, 'new exterior has one stable save identity');
  assert.deepEqual(catalog.places.find(p => p.id === 'ministries-courtyard-public-visit').position, publicPlacePosition('ministries-courtyard-public-visit'));
  for (const p of CITY_PLACES) {
    const position = publicPlacePosition(p.id); assert.deepEqual(position, [p.lng, p.lat]);
    position[0] = 0; assert.deepEqual(publicPlacePosition(p.id), [p.lng, p.lat]);
  }
  assert.equal(Object.getPrototypeOf(PUBLIC_PLACE_COORDS), null); assert.equal(Object.isFrozen(PUBLIC_PLACE_COORDS.mall), true);
  for (const id of ['constructor', '__proto__', 'toString', null, {}, 'not-a-place']) assert.equal(publicPlacePosition(id), null);
  assert.notDeepEqual(catalog.terminals[0].position, catalog.places.find(p => p.id === 'airport').position, 'terminal boarding is separate from the public map marker');
});

test('unknown or duplicate catalogue IDs and unresolved assignment destinations cannot be silently substituted', () => {
  assert.throws(() => buildSavedReferenceCatalog({...inputs, places: [...CITY_PLACES, CITY_PLACES[0]]}), /Duplicate/);
  const jobs = copy(JOBS); jobs[0].steps[0].place = 'not-a-place';
  assert.throws(() => buildSavedReferenceCatalog({...inputs, jobs}), /Unresolved/);
  const homes = copy(HOMES); homes[0].footprint.pop();
  assert.throws(() => buildSavedReferenceCatalog({...inputs, homes}), /closed/);
});

test('every profession and current assignment resolves without altering progress, vehicles, home or funds', () => {
  for (const job of JOBS) {
    const life = {job: job.id, shift: {jobId: job.id, version: 2, step: 1, endsAt: 9000, vehicle: 'car', previousVehicle: 'bicycle'},
      momo: 100, career: {[job.id]: {shifts: 5, earned: 500}}};
    const saved = row(life, {place_id: job.place, money: 100000}), before = copy(saved);
    const result = reviewSavedReferences(saved, catalog);
    assert.equal(result.status, 'references-resolved-not-accepted', job.id + ': ' + result.issues.join(','));
    assert.ok(result.requiredEvidence.includes('active-shift')); assert.equal(result.accepted, false); assert.deepEqual(saved, before);
    assert.ok(result.references.some(r => r.role === 'active-shift:current-task' && r.id === job.steps[1].place));
  }
});

test('rest remains on the owned property and never changes or wakes the saved character', () => {
  const saved = row({rest: {kind: 'sleep', placeId: propertyId(playerId, 'starter'), startedAt: 800}}), before = copy(saved);
  const result = reviewSavedReferences(saved, catalog);
  assert.equal(result.status, 'references-resolved-not-accepted'); assert.ok(result.requiredEvidence.includes('active-rest')); assert.deepEqual(saved, before);
  const mismatched = row({rest: {kind: 'sleep', placeId: 'mall', startedAt: 800}});
  assert.equal(reviewSavedReferences(mismatched, catalog).status, 'held');
});

test('visitor ownership/invites, unknown homes and grid aliases stay held without guessing a substitute', () => {
  for (const saved of [row({}, {place_id: propertyId('00000000-0000-0000-0000-000000000999', 'starter')}),
    row({}, {place_id: 'g_-1000_56000'}), row({}, {place_id: 'home'}), row({home: 'removed-home'}),
    row({properties: ['starter', 'starter']}), row({home: 'osu-flat', properties: ['starter']})]) {
    const before = copy(saved); assert.equal(reviewSavedReferences(saved, catalog).status, 'held'); assert.deepEqual(saved, before);
  }
});

test('pending journeys retain separate route/terminal evidence and orphaned ride places remain held', () => {
  const flight = row({flight: {from: 'airport', to: 'legon', startedAt: 100, endsAt: 500}}, {place_id: 'airport'});
  const result = reviewSavedReferences(flight, catalog);
  assert.equal(result.status, 'references-resolved-not-accepted'); assert.ok(result.requiredEvidence.includes('flight-terminals'));
  assert.deepEqual(result.references.find(r => r.role === 'flight:from').position, [TERMINALS[0].lng, TERMINALS[0].lat]);
  assert.equal(reviewSavedReferences(row({flight: {from: 'airport', to: 'unknown'}}, {place_id: 'airport'}), catalog).status, 'held');
  const ride = row({transit: {rideId: 'fixture-ride', progress: .6}}, {place_id: 'ride_fixture-ride'}), before = copy(ride);
  assert.ok(reviewSavedReferences(ride, catalog).requiredEvidence.includes('transit-route')); assert.deepEqual(ride, before);
  assert.equal(reviewSavedReferences(row({}, {place_id: 'ride_orphan'}), catalog).status, 'held');
});

test('legacy defaults remain explicit; incompatible maps, malformed life, stale catalogues and invalid shifts fail closed', () => {
  const implicit = row({}, {place_id: 'mall', life_json: '{}'}), result = reviewSavedReferences(implicit, catalog);
  assert.equal(result.status, 'references-resolved-not-accepted'); assert.equal(result.references[0].implicitLegacyDefault, true); assert.equal(implicit.life_json, '{}');
  for (const saved of [row({mapRelease: {id: 'accra-future', sourceSha256: 'a'.repeat(64)}}), row({}, {life_json: '[]'}),
    row({job: 'coder', shift: {jobId: 'teacher', version: 2, step: 0}}), row({job: 'coder', shift: {jobId: 'coder', version: 2, step: 999}})]) {
    assert.equal(reviewSavedReferences(saved, catalog).status, 'held');
  }
  const stale = copy(catalog); stale.homes[0].position[0] += .001;
  assert.equal(reviewSavedReferences(row(), stale).status, 'held');
});

test('home lineage clearance distinguishes exterior, interior and too-close edges using metre units', () => {
  const code = `import importlib.util,sys
sys.path.insert(0,'scripts/city')
s=importlib.util.spec_from_file_location('audit','scripts/city/audit-save-reference-lineage.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
r=[[-.2,5.5],[-.1999,5.5],[-.1999,5.5001],[-.2,5.5001],[-.2,5.5]]
assert m.footprint_clearance([-.19995,5.50005],r)['insideOwnFootprint']
assert not m.footprint_clearance([-.19995,5.500101],r)['ownFootprintCircleClear']
assert m.footprint_clearance([-.19995,5.50012],r)['ownFootprintCircleClear']
assert m.grid_id({'lng':-.00005,'lat':5.5})=='g_0_55000'
try:m.footprint_clearance([-.2,5.5],r[:-1])
except ValueError:pass
else:raise AssertionError('unclosed source accepted')`;
  const run = spawnSync('python3', ['-c', code], {encoding: 'utf8'});
  assert.equal(run.status, 0, run.stderr);
});


test('outdoor activity identity is a bounded persistent reference with independent acceptance evidence',()=>{
 const activities=[{id:'fixture:finance:photo',kind:'photo',position:[-.1965,5.5492],elevation:.018}];
 const withActivities=buildSavedReferenceCatalog({...inputs,activities});
 const saved=row({precinctActivity:{id:activities[0].id,startedAt:1000}}),before=copy(saved);
 const result=reviewSavedReferences(saved,withActivities);
 assert.equal(result.status,'references-resolved-not-accepted');assert.ok(result.requiredEvidence.includes('active-outdoor-activity'));
 assert.equal(result.references.find(r=>r.role==='active-outdoor-activity').id,activities[0].id);assert.deepEqual(saved,before);
 assert.equal(reviewSavedReferences(row({precinctActivity:{id:'missing',startedAt:1000}}),withActivities).status,'held');
 assert.throws(()=>buildSavedReferenceCatalog({...inputs,activities:[{...activities[0],kind:'enter'}]}));
});
