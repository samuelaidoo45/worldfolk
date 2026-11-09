import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {nextProductionWork} from './production-focus.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
const stateFile = 'docs/realism/city-production-state.json', lockFile = '.cache/city-production/run.lock';
const command = process.argv[2] || 'status';
async function load() { return JSON.parse(await fs.readFile(stateFile, 'utf8')); }
async function save(state) {
  const temporary = stateFile + '.tmp-' + process.pid;
  await fs.writeFile(temporary, JSON.stringify(state, null, 2) + '\n');
  await fs.rename(temporary, stateFile);
}
async function run(script, args = []) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {cwd: root, stdio: 'inherit'});
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(Error(script + ' exited ' + code)));
  });
}
if (['status', 'next'].includes(command)) {
  const state = await load();
  console.log(JSON.stringify(command === 'next' ? nextProductionWork(state) : state, null, 2));
} else if (['refresh', 'verify'].includes(command)) {
  await fs.mkdir(path.dirname(lockFile), {recursive: true});
  let lock;
  try {lock = await fs.open(lockFile, 'wx');}
  catch (error) {if (error.code === 'EEXIST') throw Error('A city production run has a lease. Inspect ' + lockFile + ' and the owning process before retrying; it is never silently stolen.'); throw error;}
  try {
    await lock.writeFile(JSON.stringify({pid: process.pid, started: new Date().toISOString(), task: 'Worldfolk city production', command}) + '\n');
    const state = await load();
    if (command === 'refresh') {
      await run('scripts/city/build-production-index.mjs');
      state.checkpoint = 'native-index-refreshed'; await save(state);
      await run('scripts/city/build-environment.mjs');
      state.checkpoint = 'inferred-environment-generated'; await save(state);
    }
    await run('--test', ['tests/city-production.test.mjs', 'tests/city-map-compatibility.test.mjs', 'tests/city-evidence.test.mjs', 'tests/city-terrain.test.mjs', 'tests/environment-stream.test.mjs']);
    const index = JSON.parse(await fs.readFile('docs/realism/city-production-index.json'));
    const environment = JSON.parse(await fs.readFile('docs/realism/environment-generation-summary.json'));
    const terrain = JSON.parse(await fs.readFile('docs/realism/terrain-generation-summary.json'));
    state.lastRun = {completed: new Date().toISOString(), command, sourceFeatures: index.counts, indexedCells: index.cells.length, sourceOwnedBuildings: index.authoredBuildings, environmentVersion: environment.version, environmentPoints: environment.counts, environmentCompressedBytes: environment.compressedBytes, terrainVersion: terrain.version, terrainChunks: terrain.chunkCount, terrainCompressedBytes: terrain.compressedBytes, focusedTestsPassed: true};
    // Verification records evidence; it must not erase a later implementation
    // checkpoint (for example a pending driving or native-map review).
    if (command === 'refresh') state.checkpoint = 'generation-and-model-tests-passed';
    await save(state);
  } finally {await lock.close(); await fs.unlink(lockFile);}
} else throw Error('Use status, next, refresh or verify');
