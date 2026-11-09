import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import os from 'node:os';
import {readAreaInventoryStatus} from '../scripts/city/area-inventory-status.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const python = process.env.CITY_MAP_PYTHON || path.join(root, '.cache/city-map-tools/bin/python');
const available = fs.existsSync(python) && spawnSync(python, ['-c', 'import shapely'], {cwd: root}).status === 0;
const fixture = `
import sys
sys.path.insert(0,'scripts/city')
from area_inventory import Inventory, identity
def rectangle(w,s,e,n):return [[w,s],[e,s],[e,n],[w,n],[w,s]]
def polygon(rings):return {'type':'Polygon','coordinates':rings}
def feature(id,geometry,**props):return {'type':'Feature','id':id,'geometry':geometry,'properties':props}
enclosure=polygon([rectangle(-.2,5.54,-.198,5.542)])
inside=polygon([rectangle(-.1999,5.5401,-.1998,5.5402)])
`;
function run(code) {
  const result = spawnSync(python, ['-c', fixture + code], {cwd: root, encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr);
}

test('area ledger retains native namespaces, legacy area encoding and unresolved point identities', {skip: !available}, () => run(`
a=feature(41,inside)
assert identity('building',a,True)[:3]==('building:relation:20','relation',20)
assert identity('road',a,True)[:3]==('road:way:41','way',41)
assert identity('poi',a,True)[1:3]==(None,None)
assert identity('water',feature(0,inside,**{'class':'ocean'}),True)[1:3]==(None,None)
explicit=feature(41,inside,osm_type='relation',osm_id=20)
assert identity('building',explicit)[0]==identity('building',a,True)[0]
for bad in [feature(40,inside,osm_type='relation',osm_id=20),feature(41,inside),feature(True,inside)]:
 try:identity('building',bad)
 except ValueError:pass
 else:raise AssertionError('Ambiguous/conflicting native identity accepted')
`));

test('municipal candidate accounting uses real intersections, holes and crossing roads without changing geometry', {skip: !available}, () => run(`
import copy
i=Inventory(enclosure)
crossing=feature(70,{'type':'LineString','coordinates':[[-.201,5.541],[-.197,5.541]]})
before=copy.deepcopy(crossing)
i.add('released-v1','road',crossing,True,'fixture')
# A building surrounds the enclosure, but its courtyard contains all of it.
donut=feature(100,polygon([rectangle(-.202,5.538,-.196,5.544),rectangle(-.2001,5.5399,-.1979,5.5421)]))
i.add('released-v1','building',donut,True,'fixture')
rows,cells,counts=i.finish()
assert len(rows)==1 and rows[0]['key']=='road:way:70'
assert rows[0]['versions']['released-v1']['crossesEnclosure']
assert crossing==before and counts['released-v1:building']['outsideRecords']==1
assert counts['released-v1:road']['intersectingRecords']==1
`));

test('repeated fragments and staged counterparts count once while preserving names, source versions and existing pilot holds', {skip: !available}, () => run(`
p={'sourceId':40,'disposition':'context','reason':'Main parcel is a separate assignment','wholePropertyAccepted':False}
i=Inventory(enclosure,{'40':['old-owner']},{('building',40):p})
a=feature(40,inside,name='')
i.add('released-v1','building',a,True,'part-1');i.add('released-v1','building',a,True,'part-2')
i.add('prepared-v3','building',feature(40,inside,osm_type='way',osm_id=20,name='New map label'),source='prepared')
rows,cells,counts=i.finish();assert len(rows)==1 and len(cells)==1
r=rows[0];v=r['versions']['released-v1']
assert v['records']==2 and len(v['geometryHashes'])==1 and v['names']==['']
assert v['ownerIds']==['old-owner'] and v['pilotRecords']==[p]
assert r['versions']['prepared-v3']['names']==['New map label']
assert r['status']=='existing-pilot-partial' and not r['constructionAccepted']
assert sum(c['candidateFeatures'] for c in cells)==len(rows)
assert counts['released-v1:building']['intersectingRecords']==2
`));

test('invalid geometry within the candidate municipality is rejected rather than repaired or omitted', {skip: !available}, () => run(`
i=Inventory(enclosure)
bow=polygon([[[-.1999,5.5401],[-.1997,5.5403],[-.1999,5.5403],[-.1997,5.5401],[-.1999,5.5401]]])
try:i.add('released-v1','building',feature(40,bow),True,'fixture')
except ValueError:pass
else:raise AssertionError('Invalid footprint silently repaired or omitted')
`));

test('a failed compressed output write preserves the previous inventory and removes its incomplete stage', {skip: !available}, () => run(`
import pathlib,tempfile,errno
from unittest.mock import patch
from area_inventory import write_outputs
with tempfile.TemporaryDirectory() as temporary:
 directory=pathlib.Path(temporary)
 for name in ['osu-native-candidates.json.gz','osu-block-queue.csv','osu-inventory.json']:(directory/name).write_bytes(b'previous accepted output bytes')
 before={p.name:p.read_bytes() for p in directory.iterdir()}
 with patch('area_inventory.gzip.GzipFile',side_effect=OSError(errno.ENOSPC,'fixture disk full')):
  try:write_outputs(directory,[],[],{})
  except OSError as error:assert error.errno==errno.ENOSPC
  else:raise AssertionError('Write failure hidden')
 assert before=={p.name:p.read_bytes() for p in directory.iterdir()}
`));

test('status rejects output interrupted between publication steps and stale builder/configuration', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'worldfolk-area-status-'));
  try {
    const report = {candidateFeatureCounts: {building: 1}, boundaryAccepted: false, completionPercent: null};
    const files = [
      ['docs/realism/areas/osu-native-candidates.json.gz', 'ledgerSha256'],
      ['docs/realism/areas/osu-block-queue.csv', 'queueSha256'],
      ['docs/realism/areas/osu-civic-candidate-batch.json', 'nextCivicPacketSha256'],
      ['docs/realism/areas/osu.scope.json', 'configSha256'],
      ['scripts/city/area_inventory.py', 'builderSha256'],
    ];
    for (const [name, key] of files) {
      fs.mkdirSync(path.dirname(path.join(directory, name)), {recursive: true});
      fs.writeFileSync(path.join(directory, name), name);
      report[key] = createHash('sha256').update(name).digest('hex');
    }
    fs.writeFileSync(path.join(directory, 'docs/realism/areas/osu-inventory.json'), JSON.stringify(report));
    assert.equal((await readAreaInventoryStatus(directory)).completionPercent, null);
    for (const [name] of files) {
      fs.writeFileSync(path.join(directory, name), 'interrupted/newer bytes');
      await assert.rejects(readAreaInventoryStatus(directory), /incomplete or stale/);
      fs.writeFileSync(path.join(directory, name), name);
    }
  } finally {fs.rmSync(directory, {recursive: true, force: true});}
});

test('next civic packet is the exact configured subset, retaining pilot/context work without authorizing construction', () => {
  const directory = path.join(root, 'docs/realism/areas');
  const report = JSON.parse(fs.readFileSync(path.join(directory, 'osu-inventory.json')));
  const config = JSON.parse(fs.readFileSync(path.join(directory, 'osu.scope.json')));
  const bytes = fs.readFileSync(path.join(directory, 'osu-civic-candidate-batch.json'));
  const packet = JSON.parse(bytes);
  const rows = JSON.parse(gunzipSync(fs.readFileSync(path.join(directory, 'osu-native-candidates.json.gz')))).records;
  const expected = rows.filter(row => config.nextCivicCellIds.includes(row.homeCell) && ['building', 'road'].includes(row.layer));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), report.nextCivicPacketSha256);
  assert.equal(packet.ledgerSha256, report.ledgerSha256);
  assert.deepEqual(packet.cellIds, config.nextCivicCellIds);
  assert.deepEqual(packet.records.map(row => row.key), expected.map(row => row.key));
  assert.equal(packet.counts.buildings, expected.filter(row => row.layer === 'building').length);
  assert.equal(packet.counts.roads, expected.filter(row => row.layer === 'road').length);
  assert.equal(packet.counts.existingPilotLinkedFeatures, expected.filter(row => row.pilotLinked).length);
  for (const flag of ['constructionAuthorizedByThisFile', 'wholeBlockAccepted', 'fullTownAccepted']) assert.equal(packet[flag], false);
});

test('generated inventory and queue cover each candidate once without claiming a denominator, boundary or runtime activation', () => {
  const base = path.join(root, 'docs/realism/areas');
  const report = JSON.parse(fs.readFileSync(path.join(base, 'osu-inventory.json')));
  const bytes = fs.readFileSync(path.join(base, 'osu-native-candidates.json.gz'));
  const records = JSON.parse(gunzipSync(bytes)).records;
  assert.equal(createHash('sha256').update(bytes).digest('hex'), report.ledgerSha256);
  assert.equal(report.completionPercent, null);
  for (const key of ['boundaryAccepted', 'fullTownAccepted', 'currentAppearanceAccepted', 'mapActivated', 'runtimeAssetsChanged']) assert.equal(report[key], false);
  assert.equal(new Set(records.map(r => r.key)).size, records.length);
  assert.equal(records.length, Object.values(report.candidateFeatureCounts).reduce((n, value) => n + value, 0));
  assert.equal(records.length, report.cells.reduce((n, cell) => n + cell.candidateFeatures, 0));
  const byVersion = {};
  for (const row of records) {
    assert.equal(row.constructionAccepted, false);
    assert.ok(report.cells.some(cell => cell.id === row.homeCell));
    for (const [version, entry] of Object.entries(row.versions)) {
      byVersion[version + ':' + row.layer] = (byVersion[version + ':' + row.layer] || 0) + entry.records;
      assert.ok(entry.geometryHashes.length > 0);
    }
  }
  for (const [key, count] of Object.entries(report.sourceRecordPartition)) {
    assert.equal(byVersion[key] || 0, count.intersectingRecords);
    assert.equal(count.intersectingRecords + count.outsideRecords, count.scanned);
  }
  // Public accounting remains inspectable in a clean clone; private preparation
  // sources are checked separately and by the full rebuild, never fabricated.
  for (const [file, expected] of Object.entries(report.inputSha256)) {
    if (!file.startsWith('.cache/')) assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex'), expected, file);
  }
  const csv = fs.readFileSync(path.join(base, 'osu-block-queue.csv'));
  assert.equal(createHash('sha256').update(csv).digest('hex'), report.queueSha256);
  assert.equal(csv.toString().trim().split('\n').length - 1, report.candidateCells);
});

const privateInputs = ['.cache/city-production/regional-boundaries.json', '.cache/city-production/accra-20261022-retained-candidate/layers.json'];
test('available prepared source pins match the generated area report', {skip: privateInputs.some(file => !fs.existsSync(path.join(root, file))) ? 'Build-only prepared map sources absent; full rebuild remains required' : false}, () => {
  const report = JSON.parse(fs.readFileSync(path.join(root, 'docs/realism/areas/osu-inventory.json')));
  for (const [file, expected] of Object.entries(report.inputSha256)) assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex'), expected, file);
});
