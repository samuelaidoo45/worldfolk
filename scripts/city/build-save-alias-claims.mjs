// Emits public declared IDs only, never accounts or saved lives.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CITY_PLACES} from '../../public/game/city-places.js';
import {CITY_LANDMARKS} from '../../public/game/city-landmarks.js';
import {POLO_GROUNDS} from '../../public/game/polo-senchi-map.js';
import {runtimeReferenceCatalog} from './build-save-reference-catalog.mjs';
import {buildExplicitAliasClaims} from './save-reference-aliases.mjs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) throw Error('Claims are emitted to stdout; no file/asset mutation');
  if (!POLO_GROUNDS[890787154]) throw Error('Polo field source changed; review its binding');
  const catalog = await runtimeReferenceCatalog(), claims = buildExplicitAliasClaims(CITY_PLACES, CITY_LANDMARKS);
  const sourceSha256 = {...catalog.sourceSha256};
  for (const name of ['scripts/city/save-reference-aliases.mjs', 'scripts/city/build-save-alias-claims.mjs']) sourceSha256[name] = createHash('sha256').update(await fs.readFile(name)).digest('hex');
  process.stdout.write(JSON.stringify({schemaVersion: 1, status: 'declared-public-alias-claims-not-accepted', playerDataRead: false,
    mapRelease: catalog.catalog.mapRelease, catalogSha256: catalog.catalog.catalogSha256, sourceSha256, claims}) + '\n');
}
