import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {auditImageryCitation, projectCachedTilePoint} from '../city/imagery-citation.mjs';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {distanceMetres, projectOnSegment} from '../../public/game/motion.js';

const root = new URL('../../', import.meta.url);
const sourceFile = 'docs/realism/valco-yellow-frontage-source.json';
const inputs = {};
async function pinned(file, expected) {
 const bytes = await readFile(new URL(file, root));
 const digest = createHash('sha256').update(bytes).digest('hex');
 if (expected) assert.equal(digest, expected, file);
 inputs[file] = digest;
 return bytes;
}
const source = JSON.parse(await pinned(sourceFile));
const [booth, walk, north] = await Promise.all(source.streetSources.map(async file => JSON.parse(await pinned(file))));
const cameras = new Map([...booth.captures, ...walk.captures, ...north.captures].map(camera => [camera.id, camera]));
const picks = [...booth.controls.westSouth, source.southCornerThirdRay];
for (const [id] of picks) {
 const camera = cameras.get(id);
 const frame = captureDimensions(await pinned(camera.file, camera.sha256));
 assert.deepEqual([frame.width, frame.height], camera.viewport);
}
const southCorner = fitPanoramaControl(picks.map(([id]) => cameras.get(id)), picks.map(([, x]) => x));
assert.equal(southCorner.independentThirdRay, true);
const natives = [];
for (const file of [source.activeTile, source.candidateTile]) {
 const rows = JSON.parse(gunzipSync(await pinned(file))).features.filter(f => f.id === source.sourceId);
 assert.equal(rows.length, 1);
 assert.equal(rows[0].geometry.type, 'Polygon');
 natives.push(rows[0]);
}
assert.deepEqual(natives[0].geometry, natives[1].geometry);
assert.equal(natives[1].properties.osm_id, source.nativeWayId);
const rings = natives[0].geometry.coordinates;
assert.equal(rings.length, 1);
assert.equal(rings[0].length, 5);
const southToNativeMetres = Math.min(...rings[0].slice(1).map((q, i) => projectOnSegment(southCorner.position, rings[0][i], q).distance));
assert.ok(southToNativeMetres > 5, 'The measured southern wall still exceeds the native footprint');
for (const tile of source.overhead.tiles) {
 const bytes = await pinned(tile.file, tile.sha256);
 const size = captureDimensions(bytes);
 assert.deepEqual([size.width, size.height], [256, 256]);
}
await pinned(source.overhead.file, source.overhead.sha256);
const overhead = source.overhead.attributes.map(row => auditImageryCitation(row, source.reviewed));
assert.ok(overhead.every(row => row.capturedOn === source.overhead.captureDate && !row.recentConfirmedCapture));
const pixels = rings.map(ring => ring.map(p => projectCachedTilePoint(p, source.overhead.frame)));
assert.ok(pixels.flat().every(p => p.every((v, k) => v >= 0 && v <= source.overhead.frame.viewport[k])));
for (const camera of source.finishSourceCaptures || []) {
 const size = captureDimensions(await pinned(camera.file, camera.sha256));
 assert.deepEqual([size.width, size.height], camera.viewport);
 assert.equal(camera.captureMonth, source.finishCaptureMonth);
}
const finish = source.nativeFinish;
assert.ok(finish.observedFaces.every(face => face === 0 || face === 3));
assert.equal(finish.retainedHeightMetres, natives[0].properties.height);
const data = {sourceId:source.sourceId, rings, ...finish, finishCaptureMonth:source.finishCaptureMonth, currentAppearanceAccepted:false, fullBuildingAccepted:false};
const review = {sourceFile, reviewed:source.reviewed, inputs, nativeGeometryIdentical:true,
 nativeSourceId:source.sourceId, nativeWayId:source.nativeWayId, southCorner,
 southToNativeMetres, retainedRoadsideEdgeMetres:distanceMetres(rings[0][0], rings[0][1]),
 nativePixels:pixels, overhead, renderedScope:'Native northeast plate with August 2024 white finishes, superseding the 2016 yellow', finishCaptureMonth:source.finishCaptureMonth, identityObservation:source.identityObservation,
 largerBodyBuilt:true, largerBodyScope:'Historical authored supplement; raw native plate retained', supersededBy:'docs/realism/valco-supermarket-main-runtime-review.json', stairBuilt:false, publicAdmissionGranted:false, currentAppearanceAccepted:false, fullBuildingAccepted:false,
 gaps:source.gaps};
await writeFile(new URL('public/game/valco-yellow-frontage-data.js', root), '// Historical finishes on the retained native northeast plate.\nexport const VALCO_YELLOW_FRONTAGE = ' + JSON.stringify(data) + ';\n');
await writeFile(new URL('docs/realism/valco-yellow-frontage-review.json', root), JSON.stringify(review, null, 2) + '\n');
console.log(JSON.stringify({nativeSourceId:source.sourceId, southToNativeMetres, overhead:overhead.map(row => row.capturedOn), largerBodyBuilt:true}));
