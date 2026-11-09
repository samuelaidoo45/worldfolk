// Reviewed public snapshot. Updating this pin requires checking the provider page.
import fs from 'node:fs/promises';
import {createReadStream, createWriteStream} from 'node:fs';
import {Readable, Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createHash} from 'node:crypto';
const root = new URL('../../', import.meta.url);
const pin = {url: 'https://download.geofabrik.de/africa/ghana-261022.osm.pbf', checksumUrl: 'https://download.geofabrik.de/africa/ghana-261022.osm.pbf.md5', providerPage: 'https://download.geofabrik.de/africa/ghana.html', providerDataThrough: '2026-10-22T20:21:33Z', expectedBytes: 116552765, reviewed: '2026-10-23'};
const directory = new URL('.cache/city-production/sources/', root); await fs.mkdir(directory, {recursive: true});
const file = new URL('ghana-261022.osm.pbf', directory), temporary = new URL('ghana-261022.osm.pbf.part-' + process.pid, directory);
const checksumResponse = await fetch(pin.checksumUrl, {signal: AbortSignal.timeout(30000)});
if (!checksumResponse.ok) throw Error('Provider checksum unavailable: ' + checksumResponse.status);
const expected = (await checksumResponse.text()).match(/^[a-f0-9]{32}/i)?.[0].toLowerCase();
if (!expected) throw Error('Invalid provider checksum');
let exists = true; try {await fs.access(file);} catch {exists = false;}
let lastModified = null;
if (!exists) {
  const response = await fetch(pin.url, {signal: AbortSignal.timeout(300000)});
  if (!response.ok) throw Error('Map source unavailable: ' + response.status);
  lastModified = response.headers.get('last-modified');
  let length = 0;
  try {
    await pipeline(Readable.fromWeb(response.body), new Transform({transform(chunk, encoding, done) {length += chunk.length; done(length > 160000000 ? Error('Map source exceeds download budget') : null, chunk);}}), createWriteStream(temporary, {flags: 'wx'}));
    if (length !== pin.expectedBytes) throw Error('Provider snapshot length changed; review pin before accepting');
    await fs.rename(temporary, file);
  } catch (error) {await fs.unlink(temporary).catch(() => {}); throw error;}
}
const md5 = createHash('md5'), sha256 = createHash('sha256');
for await (const bytes of createReadStream(file)) {md5.update(bytes); sha256.update(bytes);}
const checksum = md5.digest('hex');
if (checksum !== expected) throw Error('Provider MD5 mismatch; reject this source');
const record = {...pin, file: '.cache/city-production/sources/ghana-261022.osm.pbf', bytes: (await fs.stat(file)).size, md5: checksum, sha256: sha256.digest('hex'), providerLastModified: lastModified, checksumVerified: true, preparedOnly: true, note: 'Fresh source downloaded and pinned. Existing published map URLs, route graph, saved players and geometry have not been replaced.'};
await fs.writeFile(new URL('docs/realism/map-source-candidate.json', root), JSON.stringify(record, null, 2) + '\n');
console.log(JSON.stringify(record));
