import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {FrontageSurvey, intersectsFrontage, geometryHash} from '../scripts/city/civic-frontage-survey.mjs';

const bounds = [-.2, 5.55, -.198, 5.552];
const ring = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
const geometry = {type: 'Polygon', coordinates: [ring(-.1999, 5.5501, -.1998, 5.5502)]};
const feature = (id, g = geometry, properties = {name: '', class: 'yes'}) => ({id, type: 'Feature', geometry: g, properties});
const options = extra => ({bounds, ...extra});

test('full-envelope selection includes crossing roads and separated polygon parts while preserving courtyard holes', () => {
  const donut = {type: 'Polygon', coordinates: [ring(-.201, 5.549, -.197, 5.553), ring(-.2001, 5.5499, -.1979, 5.5521)]};
  assert.equal(intersectsFrontage(donut, bounds), false);
  assert.equal(intersectsFrontage({type: 'LineString', coordinates: [[-.201, 5.551], [-.197, 5.551]]}, bounds), true);
  assert.equal(intersectsFrontage({type: 'MultiPolygon', coordinates: [donut.coordinates, geometry.coordinates]}, bounds), true);
  assert.equal(intersectsFrontage({type: 'MultiLineString', coordinates: [[[-.21, 5.54], [-.209, 5.54]], [[-.201, 5.551], [-.197, 5.551]]]}, bounds), true);
});

test('native namespace and all unequal fragments are retained without copying building ownership to a same-number road', () => {
  const survey = new FrontageSurvey(options({owners: {'41': ['existing-office']}}));
  const building = feature(41), before = structuredClone(building);
  survey.add('building', building, 'first'); survey.add('building', building, 'duplicate');
  survey.add('building', feature(41, {type: 'Polygon', coordinates: [ring(-.1997, 5.5501, -.1996, 5.5502)]}), 'fragment');
  survey.add('road', feature(41, {type: 'LineString', coordinates: [[-.201, 5.551], [-.197, 5.551]]}, {surface: '', name: ''}), 'roads');
  const result = survey.finish(), b = result.records.find(r => r.layer === 'building'), r = result.records.find(r => r.layer === 'road');
  assert.equal(b.osmType, 'relation'); assert.equal(b.osmId, 20);
  assert.equal(r.osmType, 'way'); assert.equal(r.osmId, 41); assert.deepEqual(r.ownerIds, []);
  assert.deepEqual(b.ownerIds, ['existing-office']); assert.equal(b.fragments.length, 2); assert.equal(b.sourceRecordCount, 3);
  assert.equal(b.fragments.reduce((n, x) => n + x.records, 0), 3);
  assert.equal(r.fragments[0].sourceProperties.surface, '', 'missing surface is not painted as pavement or soil');
  assert.deepEqual(building, before);
  assert.equal(result.acceptance.ownershipChanged, false);
});

test('existing pilot context/reasons and declared component work survive; new native massing is not marked constructed', () => {
  const prior = {sourceId: 40, disposition: 'context', reason: 'Main parcel has separate unfinished work', work: null};
  const pilot = {inventory: {buildings: [prior], roads: []}}, before = structuredClone(pilot);
  const survey = new FrontageSurvey(options({pilot, civicBuildings: [{id: 40, rings: geometry.coordinates, family: 'existing-estimate'}]}));
  survey.add('building', feature(40), 'source'); survey.add('building', feature(42), 'source');
  const result = survey.finish();
  assert.deepEqual(result.records[0].existingPilot, prior); assert.deepEqual(pilot, before);
  assert.equal(result.records[0].civicContext.sourceGeometryMatches, true);
  assert.equal(result.records[0].components.length, 0, 'existing work is not reset or duplicated');
  assert.equal(result.records[1].components.length, 8);
  assert.ok(result.records[1].components.every(c => c.status === 'planned' && c.referenceIds.length === 0));
  assert.equal(result.records[1].publicAdmissionGranted, false);
  const incomplete = new FrontageSurvey(options({pilot})); assert.throws(() => incomplete.finish(), /omitted pilot/);
});

test('geometry mismatches and unregistered bindings are exposed instead of becoming photographic acceptance', () => {
  const survey = new FrontageSurvey(options({civicBuildings: [{id: 40, rings: [ring(-.1997, 5.5501, -.1996, 5.5502)]}]}));
  survey.add('building', feature(40), 'source');
  assert.deepEqual(survey.finish().counts.civicGeometryMismatches, ['building:40']);
  const refs = new FrontageSurvey(options({civicBuildings: [{id: 40, rings: geometry.coordinates, referenceIds: ['unregistered']}]}));
  assert.throws(() => refs.add('building', feature(40), 'source'), /Unknown bound reference/);
});

test('separate authored construction cannot bypass the typed native/component reference guard', () => {
  const make = binding => new FrontageSurvey(options({
    owners: {'40': ['office']},
    references: [{id: 'source', native_binding: binding}],
    separateAuthored: [{sourceId: 40, ownerId: 'office', geometrySha256: geometryHash(geometry),
      components: [{kind: 'facade', status: 'built-estimate', referenceIds: ['source'], note: 'Historical estimate only.'}]}],
  }));
  const bound = {status: 'bound', records: [{type: 'building', sourceId: 40, components: ['facade']}], note: 'Observed wing only.'};
  const correct = make(bound); correct.add('building', feature(40), 'source');
  assert.equal(correct.finish().records[0].wholePropertyAccepted, false);
  const wrong = make({...bound, records: [{type: 'building', sourceId: 42, components: ['facade']}]});
  assert.throws(() => wrong.add('building', feature(40), 'source'), /native\/component binding mismatch/);
  const unbound = make({status: 'unbound', records: [], note: 'No native photo correspondence.'});
  assert.throws(() => unbound.add('building', feature(40), 'source'), /cannot rely only on unbound\/context-only/);
});

test('actual full native survey retains every pilot record, exact geometry/source pins and explicit construction gaps', () => {
  const report = JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json'));
  const pilot = JSON.parse(fs.readFileSync('docs/realism/blocks/osu-finance-drive-close.prepared.json'));
  for (const [layer, plural] of [['building', 'buildings'], ['road', 'roads']]) {
    for (const prior of pilot.inventory[plural]) assert.deepEqual(report.records.find(r => r.key === layer + ':' + prior.sourceId)?.existingPilot, prior);
  }
  assert.equal(report.counts.existingPilotLinks, 31);
  assert.equal(report.records.length, report.counts.buildings + report.counts.roads);
  assert.deepEqual(report.counts.civicGeometryMismatches, []);
  assert.ok(report.counts.outsideAuthoredCivicContext > 0, 'narrow authored context cannot substitute for the whole source envelope');
  assert.equal(new Set(report.records.map(r => r.key)).size, report.records.length);
  for (const r of report.records) for (const f of r.fragments) {
    assert.equal(geometryHash(f.geometry), f.geometrySha256); assert.equal(geometryHash(f.sourceProperties), f.propertiesSha256);
    assert.equal(intersectsFrontage(f.geometry, report.bounds), true);
  }
  for (const [file, expected] of Object.entries(report.inputSha256)) assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'), expected, file);
  assert.equal(report.nativeGeometryVersion, 'released-v1');
  const separate=report.records.find(row=>row.key==='building:413669876');
  assert.equal(separate.separateAuthoredWork.ownerId,'osu-lands-frontage');
  assert.equal(separate.components.find(c=>c.kind==='facade').status,'built-estimate');
  assert.equal(separate.components.find(c=>c.kind==='roof').status,'review-open');
  assert.equal(separate.currentAppearanceAccepted,false);
  assert.equal(report.counts.plannedNewReviewComponents,report.records.reduce((n,row)=>n+row.components.filter(c=>c.status==='planned').length,0));
  for (const value of Object.values(report.acceptance)) assert.ok(value === false || value === null);
  const svg = fs.readFileSync('docs/realism/areas/osu-civic-frontage-native.svg', 'utf8');
  assert.match(svg, /not a game screenshot/); assert.match(svg, /fill-rule="evenodd"/);
});

async function starletsLedgerFixture(){
 const {bindStarletsEnsemble}=await import('../scripts/city/starlets-ensemble-ledger.mjs');
 const {CIVIC_BUILDINGS}=await import('../public/game/independence-neighbourhood-map.js');
 return{bind:bindStarletsEnsemble,input:{binding:JSON.parse(fs.readFileSync('docs/realism/starlets-ensemble-ledger-binding.json')),buildings:CIVIC_BUILDINGS,references:JSON.parse(fs.readFileSync('docs/realism/reference-images.json')).references,owners:JSON.parse(fs.readFileSync('docs/realism/areas/osu-existing-ownership.json'))}};
}

test('existing Starlets ensemble binds complete native geometry without rewriting source references or ownership',async()=>{
 const {bind,input}=await starletsLedgerFixture(),before=structuredClone(input),result=bind(input);
 assert.deepEqual(input,before);assert.deepEqual(result.records.map(r=>r.sourceId),[23967999,1762890724,1762890726,1762890730]);
 for(const row of result.records){assert.equal(row.geometrySha256,geometryHash({type:'Polygon',coordinates:input.buildings.find(b=>b.id===row.sourceId).rings}));assert.equal(row.wholePropertyAccepted,false);}
 assert.equal(input.buildings.find(b=>b.id===23967999).rings.length,2,'courtyard hole remains native');
 const reference=result.references.find(r=>r.id===input.binding.referenceId);assert.equal(reference.native_binding.status,'bound');
 assert.equal(input.references.find(r=>r.id===input.binding.referenceId).native_binding,undefined,'legacy global record is not mutated');
 assert.equal(result.records.flatMap(r=>r.components).filter(c=>c.status==='built-estimate').length,13);
 assert.equal(result.records.flatMap(r=>r.components).filter(c=>c.status==='review-open').length,19);
});

test('ensemble accounting rejects changed native shapes, owners, families and incomplete property sets',async()=>{
 const {bind,input}=await starletsLedgerFixture();
 for(const change of [x=>x.binding.records.pop(),x=>x.binding.records[0].geometrySha256='wrong',x=>x.owners[23967999]=['other-owner'],x=>x.buildings.find(b=>b.id===23967999).family='unknown']){
  const copy=structuredClone(input);change(copy);assert.throws(()=>bind(copy));
 }
});

test('historical component accounting cannot promote current appearance, private access or saved-life acceptance',async()=>{
 const {bind,input}=await starletsLedgerFixture();
 for(const key of ['currentAppearanceAccepted','wholePropertyAccepted','publicAdmissionGranted']){const copy=structuredClone(input);copy.binding[key]=true;assert.throws(()=>bind(copy));}
 for(const kind of ['access','persistence']){const copy=structuredClone(input);copy.binding.records[0].components.find(c=>c.kind===kind).status='built-estimate';assert.throws(()=>bind(copy));}
 for(const [i,kind]of [[0,'roof'],[2,'roof'],[2,'boundary'],[3,'activity']]){const copy=structuredClone(input);copy.binding.records[i].components.find(c=>c.kind===kind).status='built-estimate';assert.throws(()=>bind(copy));}
 const copy=structuredClone(input);copy.binding.sourceUrl='https://moc.gov.gh/';assert.throws(()=>bind(copy),'institution name/current address is not the bound historical panorama');
});

test('the complete active native survey retains its denominator and records only reviewed ensemble components',()=>{
 const report=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json'));
 assert.equal(report.counts.buildings,133);assert.equal(report.counts.roads,93);assert.equal(report.records.length,226);
 for(const id of [23967999,1762890724,1762890726,1762890730]){const row=report.records.find(r=>r.layer==='building'&&r.sourceId===id);assert.equal(row.constructionStatus,'separate-authored-estimate-partial');assert.equal(row.wholePropertyAccepted,false);assert.equal(row.currentAppearanceAccepted,false);assert.equal(row.publicAdmissionGranted,false);assert.equal(row.components.find(c=>c.kind==='access').status,'review-open');assert.equal(row.components.find(c=>c.kind==='persistence').status,'review-open');}
 const unbound=report.records.find(r=>r.layer==='building'&&r.sourceId===1275502118);assert.ok(unbound);assert.equal(unbound.wholePropertyAccepted,false,'unrelated northern roof hold is retained');
});
