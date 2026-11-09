import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {CITY_LANDMARKS} from '../../public/game/city-landmarks.js';
const root = fileURLToPath(new URL('../../', import.meta.url));
const owners = CITY_LANDMARKS.map(site => ({id: site.id, sourceIds: site.sourceIds || (site.sourceId === undefined ? [] : [site.sourceId])}));
const child = spawn('python3', ['scripts/city/audit-map-candidate.py', ...process.argv.slice(2)], {cwd: root, stdio: ['pipe', 'inherit', 'inherit']});
child.stdin.end(JSON.stringify(owners));
child.once('error', error => {console.error(error.message); process.exitCode = 1;});
child.once('exit', code => {process.exitCode = code ?? 1;});
