import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {atomicJson, hashFiles, moduleInputs, projectPath, runBlockStages, verifyBlockStages, withProductionLease} from '../scripts/city/block-runner.mjs';
import {blockStages} from '../scripts/city/block-recipes.mjs';

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'worldfolk-block-'));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  await fs.writeFile(path.join(root, 'survey.json'), 'dated source');
  const stages = [
    {id: 'geometry', inputs: async () => ['survey.json'], outputs: async () => ['geometry.json']},
    {id: 'collision', inputs: async () => ['geometry.json'], outputs: async () => ['collision.json']},
  ];
  const options = {root, blockId: 'test-block', checkpointFile: '.cache/checkpoint.json', stages};
  return {root, stages, options};
}

test('interrupted construction resumes from real matching outputs, without calling preparation accepted', async t => {
  const {root, options} = await fixture(t), visits = [];
  let fail = true;
  const execute = async stage => {
    visits.push(stage.id);
    if (stage.id === 'geometry') await fs.writeFile(path.join(root, 'geometry.json'), 'native contour with hole');
    else {
      await fs.writeFile(path.join(root, 'collision.json'), 'partial output');
      if (fail) throw Error('interrupted collision preparation');
      await fs.writeFile(path.join(root, 'collision.json'), 'matching physical contour');
    }
  };
  await assert.rejects(runBlockStages({...options, execute}), /interrupted/);
  let saved = JSON.parse(await fs.readFile(path.join(root, '.cache/checkpoint.json')));
  assert.equal(saved.status, 'failed');
  assert.equal(saved.receipts.geometry.status, 'passed');
  assert.equal(saved.receipts.collision.status, 'failed');
  fail = false;
  const result = await runBlockStages({...options, execute});
  assert.deepEqual(visits, ['geometry', 'collision', 'collision']);
  assert.deepEqual(result.outcomes, [{id: 'geometry', reused: true}, {id: 'collision', reused: false}]);
  assert.equal(result.checkpoint.acceptedBuildings, 0);
  assert.equal(result.checkpoint.wholeAreaAccepted, false);
  await verifyBlockStages(options);
});

test('changed survey invalidates dependent geometry and collision; damaged output cannot be reused', async t => {
  const {root, options} = await fixture(t);
  const execute = async stage => {
    const source = await fs.readFile(path.join(root, stage.id === 'geometry' ? 'survey.json' : 'geometry.json'), 'utf8');
    await fs.writeFile(path.join(root, stage.id + '.json'), source + ':' + stage.id);
  };
  await runBlockStages({...options, execute});
  await fs.writeFile(path.join(root, 'survey.json'), 'new independently reviewed reference');
  await assert.rejects(verifyBlockStages(options), /geometry/);
  let result = await runBlockStages({...options, execute});
  assert.ok(result.outcomes.every(stage => !stage.reused));
  await fs.writeFile(path.join(root, 'collision.json'), 'corrupted output');
  await assert.rejects(verifyBlockStages(options), /collision/);
  result = await runBlockStages({...options, execute});
  assert.deepEqual(result.outcomes, [{id: 'geometry', reused: true}, {id: 'collision', reused: false}]);
  result = await runBlockStages({...options, execute});
  assert.ok(result.outcomes.every(stage => stage.reused));
});

test('inputs changed during construction fail instead of signing a mixed-source receipt', async t => {
  const {root, options} = await fixture(t);
  await assert.rejects(runBlockStages({...options, execute: async () => {
    await fs.writeFile(path.join(root, 'survey.json'), 'concurrent writer changed source');
    await fs.writeFile(path.join(root, 'geometry.json'), 'mixed generation');
  }}), /inputs changed/);
  const saved = JSON.parse(await fs.readFile(path.join(root, '.cache/checkpoint.json')));
  assert.equal(saved.receipts.geometry.status, 'failed');
  await assert.rejects(verifyBlockStages(options), /no completed/);
});

test('missing outputs, wrong block checkpoint and duplicate stages do not silently pass', async t => {
  const {root, options} = await fixture(t);
  await assert.rejects(runBlockStages({...options, execute: async () => {}}), /ENOENT/);
  await assert.rejects(runBlockStages({...options, blockId: 'different-block', execute: async () => {}}), /another block/);
  await fs.rm(path.join(root, '.cache/checkpoint.json'));
  const stage = {id: 'same', inputs: async () => ['survey.json'], outputs: async () => ['survey.json']};
  await assert.rejects(runBlockStages({...options, stages: [stage, stage], execute: async () => {}}), /Duplicate/);
});

test('shared production lease rejects another writer and is released after failure', async t => {
  const {root} = await fixture(t);
  await assert.rejects(withProductionLease(root, 'outer', async () => {
    await assert.rejects(withProductionLease(root, 'other-block', async () => assert.fail('overlapping writer ran')), /lease exists/);
    throw Error('builder failed');
  }), /builder failed/);
  await assert.rejects(fs.stat(path.join(root, '.cache/city-production/run.lock')), {code: 'ENOENT'});
  assert.equal(await withProductionLease(root, 'retry', async () => 'resumed'), 'resumed');
});

test('build input discovery follows local imports and preserves package pins without executing modules', async t => {
  const {root} = await fixture(t);
  await fs.mkdir(path.join(root, 'scripts'));
  await fs.writeFile(path.join(root, 'scripts/main.mjs'), "import {value} from './geometry.mjs';\nawait import('../materials.mjs');\nimport fs from 'node:fs';\nconst fixture = \"import '../../not-a-real-module.mjs';\";\n// import '../also-not-a-module.mjs';\nthrow Error('must not execute');");
  await fs.writeFile(path.join(root, 'scripts/geometry.mjs'), 'export const value = 1;');
  await fs.writeFile(path.join(root, 'materials.mjs'), 'export default {};');
  assert.deepEqual(await moduleInputs(root, ['scripts/main.mjs']), ['materials.mjs', 'scripts/geometry.mjs', 'scripts/main.mjs']);
  assert.equal(Object.keys(await hashFiles(root, ['scripts/main.mjs', 'scripts/main.mjs'])).length, 1);
  assert.throws(() => projectPath(root, '../outside'), /escapes/);
  assert.throws(() => projectPath(root, '/absolute'), /relative/);
  await fs.writeFile(path.join(root, 'scripts/escape.mjs'), "import '../../outside.mjs';");
  await assert.rejects(moduleInputs(root, ['scripts/escape.mjs']), /escapes/);
});

test('atomic checkpoints leave no temporary files and do not overwrite the previous JSON before success', async t => {
  const {root} = await fixture(t);
  await atomicJson(root, '.cache/generation.json', {checkpoint: 'native-source-checked'});
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(root, '.cache/generation.json'))), {checkpoint: 'native-source-checked'});
  assert.deepEqual(await fs.readdir(path.join(root, '.cache')), ['generation.json']);
});

test('later generated input changes reconcile earlier receipts before preparation can pass', async t => {
  const {root, options} = await fixture(t), visits=[];
  await fs.writeFile(path.join(root,'layout.json'),'previous layout');
  const stages=[
    {id:'native-review',inputs:async()=>['survey.json','layout.json'],outputs:async()=>['review.json']},
    {id:'layout',inputs:async()=>['survey.json'],outputs:async()=>['layout.json']},
  ];
  const execute=async stage=>{
    visits.push(stage.id);
    if(stage.id==='layout')await fs.writeFile(path.join(root,'layout.json'),'new native-bound layout');
    else await fs.writeFile(path.join(root,'review.json'),await fs.readFile(path.join(root,'layout.json')));
  };
  const result=await runBlockStages({...options,stages,execute});
  assert.equal(result.passes,2);
  assert.deepEqual(visits,['native-review','layout','native-review']);
  assert.equal(await fs.readFile(path.join(root,'review.json'),'utf8'),'new native-bound layout');
  await verifyBlockStages({...options,stages});
});

test('cyclic generation stops at the bounded reconciliation limit without a passed checkpoint', async t => {
  const {root, options}=await fixture(t);
  await fs.writeFile(path.join(root,'layout.json'),'start');
  const stages=[
    {id:'review',inputs:async()=>['layout.json'],outputs:async()=>['review.json']},
    {id:'layout',inputs:async()=>['review.json'],outputs:async()=>['layout.json']},
  ];
  const execute=async stage=>{
    const source=stage.id==='review'?'layout.json':'review.json';
    await fs.writeFile(path.join(root,stage.id+'.json'),await fs.readFile(path.join(root,source),'utf8')+':changed');
  };
  await assert.rejects(runBlockStages({...options,stages,execute}),/did not settle/);
  const saved=JSON.parse(await fs.readFile(path.join(root,options.checkpointFile)));
  assert.equal(saved.status,'dependency-reconciliation-needed');assert.equal(saved.preparationPasses,3);
  await assert.rejects(verifyBlockStages({...options,stages}),/no completed/);
});

test('trusted construction recipes keep their own generated files out of immutable inputs', async()=>{
  for(const stage of await blockStages(new URL('../',import.meta.url),'osu-finance-drive-close')){
    const inputs=new Set(await stage.inputs());
    for(const output of await stage.outputs())assert.ok(!inputs.has(output),stage.id+' self output '+output);
    assert.ok(inputs.has('package-lock.json'));
  }
});
