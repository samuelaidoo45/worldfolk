import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {compileBlock} from './block-manifest.mjs';
import {PILOT_BLOCK, blockStages} from './block-recipes.mjs';
import {atomicJson, hashFiles, runBlockStages, verifyBlockStages, withProductionLease} from './block-runner.mjs';

const root = new URL('../../', import.meta.url), directory = fileURLToPath(root);
const [command = 'plan', id = PILOT_BLOCK, ...extra] = process.argv.slice(2);
if (!['plan', 'build', 'verify'].includes(command) || extra.length || !/^[a-z][a-z0-9-]{1,79}$/.test(id)) {
  throw Error('Use npm run city:block -- plan|build|verify <block-id>');
}
const manifestPath = 'docs/realism/blocks/' + id + '.json';
const preparedPath = 'docs/realism/blocks/' + id + '.prepared.json';
const checkpointFile = '.cache/city-blocks/' + id + '/checkpoint.json';
const readJson = async file => JSON.parse(await fs.readFile(new URL(file, root), 'utf8'));

async function compile() {
  const manifest = await readJson(manifestPath);
  const sourceFiles = [manifestPath, 'scripts/city/block-manifest.mjs', 'public/game/independence-neighbourhood-map.js', 'docs/realism/osu-civic-component-ledger.json', 'docs/realism/reference-images.json'];
  const sourceHashes = await hashFiles(directory, sourceFiles);
  // Builders can replace generated modules during this process. A source hash
  // gives this import a fresh cache identity; no stale native bindings survive.
  const native = await import(new URL('public/game/independence-neighbourhood-map.js?sha=' + sourceHashes['public/game/independence-neighbourhood-map.js'], root));
  const compiled = compileBlock(manifest, {
    buildings: native.CIVIC_BUILDINGS, roads: native.CIVIC_ROADS,
    ledger: await readJson('docs/realism/osu-civic-component-ledger.json'),
    references: await readJson('docs/realism/reference-images.json'), reviewDate: manifest.reviewed,
  });
  return {...compiled, sourceHashes};
}

async function ensureActiveArea() {
  const state = await readJson('docs/realism/city-production-state.json');
  const manifest = await readJson(manifestPath);
  if (state.constructionWorkflow?.activeArea?.id !== manifest.areaId || state.constructionWorkflow.activeArea.batches.find(b => b.status !== 'construction-verified')?.id !== manifest.parentBatch) {
    throw Error('Block is outside the active sequential construction area/batch');
  }
}

async function execute(stage) {
  if (stage.id === 'block-inventory') {
    await atomicJson(directory, preparedPath, await compile());
    return;
  }
  if (!['node', 'python3'].includes(stage.executable)) throw Error('Unsupported trusted stage executable');
  await new Promise((resolve, reject) => {
    const child = spawn(stage.executable === 'node' ? process.execPath : 'python3', stage.args, {cwd: directory, stdio: 'inherit', shell: false});
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolve() : reject(Error(stage.id + ' failed: ' + (signal || code))));
  });
  if (stage.id === 'connected-checks') {
    const lod = await readJson('public/game/assets/lods/manifest.json');
    let compressedBytes = 0;
    for (const entry of [...Object.values(lod.static), ...Object.values(lod.humans)]) {
      if (!/^[a-z0-9-]+\.bin(?:\.gz)?$/.test(entry.binary) || !/^[a-z0-9-]+\.bin\.gz$/.test(entry.compressed)) throw Error('Invalid LOD asset path');
      const bytes = await fs.readFile(new URL('public/game/assets/lods/' + entry.binary, root));
      if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) throw Error('LOD binary hash mismatch');
      const stat = await fs.stat(new URL('public/game/assets/lods/' + entry.compressed, root));
      if (stat.size !== entry.compressedBytes) throw Error('LOD compressed length mismatch');
      compressedBytes += stat.size;
    }
    if (compressedBytes >= 6500000) throw Error('Existing total compressed asset gate exceeded');
    const actualSourceHashes = await hashFiles(directory, Object.keys(lod.sourceFiles));
    for (const [file, hash] of Object.entries(lod.sourceFiles)) {
      if (actualSourceHashes[file] !== hash) throw Error('LOD source pin mismatch: ' + file);
    }
    await atomicJson(directory, '.cache/city-blocks/' + id + '/verification.json', {
      schemaVersion: 1, blockId: id, checked: new Date().toISOString(),
      offlineConnectedChecks: 'passed', lodSourcePins: Object.keys(actualSourceHashes).length,
      compressedBytes, compressedGate: 6500000,
      currentAppearanceAccepted: false, signedInVisitVerified: false,
      wholeAreaAccepted: false, physicalPhonePerformanceAccepted: false,
    });
  }
}

if (command === 'plan') {
  // A plan is read-only and does not select a different active town.
  const plan = await compile();
  console.log(JSON.stringify(plan, null, 2));
} else {
  await withProductionLease(directory, 'city:block ' + command + ' ' + id, async () => {
    await ensureActiveArea();
    const stages = await blockStages(root, id);
    if (command === 'verify') {
      await verifyBlockStages({root: directory, blockId: id, checkpointFile, stages});
      console.log('Verified every block-stage input/output receipt; construction acceptance remains open.');
    } else {
      // Validate the inventory before running any mutating legacy builder.
      await compile();
      const {outcomes, passes} = await runBlockStages({root: directory, blockId: id, checkpointFile, stages, execute,
        observe: (stage, status) => console.log('[city:block]', stage, status)});
      console.log(JSON.stringify({blockId: id, stages: outcomes, preparationPasses: passes, checkpointFile, preparedPath, wholeAreaAccepted: false}, null, 2));
    }
  });
}
