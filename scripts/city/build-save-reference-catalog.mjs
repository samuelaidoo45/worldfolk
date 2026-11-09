// Public catalogue only. No accounts or saved lives are read by this producer.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {buildSavedReferenceCatalog} from './saved-reference-catalog.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
async function inputFiles() {
  const game = (await fs.readdir(path.join(root, 'public/game'))).filter(name => /\.(js|json)$/.test(name)).sort().map(name => 'public/game/' + name);
  return [...game, 'scripts/city/saved-reference-catalog.mjs', 'scripts/city/saved-map-transition.mjs', 'scripts/city/build-save-reference-catalog.mjs'];
}
async function hashes(files) {
  const result = {};
  for (const file of files) {
    const bytes = await fs.readFile(path.join(root, file));
    if (bytes.length > 16 * 1024 * 1024) throw Error('Catalogue source exceeds the file budget: ' + file);
    result[file] = digest(bytes);
  }
  return result;
}
export async function runtimeReferenceCatalog() {
  const files = await inputFiles(), before = await hashes(files);
  const [{CITY_PLACES}, {HOMES, JOBS, TERMINALS}, {mapIdentity}, {persistentPrecinctActivities}] = await Promise.all([
    import('../../public/game/city-places.js'), import('../../public/game/life-catalog.js'), import('../../public/game/map-release.js'), import('../../public/game/persistent-precinct-activity.js'),
  ]);
  const catalog = buildSavedReferenceCatalog({places: CITY_PLACES, homes: HOMES, jobs: JOBS, terminals: TERMINALS, activities: persistentPrecinctActivities(), mapRelease: mapIdentity()});
  if (JSON.stringify(await inputFiles()) !== JSON.stringify(files) || JSON.stringify(await hashes(files)) !== JSON.stringify(before)) throw Error('Catalogue source changed during review');
  return {schemaVersion: 1, status: 'public-save-reference-catalogue-not-accepted', mapActivationAccepted: false, playerDataRead: false,
    catalog, counts: {publicPlaces: catalog.places.length, homes: catalog.homes.length, jobs: catalog.jobs.length,
      distinctWorkplaces: new Set(catalog.jobs.flatMap(job => [job.placeId, ...job.steps.map(step => step.placeId)])).size,
      assignmentSteps: catalog.jobs.reduce((n, job) => n + job.steps.length, 0), gameTerminals: catalog.terminals.length, outdoorActivities: catalog.activities.length},
    sourceSha256: before, limitations: ['Virtual game properties, professions and terminals are not real offers, employment or airport services.',
      'Catalogue resolution is not acceptance of native identity, current imagery, public/private access, collision, saved-location migration or terrain.']};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {values} = parseArgs({options: {output: {type: 'string'}}});
  if (!values.output) throw Error('Explicit --output required');
  const report = await runtimeReferenceCatalog(), target = path.resolve(values.output);
  await fs.mkdir(path.dirname(target), {recursive: true});
  const resolved = path.join(await fs.realpath(path.dirname(target)), path.basename(target));
  const blocked = ['public/game', 'public/maps', 'scripts'].map(dir => path.join(root, dir));
  if (blocked.some(dir => resolved === dir || resolved.startsWith(dir + path.sep))) throw Error('Catalogue report cannot overwrite code or assets');
  try { if ((await fs.lstat(target)).isSymbolicLink()) throw Error('Catalogue report cannot be a symlink'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > 2 * 1024 * 1024) throw Error('Catalogue report exceeds the byte budget');
  const temporary = resolved + '.tmp-' + process.pid;
  let created = false;
  try { await fs.writeFile(temporary, bytes, {flag: 'wx'}); created = true; await fs.rename(temporary, resolved); }
  finally { if (created) await fs.rm(temporary, {force: true}); }
  console.log(JSON.stringify({status: report.status, ...report.counts, playerDataRead: false}));
}
