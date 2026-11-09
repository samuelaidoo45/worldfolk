import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {compileBlock, buildingIntersectsBlock, roadIntersectsBlock} from '../scripts/city/block-manifest.mjs';

const copy = value => JSON.parse(JSON.stringify(value));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const bounds = [-.2, 5.55, -.1998, 5.5502];
const rectangle = (west, south, east, north) => [[west, south], [east, south], [east, north], [west, north], [west, south]];
function fixture() {
  const building = {id: 100, name: 'Authored observed name', family: 'mapped-context', rings: [rectangle(-.19998, 5.55002, -.1999, 5.5501)], wallHeight: 4.5, roofRise: .1, roof: 'flat'};
  const road = {id: 100, name: '', coordinates: [[-.2001, 5.55015], [-.1997, 5.55015]], class: 'service', surface: ''};
  const ledger = {
    buildings: [{sourceId: 100, sourceName: '', ownerId: 'independence-west-south', sourceHeightMetres: 4.5,
      constructionStatus: 'native-context-only', geometrySha256: hash({type: 'Polygon', coordinates: building.rings})}],
    roads: [{sourceId: 100, geometrySha256: hash(road.coordinates)}],
  };
  const references = [{id: 'dated-view', source_url: 'https://example.org/street-photo', credit: 'Photographer', license: 'Research only',
    captured_on: '2016-01-15', published_on: '2026-10-20', uploaded_on: '2026-10-21', checked_on: '2026-10-27'}];
  const manifest = {schemaVersion: 1, id: 'test-block', areaId: 'AREA-osu', parentBatch: 'OSU-01', bounds,
    inventory: {buildings: [{sourceId: 100, disposition: 'assigned'}], roads: [{sourceId: 100, disposition: 'assigned'}]},
    properties: [{sourceId: 100, referenceIds: ['dated-view'], components: [
      {kind: 'roof', status: 'built-estimate', note: 'Historical pitch estimate; hidden side unknown.'},
    ]}], streets: [{sourceId: 100, referenceIds: [], components: []}],
  };
  return {manifest, options: {buildings: [building], roads: [road], ledger, references, reviewDate: '2026-10-27'}};
}

test('compiled block preserves native identity, empty names and unaltered geometry while keeping estimate acceptance open', () => {
  const {manifest, options} = fixture(), before = copy({manifest, options});
  const result = compileBlock(manifest, options);
  assert.deepEqual({manifest, options}, before, 'compiler cannot mutate manifest, shared map or evidence');
  assert.deepEqual(result.inventory.buildings[0].native.rings, options.buildings[0].rings);
  assert.equal(result.inventory.buildings[0].native.name, '', 'old observed signage does not rename native record');
  assert.equal(result.inventory.buildings[0].native.osmType, 'way');
  assert.equal(result.inventory.buildings[0].native.osmId, 50, 'published area identity is not the raw OSM ID');
  assert.equal(result.inventory.roads[0].native.osmId, 100, 'road ID has a separate native namespace');
  assert.equal(result.inventory.roads[0].native.surface, 'unknown');
  assert.equal(result.inventory.buildings[0].ownerId, 'independence-west-south');
  assert.deepEqual(result.acceptance, {wholeBlockAccepted: false, wholeTownAccepted: false, currentAppearanceAccepted: false, completionPercent: null});
  const roof = result.inventory.buildings[0].work.components.find(c => c.kind === 'roof');
  assert.deepEqual(roof.referenceIds, ['dated-view']);
  assert.equal(roof.status, 'built-estimate');
  assert.ok(result.workQueue.some(row => row.type === 'road' && row.sourceId === 100 && row.component === 'drain'));
  assert.ok(result.workQueue.some(row => row.type === 'building' && row.component === 'persistence'));
});

test('actual intersection accounts crossing roads and native holes rather than feature bounding boxes', () => {
  const courtyard = {id: 102, rings: [rectangle(-.201, 5.549, -.199, 5.551), rectangle(-.2001, 5.5499, -.1997, 5.5503)]};
  assert.equal(buildingIntersectsBlock(courtyard, bounds), false, 'rectangle entirely inside a hole does not assign a building');
  const overlapping = {...courtyard, rings: [courtyard.rings[0], rectangle(-.19999, 5.55001, -.1999, 5.5501)]};
  assert.equal(buildingIntersectsBlock(overlapping, bounds), true);
  const crossing = {id: 2, coordinates: [[-.201, 5.5501], [-.199, 5.5501]]};
  assert.equal(roadIntersectsBlock(crossing, bounds), true, 'neither endpoint needs to be inside');
  assert.equal(roadIntersectsBlock({id: 3, coordinates: [[-.2003, 5.5501], [-.1999, 5.5505]]}, bounds), false,
    'overlapping bounding boxes do not establish segment intersection');
  assert.equal(roadIntersectsBlock({id: 4, coordinates: [[-.2001, 5.55], [-.1997, 5.55]]}, bounds), true, 'boundary segments stay accounted');
});

test('omitted, duplicated and unknown native IDs fail before producing a misleading denominator', () => {
  for (const type of ['buildings', 'roads']) {
    const {manifest, options} = fixture(); manifest.inventory[type] = [];
    assert.throws(() => compileBlock(manifest, options), /omits intersecting native ID/);
  }
  {
    const {manifest, options} = fixture(); manifest.inventory.buildings.push(copy(manifest.inventory.buildings[0]));
    assert.throws(() => compileBlock(manifest, options), /duplicates ID/);
  }
  {
    const {manifest, options} = fixture(); manifest.inventory.buildings.push({sourceId: 999, disposition: 'assigned'});
    assert.throws(() => compileBlock(manifest, options), /unknown native ID/);
  }
  {
    const {manifest, options} = fixture(); manifest.properties = [];
    assert.throws(() => compileBlock(manifest, options), /lacks a work record/);
  }
});

test('context and exclusions need reasons, cannot receive work, and never silently assign an outside property', () => {
  const {manifest, options} = fixture();
  const outside = {...copy(options.buildings[0]), id: 102, rings: [rectangle(-.2005, 5.55, -.2003, 5.5502)]};
  options.buildings.push(outside);
  options.ledger.buildings.push({...copy(options.ledger.buildings[0]), sourceId: 102, geometrySha256: hash({type: 'Polygon', coordinates: outside.rings})});
  manifest.inventory.buildings.push({sourceId: 102, disposition: 'assigned'});
  assert.throws(() => compileBlock(manifest, options), /outside geometry/);
  manifest.inventory.buildings[1].disposition = 'context';
  assert.throws(() => compileBlock(manifest, options), /reason/);
  manifest.inventory.buildings[1].reason = 'Adjacent north-side context belongs to the earlier construction package.';
  const result = compileBlock(manifest, options);
  assert.equal(result.counts.buildings.context, 1);
  assert.equal(result.inventory.buildings[1].work, null);
  manifest.properties.push({sourceId: 102, referenceIds: [], components: []});
  assert.throws(() => compileBlock(manifest, options), /work must belong to an assigned ID/);
});

test('native contour or ownership drift rejects stale builder/ledger combinations', () => {
  {
    const {manifest, options} = fixture(); options.buildings[0].rings.push(rectangle(-.19997, 5.55003, -.19995, 5.55005));
    assert.throws(() => compileBlock(manifest, options), /geometry differs from ledger witness/);
  }
  {
    const {manifest, options} = fixture(); options.roads[0].coordinates[0][0] += .00001;
    assert.throws(() => compileBlock(manifest, options), /geometry differs from ledger witness/);
  }
  {
    const {manifest, options} = fixture(); delete options.ledger.buildings[0].ownerId;
    assert.throws(() => compileBlock(manifest, options), /building owner/);
  }
});

test('publication/upload/review dates cannot refresh old or unknown capture evidence', () => {
  const {manifest, options} = fixture();
  let result = compileBlock(manifest, options), ref = result.references[0];
  assert.equal(ref.captureCurrency, 'historical-context');
  assert.equal(ref.publishedOn, '2026-10-20');
  assert.equal(ref.uploadedOn, '2026-10-21');
  assert.equal(ref.reviewedOn, '2026-10-27');
  assert.ok(result.workQueue.some(r => r.component === 'roof' && r.reason === 'current-capture-needed'));
  options.references[0].captured_on = null;
  result = compileBlock(manifest, options);
  assert.equal(result.references[0].captureCurrency, 'capture-date-unknown');
  options.references[0].captured_month = '2026-09';
  result = compileBlock(manifest, options);
  assert.equal(result.references[0].captureCurrency, 'recent-capture-context');
  assert.equal(result.acceptance.currentAppearanceAccepted, false);
  assert.ok(result.workQueue.some(r => r.component === 'roof' && r.reason === 'component-review-open'));
});

test('structured binding rejects the wrong wing, raw instead of published ID, entity namespace and component transfer', () => {
  for (const record of [
    {type:'building',sourceId:102,components:['roof']},
    {type:'building',sourceId:50,components:['roof']},
    {type:'road',sourceId:100,components:['road']},
    {type:'building',sourceId:100,components:['facade']},
  ]) {
    const {manifest,options}=fixture();
    options.references[0].native_binding={status:'bound',records:[record],note:'Only the observed source/component, not its neighbour.'};
    assert.throws(()=>compileBlock(manifest,options),/native\/component binding mismatch/);
  }
  const {manifest,options}=fixture();
  options.references[0].native_binding={status:'bound',records:[{type:'building',sourceId:100,components:['roof']}],note:'Historical roof plate correspondence only.'};
  const before=copy(options.references),result=compileBlock(manifest,options);
  assert.deepEqual(options.references,before);assert.equal(result.references[0].nativeBinding.status,'bound');
  assert.equal(result.acceptance.currentAppearanceAccepted,false);
});

test('unbound and context-only imagery cannot justify constructed estimates but remain valid research plans', () => {
  for(const status of ['unbound','context-only']){
    const {manifest,options}=fixture();options.references[0].native_binding={status,records:[],note:'Photograph inspected but exact native building is unresolved.'};
    assert.throws(()=>compileBlock(manifest,options),/cannot rely only on unbound\/context-only/);
    manifest.properties[0].components[0].status='planned';
    const result=compileBlock(manifest,options);assert.equal(result.references[0].nativeBinding.status,status);
    assert.equal(result.inventory.buildings[0].work.wholeFeatureAccepted,false);
  }
  const {manifest,options}=fixture(),result=compileBlock(manifest,options);
  assert.equal(result.references[0].nativeBinding.status,'legacy-unreviewed','missing legacy metadata is explicit, not silently promoted to bound');
});

test('structured bindings reject malformed, duplicate or contradictory scopes', () => {
  const record={type:'building',sourceId:100,components:['roof']};
  for(const binding of [
    {status:'bound',records:[],note:'Missing records'},
    {status:'unbound',records:[record],note:'Cannot assign'},
    {status:'bound',records:[record,record],note:'Duplicate'},
    {status:'bound',records:[{...record,components:['road']}],note:'Wrong component type'},
    {status:'bound',records:[{...record,components:['roof','roof']}],note:'Duplicate component'},
  ]){
    const{manifest,options}=fixture();options.references[0].native_binding=binding;
    assert.throws(()=>compileBlock(manifest,options),/native.*binding|binding.*native/);
  }
});

test('invalid/future capture data, missing rights or unsupported source protocols are rejected', () => {
  for (const patch of [
    {captured_on: '2026-02-30'}, {captured_on: '2026-11-01'}, {captured_month: '2017-01'},
    {uploaded_on: '2026-12-01'}, {checked_on: null}, {license: ''}, {credit: ''}, {source_url: 'javascript:alert(1)'},
  ]) {
    const {manifest, options} = fixture(); Object.assign(options.references[0], patch);
    assert.throws(() => compileBlock(manifest, options), /Block manifest/);
  }
});

test('components cannot turn construction estimates into verified access or current replicas', () => {
  for (const mutate of [
    m => {m.properties[0].components[0].status = 'verified';},
    m => {m.properties[0].currentAppearanceAccepted = true;},
    m => {m.properties[0].privateAdmissionVerified = true;},
    m => {m.properties[0].components[0].referenceIds = [];},
    m => {m.properties[0].components[0].referenceIds = ['missing'];},
    m => {m.properties[0].components.push(copy(m.properties[0].components[0]));},
  ]) {
    const {manifest, options} = fixture(); mutate(manifest);
    assert.throws(() => compileBlock(manifest, options), /Block manifest/);
  }
});

test('compiler output is deterministic across source and manifest record ordering', () => {
  const {manifest, options} = fixture();
  const second = {...copy(options.buildings[0]), id: 103, rings: [rectangle(-.19989, 5.55003, -.19982, 5.55008)]};
  options.buildings.push(second);
  options.ledger.buildings.push({...copy(options.ledger.buildings[0]), sourceId: 103, geometrySha256: hash({type: 'Polygon', coordinates: second.rings})});
  manifest.inventory.buildings.push({sourceId: 103, disposition: 'assigned'});
  manifest.properties.push({sourceId: 103, referenceIds: [], components: []});
  const expected = compileBlock(manifest, options);
  options.buildings.reverse(); options.ledger.buildings.reverse(); manifest.properties.reverse(); manifest.inventory.buildings.reverse();
  assert.deepEqual(compileBlock(manifest, options), expected);
  assert.equal(expected.inventory.buildings[1].native.osmType, 'relation');
  assert.equal(expected.inventory.buildings[1].native.osmId, 51);
});

test('Finance Drive pilot compiles all assigned native records and retains unresolved current/private work', async () => {
  const {CIVIC_BUILDINGS, CIVIC_ROADS} = await import('../public/game/independence-neighbourhood-map.js');
  const read = name => JSON.parse(readFileSync(new URL('../' + name, import.meta.url)));
  const manifest = read('docs/realism/blocks/osu-finance-drive-close.json');
  const result = compileBlock(manifest, {buildings: CIVIC_BUILDINGS, roads: CIVIC_ROADS,
    ledger: read('docs/realism/osu-civic-component-ledger.json'), references: read('docs/realism/reference-images.json'), reviewDate: manifest.reviewed});
  assert.equal(result.counts.buildings.assigned, 18);
  assert.equal(result.counts.buildings.context, 2);
  assert.equal(result.counts.roads.assigned, 7);
  assert.equal(result.counts.roads.context, 4);
  assert.equal(result.inventory.buildings.length, 20);
  assert.equal(result.inventory.roads.length, 11);
  assert.equal(result.inventory.roads.find(r=>r.sourceId===514454856).disposition,'context','Liberia Avenue remains adjoining context, not another assigned street');
  assert.ok(result.workQueue.some(r => r.reason === 'current-capture-needed'));
  assert.equal(result.acceptance.completionPercent, null);
  assert.equal(result.acceptance.wholeBlockAccepted, false);
  for (const b of result.inventory.buildings) assert.deepEqual(b.native.rings, CIVIC_BUILDINGS.find(v => v.id === b.sourceId).rings);
});
