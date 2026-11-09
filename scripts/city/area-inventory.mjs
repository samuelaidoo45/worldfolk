// Build-only inventory, never imported by the game or server.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {withProductionLease} from './block-runner.mjs';
import {CITY_LANDMARKS} from '../../public/game/city-landmarks.js';
import {readAreaInventoryStatus} from './area-inventory-status.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [command, area, ...extra] = process.argv.slice(2);
if (!['build', 'verify', 'status'].includes(command) || area !== 'osu' || extra.length) {
  throw Error('Use npm run city:area -- build|verify|status osu');
}
if (command === 'status') {
  console.log(JSON.stringify(await readAreaInventoryStatus(root), null, 2));
} else {
  await withProductionLease(root, 'area-inventory-' + command, async () => {
    const state = JSON.parse(await fs.readFile(path.join(root, 'docs/realism/city-production-state.json')));
    assert.equal(state.constructionWorkflow.activeArea.id, 'AREA-0fdc669012ca', 'Inventory cannot select or replace the active area');
    const ownership = {};
    for (const site of CITY_LANDMARKS) {
      for (const id of site.sourceIds || (site.sourceId === undefined ? [] : [site.sourceId])) {
        (ownership[id] ||= []).push(site.id);
      }
    }
    for (const list of Object.values(ownership)) list.sort();
    const pinned = JSON.parse(await fs.readFile(path.join(root, 'docs/realism/areas/osu-existing-ownership.json')));
    assert.deepEqual(ownership, pinned, 'Authored ownership changed; review and repin inventory, never silently take ownership');
    const python = process.env.CITY_MAP_PYTHON || path.join(root, '.cache/city-map-tools/bin/python');
    await new Promise((resolve, reject) => {
      const child = spawn(python, ['scripts/city/area_inventory.py', command], {cwd: root, stdio: 'inherit'});
      child.once('error', reject);
      child.once('exit', code => code === 0 ? resolve() : reject(Error('Area inventory exited ' + code)));
    });
  });
}
