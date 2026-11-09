import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {init, parse} from 'es-module-lexer';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function projectPath(root, relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative)) {
    throw Error('Expected a project-relative file path');
  }
  const result = path.resolve(root, relative);
  if (!result.startsWith(path.resolve(root) + path.sep)) throw Error('File escapes project root: ' + relative);
  return result;
}

export async function hashFiles(root, files) {
  const result = {};
  for (const file of [...new Set(files)].sort()) {
    result[file] = sha256(await fs.readFile(projectPath(root, file)));
  }
  return result;
}

export async function atomicJson(root, file, value) {
  const target = projectPath(root, file), temporary = target + '.tmp-' + process.pid;
  await fs.mkdir(path.dirname(target), {recursive: true});
  try {
    await fs.writeFile(temporary, JSON.stringify(value, null, 2) + '\n');
    await fs.rename(temporary, target);
  } finally {
    await fs.rm(temporary, {force: true});
  }
}

// Build inputs include local static and literal dynamic imports, package pins,
// and recipe-declared non-module files. No module code runs during discovery.
export async function moduleInputs(root, entries) {
  await init;
  const files = new Set(), pending = [...entries];
  while (pending.length) {
    const file = pending.pop();
    if (files.has(file)) continue;
    files.add(file);
    const source = await fs.readFile(projectPath(root, file), 'utf8');
    if (!/\.[cm]?js$/.test(file)) continue;
    const [imports] = parse(source, file);
    for (const entry of imports) {
      if (!entry.n?.startsWith('.')) continue;
      const dependency = path.posix.normalize(path.posix.join(path.posix.dirname(file), entry.n));
      projectPath(root, dependency);
      pending.push(dependency);
    }
  }
  return [...files].sort();
}

function equalHashes(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function receiptMatches(root, receipt, stage, inputs) {
  if (receipt?.status !== 'passed' || !equalHashes(receipt.inputs, inputs)) return false;
  try {
    const outputs = await hashFiles(root, await stage.outputs());
    return Object.keys(outputs).length > 0 && equalHashes(receipt.outputs, outputs);
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

// A completed stage is reusable only when its real inputs AND outputs match.
// Failure/interruption leaves an atomic checkpoint; it never accepts a location.
async function runBlockPass({root, blockId, checkpointFile, stages, execute, now = () => new Date().toISOString(), observe = () => {}}) {
  let checkpoint;
  try { checkpoint = JSON.parse(await fs.readFile(projectPath(root, checkpointFile), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (checkpoint && (checkpoint.schemaVersion !== 1 || checkpoint.blockId !== blockId)) {
    throw Error('Checkpoint belongs to another block or schema');
  }
  checkpoint ||= {schemaVersion: 1, blockId, status: 'in-progress', receipts: {}};
  const visited = new Set(), outcomes = [];
  for (const stage of stages) {
    if (!stage.id || visited.has(stage.id)) throw Error('Duplicate/empty construction stage');
    visited.add(stage.id);
    const inputs = await hashFiles(root, await stage.inputs());
    if (await receiptMatches(root, checkpoint.receipts[stage.id], stage, inputs)) {
      outcomes.push({id: stage.id, reused: true});
      observe(stage.id, 'reused');
      continue;
    }
    checkpoint.status = 'in-progress';
    checkpoint.receipts[stage.id] = {status: 'running', started: now(), inputs};
    await atomicJson(root, checkpointFile, checkpoint);
    observe(stage.id, 'running');
    try {
      await execute(stage);
      const after = await hashFiles(root, await stage.inputs());
      if (!equalHashes(inputs, after)) throw Error('Construction inputs changed during stage: ' + stage.id);
      const outputs = await hashFiles(root, await stage.outputs());
      if (!Object.keys(outputs).length) throw Error('Stage produced no auditable outputs: ' + stage.id);
      checkpoint.receipts[stage.id] = {status: 'passed', started: checkpoint.receipts[stage.id].started, finished: now(), inputs, outputs};
      outcomes.push({id: stage.id, reused: false});
      await atomicJson(root, checkpointFile, checkpoint);
      observe(stage.id, 'passed');
    } catch (error) {
      checkpoint.status = 'failed';
      checkpoint.receipts[stage.id] = {...checkpoint.receipts[stage.id], status: 'failed', finished: now(), error: String(error.message).slice(0, 1000)};
      await atomicJson(root, checkpointFile, checkpoint);
      throw error;
    }
  }
  checkpoint.status = 'awaiting-final-input-check';
  checkpoint.acceptedBuildings = 0;
  checkpoint.wholeAreaAccepted = false;
  checkpoint.finished = now();
  await atomicJson(root, checkpointFile, checkpoint);
  return {checkpoint, outcomes};
}

export async function runBlockStages(options) {
  // Legacy runtime modules can expose later generated files transitively. A
  // later stage may invalidate an earlier receipt even without another writer.
  // Reconcile a bounded number of passes; never bless a stale or cycling graph.
  for (let pass = 1; pass <= 3; pass++) {
    const result = await runBlockPass(options), {root, stages, checkpointFile} = options;
    const stale = [];
    for (const stage of stages) {
      if (!await receiptMatches(root, result.checkpoint.receipts[stage.id], stage, await hashFiles(root, await stage.inputs()))) stale.push(stage.id);
    }
    result.checkpoint.preparationPasses = pass;
    result.checkpoint.staleStages = stale;
    if (!stale.length) {
      result.checkpoint.status = 'prepared-and-checked-not-construction-accepted';
      await atomicJson(root, checkpointFile, result.checkpoint);
      return {...result, passes: pass};
    }
    result.checkpoint.status = 'dependency-reconciliation-needed';
    await atomicJson(root, checkpointFile, result.checkpoint);
    options.observe?.(stale.join(','), 'invalidated-by-later-stage');
  }
  throw Error('Construction dependency graph did not settle in three passes; inspect cyclic input/output ownership');
}

export async function verifyBlockStages({root, blockId, checkpointFile, stages}) {
  const checkpoint = JSON.parse(await fs.readFile(projectPath(root, checkpointFile), 'utf8'));
  if (checkpoint.blockId !== blockId || checkpoint.schemaVersion !== 1 || checkpoint.status !== 'prepared-and-checked-not-construction-accepted') {
    throw Error('Block has no completed preparation checkpoint');
  }
  for (const stage of stages) {
    if (!await receiptMatches(root, checkpoint.receipts[stage.id], stage, await hashFiles(root, await stage.inputs()))) {
      throw Error('Stale or incomplete stage: ' + stage.id + '; run build to resume');
    }
  }
  return checkpoint;
}

export async function withProductionLease(root, command, action) {
  const file = projectPath(root, '.cache/city-production/run.lock');
  await fs.mkdir(path.dirname(file), {recursive: true});
  let handle;
  try { handle = await fs.open(file, 'wx'); }
  catch (error) {
    if (error.code === 'EEXIST') throw Error('City production lease exists; inspect its owner. It is never stolen.');
    throw error;
  }
  const token = {pid: process.pid, command, started: new Date().toISOString()};
  try {
    await handle.writeFile(JSON.stringify(token) + '\n');
    return await action();
  } finally {
    await handle.close();
    // Never remove a lease replaced by another owner.
    try {
      if (JSON.stringify(JSON.parse(await fs.readFile(file, 'utf8'))) === JSON.stringify(token)) await fs.unlink(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}
