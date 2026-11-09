import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
const [suite = 'smoke', ...files] = process.argv.slice(2);
const listOnly = files.length === 1 && files[0] === '--list' && suite !== 'api';
const legacyIntegration = new Set(['multiplayer-capacity.test.mjs']);
// Explicit disposable workerd fixtures bind loopback; keep offline discovery
// usable in sandboxes where listening sockets are unavailable.
const localRuntime = new Set(['d1-map-transition.test.mjs','precinct-activity-d1.test.mjs']);
const smoke = [
  'valco-tree-envelope', 'valco-main-tree', 'valco-parking-blocks', 'panorama-carriageway', 'valco-road-edge',
  'liberia-short-routes', 'liberia-turn-runtime', 'liberia-turn', 'liberia-incoming-outer', 'liberia-road-exclusion', 'liberia-entry', 'liberia-median-outline', 'liberia-junction-controls', 'liberia-median-ground', 'liberia-north-signal', 'liberia-paving-notch', 'liberia-kerb-cover-model', 'liberia-kerb-cover', 'liberia-verge-tree', 'liberia-road-section', 'plan-road-review', 'panorama-ground', 'liberia-approach', 'liberia-wave', 'trade-west-north', 'starlets-service-source', 'starlets-l-annex', 'trade-grey-guardhouse', 'trade-red-gate', 'trade-west-boundary', 'trade-west-properties', 'trade-west-carport', 'trade-drive-rows', 'trade-drive-small-annex', 'starlets-road-presentation', 'starlets-roof-hardware', 'starlets-south', 'ministries-public-visit', 'ministries-roadside', 'ministries-courtyard', 'lands-frontage', 'lands-boundary',
  'animated-crowd', 'human-character', 'venue-scenes', 'auth-session-handoff', 'game-notifications', 'game-audio', 'human-gait',
  'precinct-life', 'persistent-precinct-activity', 'ambient-actor-pose', 'street-pedestrian-ground', 'precinct-navigation', 'session-stability', 'gameplay-stability', 'gameplay-profiler', 'performance-benchmark',
  'shared-viewport', 'world-entry', 'interior-entry', 'interior-preparation', 'gl-call-profiler', 'shader-health', 'render-preparation', 'ambient-model-pool', 'voice-peer', 'traffic-routing', 'road-surface', 'simulation-proximity',
  'building-collision-bounds', 'native-tile-bounds', 'chase-map-camera', 'street-safety', 'collision-index', 'interchange', 'navigation-controls', 'driving-experience', 'physics-hotpaths', 'facade-selection', 'minimap-geometry', 'static-landmark-worker',
  'imagery-citation', 'finance-road-presentation', 'finance-road-furniture',  'city-production', 'reference-frame', 'street-sightline', 'city-block-manifest', 'city-block-runner', 'production-focus', 'city-legacy-coverage', 'city-map-snapshots', 'map-release', 'map-save', 'map-save-handler', 'map-migration', 'saved-map-transition', 'saved-reference-catalog', 'entry-clearance', 'route-retention-witness', 'map-bundle', 'city-regional-geometry', 'city-district-reconciliation', 'city-map-compatibility', 'city-evidence', 'city-terrain', 'environment-stream', 'state-house', 'aicc', 'geese-frontage', 'geese-entrance', 'castle-asomdwe', 'civic-roadside', 'finance-opposite-office', 'finance-opposite-boundary', 'finance-opposite-apron', 'finance-office-canopy', 'finance-rear-east', 'finance-low-frontage', 'finance-close-block', 'finance-close-ground', 'civic-native-roof-context', 'finance-close-rear-roofs', 'civic-native-stepped-flat', 'civic-finance-west-facades', 'finance-west-bodies', 'civic-west-environment', 'finance-west-environment', 'finance-west-nature', 'finance-guardhouse', 'finance-guard-base', 'finance-drive-pole', 'finance-gate-furniture', 'finance-north-canopy', 'finance-compound-wall', 'finance-boundary-ground', 'finance-boundary-nature', 'finance-cover-relief', 'frond-support', 'civic-close-ground-geometry', 'civic-close-street-sign-geometry', 'civic-close-shelter-geometry', 'civic-close-screen-office-geometry', 'castle-east', 'osu-castle', 'contributor-tooling', 'repository-security',
].map(name => `tests/${name}.test.mjs`);
const available = readdirSync('tests').filter(name => name.endsWith('.test.mjs'));
let selected;
if (suite === 'smoke') selected = smoke;
else if (suite === 'unit') selected = available.filter(name => !name.endsWith('-api.test.mjs') && !legacyIntegration.has(name) && !localRuntime.has(name)).sort().map(name => `tests/${name}`);
else if (suite === 'api') {
  if (!files.length) throw new Error('Choose API tests explicitly: npm run test:api -- tests/auth-api.test.mjs');
  const target = new URL(process.env.GAME_TEST_URL || 'http://127.0.0.1:3001');
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || !target.port || target.username || target.password || target.pathname !== '/' || target.search || target.hash) {
    throw new Error('API tests require an explicit loopback HTTP preview, for example GAME_TEST_URL=http://127.0.0.1:3001.');
  }
  // Some older tests hard-code port 3000. Keep those out of this entry point.
  const supported = new Set(available.filter(name => name.endsWith('-api.test.mjs')));
  const { readFileSync } = await import('node:fs');
  for (const file of files) {
    if (!file.startsWith('tests/') || !supported.has(file.slice(6))) throw new Error(`Not a known API test: ${file}`);
    if (!readFileSync(file, 'utf8').includes('process.env.GAME_TEST_URL')) throw new Error(`${file} is a legacy test without GAME_TEST_URL support; see docs/contributing/testing.md.`);
  }
  selected = files;
  process.env.GAME_TEST_URL = target.origin;
} else throw new Error('Expected smoke, unit or api.');
if (suite !== 'api' && files.length && !listOnly) throw new Error('Use node --test for a custom offline selection.');
console.log(`Worldfolk ${suite}: ${selected.length} files${suite === 'api' ? ` against ${process.env.GAME_TEST_URL}` : ' (no running API required)'}`);
if (listOnly) { console.log(selected.join('\n')); process.exit(0); }
const result = spawnSync(process.execPath, ['--test', `--test-concurrency=${suite === 'api' ? 1 : 2}`, ...selected], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
