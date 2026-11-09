import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {auditImageryCitation, projectCachedTilePoint} from '../city/imagery-citation.mjs';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {projectOnSegment} from '../../public/game/motion.js';
import {prepareNativeHipRoof} from './native-hip-roof.mjs';
import {prepareRoofEnvelope} from './roof-envelope.mjs';

// Review preparation only. No renderer, collision, saved geography or public
// arrival is changed by this builder. Activate only after connected access tests.
const root = new URL('../../', import.meta.url), inputs = {};
async function pinned(file, expected) {
 const bytes = await readFile(new URL(file, root)), sha = createHash('sha256').update(bytes).digest('hex');
 if (expected) assert.equal(sha, expected, file);
 inputs[file] = sha;
 return bytes;
}
const sourceFile = 'docs/realism/valco-supermarket-main-source.json', s = JSON.parse(await pinned(sourceFile));
for (const f of ['scripts/realism/build-valco-supermarket-main.mjs','scripts/realism/roof-envelope.mjs','scripts/realism/native-hip-roof.mjs','scripts/city/imagery-citation.mjs','scripts/city/panorama-ground.mjs','scripts/city/panorama-sightlines.mjs','public/game/motion.js']) await pinned(f);
const frontage = JSON.parse(await pinned(s.frontageSource));
for (const c of frontage.captures) {
 const size = captureDimensions(await pinned(c.file, c.sha256));
 assert.deepEqual([size.width, size.height], c.viewport);
 assert.equal(c.captureMonth, '2018-11');
 assert.equal(c.publicationDate, null); assert.equal(c.uploadDate, null);
}
assert.equal(s.fins.fractions.length, frontage.observations.north.projectingFins);
assert.equal(s.fins.fractions.length + 1, frontage.observations.north.glazedColumns);
assert.equal(s.fins.transoms.length, frontage.observations.north.transomsPerColumn);
assert.ok(s.fins.windowBounds[0] < s.fins.fractions[0]);
assert.ok(s.fins.windowBounds[1] > s.fins.fractions.at(-1));
const parents = await Promise.all(s.parentFiles.map(async f => JSON.parse(await pinned(f))));
const yellow = parents[1], entrance = parents[2];
const imagery = s.overhead.attributes.map(a => auditImageryCitation(a, s.reviewed));
assert.ok(imagery.every(a => a.capturedOn === '2025-04-11' && !a.recentConfirmedCapture));
const tile = captureDimensions(await pinned(s.overhead.file, s.overhead.sha256));
assert.deepEqual([tile.width, tile.height], s.overhead.frame.viewport);
await pinned(s.overhead.reviewImage, s.overhead.reviewImageSha256);
for (const c of entrance.captures) {
 const size = captureDimensions(await pinned(c.file, c.sha256));
 assert.deepEqual([size.width, size.height], c.viewport);
 assert.equal(c.captureMonth, '2024-08');
}
const captures = s.frontControl.cameraIds.map(id => entrance.captures.find(c => c.id === id));
assert.ok(captures.every(Boolean));
const frontControl = fitPanoramaControl(captures, s.frontControl.pixelsX);
const natives = await Promise.all([s.nativeFile,s.candidateFile].map(async f => JSON.parse(gunzipSync(await pinned(f))).features));
const nativeRecords = s.fragmentIds.map((id, i) => {
 const a = natives[0].find(b => b.id === id), b = natives[1].find(b => b.id === id);
 assert.ok(a && b); assert.equal(a.geometry.type, 'Polygon'); assert.deepEqual(a.geometry, b.geometry);
 assert.equal(b.properties.osm_id, s.nativeWayIds[i]);
 return {id, nativeWayId:s.nativeWayIds[i], rings:a.geometry.coordinates, sourceHeightMetres:a.properties.height};
});
const north = nativeRecords[0], edge = north.rings[0].slice(s.northEdgeIndex, s.northEdgeIndex + 2);
const frontOffset = projectOnSegment(frontControl.position, ...edge).distance;
assert.ok(frontOffset < .5, 'Observed northern fins must bind to the northern native face');
const frame = s.overhead.frame, scale = 2 ** frame.level;
const inverse = p => [(frame.originTile[0] + p[0] / 256) / scale * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (frame.originTile[1] + p[1] / 256) / scale))) * 180 / Math.PI];
const roofTrace = s.roofPixels.map(p => {
 const geo = inverse(p), roundTrip = projectCachedTilePoint(geo, frame);
 assert.ok(roundTrip.every((v, k) => Math.abs(v - p[k]) < 1e-6));
 return geo;
});
roofTrace.push(roofTrace[0]);
const origin = roofTrace[0], sx = 111320 * Math.cos(origin[1] * Math.PI / 180), sy = 111320;
const local = p => [(p[0] - origin[0]) * sx, (p[1] - origin[1]) * sy];
const geo = p => [origin[0] + p[0] / sx, origin[1] + p[1] / sy];
const signedArea = r => r.slice(1).reduce((a, p, i) => a + r[i][0] * p[1] - p[0] * r[i][1], 0) / 2;
const area = polygons => polygons.reduce((n, polygon) => n + Math.abs(signedArea(polygon[0].map(local))) - polygon.slice(1).reduce((a, r) => a + Math.abs(signedArea(r.map(local))), 0), 0);
// Offset each traced eave edge inward. The offset is an explicit dimension
// estimate, not an inferred new native ground contour.
const r = roofTrace.slice(0, -1).map(local), sign = Math.sign(signedArea([...r, r[0]])), inset = s.eaveInsetMetresEstimated;
const lines = r.map((A, i) => {
 const B = r[(i + 1) % r.length], d = B.map((v, k) => v - A[k]), len = Math.hypot(...d), n = [-d[1] / len * sign, d[0] / len * sign];
 return {p:A.map((v, k) => v + n[k] * inset), d};
});
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const insetRing = lines.map((b, i) => {
 const a = lines[(i + lines.length - 1) % lines.length], det = cross(a.d, b.d);
 assert.ok(Math.abs(det) > 1e-8, 'Distinct consecutive roof edge directions required');
 const t = cross(b.p.map((v, k) => v - a.p[k]), b.d) / det;
 const p = a.p.map((v, k) => v + a.d[k] * t);
 assert.ok(Math.hypot(...p.map((v, k) => v - r[i][k])) < inset * 10, 'Excessive eave miter');
 return geo(p);
});
insetRing.push(insetRing[0]);
assert.ok(area(pc.difference([insetRing], [roofTrace])) < 1e-5, 'Estimated wall stays inside the traced eave');
const mainWing = pc.union([insetRing], nativeRecords[1].rings);
assert.equal(mainWing.length, 1);
const body = pc.union(north.rings, mainWing);
assert.equal(body.length, 1, 'Single connected supermarket body required');
const supplement = pc.difference(body, ...nativeRecords.map(b => b.rings));
const conflicts = natives[0].filter(b => !s.fragmentIds.includes(b.id) && b.geometry.type === 'Polygon' && pc.intersection(body, b.geometry.coordinates).length).map(b => b.id);
assert.deepEqual(conflicts, [], 'Authored supplement must not appropriate another native building');
const streetSources = await Promise.all(yellow.streetSources.map(async f => JSON.parse(await pinned(f))));
const cameraMap = new Map(streetSources.flatMap(x => x.captures).map(c => [c.id, c]));
const southPicks = [...streetSources[0].controls.westSouth, yellow.southCornerThirdRay];
for (const [id] of southPicks) { const c = cameraMap.get(id); const dims = captureDimensions(await pinned(c.file, c.sha256)); assert.deepEqual([dims.width,dims.height],c.viewport); }
const southControl = fitPanoramaControl(southPicks.map(([id]) => cameraMap.get(id)), southPicks.map(([, x]) => x));
assert.equal(southControl.independentThirdRay, true);
const southToEave = Math.min(...roofTrace.slice(1).map((B, i) => projectOnSegment(southControl.position, roofTrace[i], B).distance));
assert.ok(southToEave < 1.5, 'Independent southern street control must corroborate roof extent');
const roofs = [north.rings, mainWing[0]].map((rings, i) => prepareNativeHipRoof({id:'valco-main-estimate-'+i,rings,wallHeight:s.wallHeightEstimated,roofRise:s.roofRiseEstimated,roofColor:s.roofColour}));
const roof = prepareRoofEnvelope(roofs, body[0], s.wallHeightEstimated);
const peak = Math.max(...roof.surfaceTriangles.flat().map(p => p[1]));
const data = {status:'prepared-not-gameplay-enabled',sourceId:s.sourceId,nativeRecords,roofTrace,bodyRings:body[0],supplement,mainWing:mainWing[0],roof,northEdge:edge,fins:s.fins,wallHeightEstimated:s.wallHeightEstimated,peakHeightEstimated:peak,currentAppearanceAccepted:false,wholePropertyAccepted:false,publicAdmissionGranted:false};
const eastSource = JSON.parse(await pinned(s.eastFrontageSource));
for (const c of eastSource.captures) {
 const dims=captureDimensions(await pinned(c.file,c.sha256));
 assert.deepEqual([dims.width,dims.height],c.viewport);
 assert.equal(c.geometryUse.startsWith('Visual detail only.'),true);
}
const eastCameras = JSON.parse(await pinned(eastSource.geometrySources[0])).captures;
const northControl = fitPanoramaControl(eastSource.eastNorthControl.map(([id])=>eastCameras.find(c=>c.id===id)),eastSource.eastNorthControl.map(([,x])=>x));
const eastEdge=eastSource.eastBodyEdge;
assert.ok(body[0][0].some((A,i,r)=>i&&JSON.stringify([r[i-1],A])===JSON.stringify(eastEdge)),'Selected east face changed; re-review rather than assume indices');
const U=southControl.position,V=northControl.position,span=Math.hypot((V[0]-U[0])*sx,(V[1]-U[1])*sy);
assert.ok(span>8&&span<11);
const projected = f=>projectOnSegment(U.map((v,k)=>v+(V[k]-v)*f),...eastEdge);
const estimates=[...eastSource.windowBoundsEstimated,...eastSource.finFractionsEstimated].map(projected);
assert.ok(estimates.every(p=>p.t>0&&p.t<1&&p.distance<1.5),'Referenced openings must stay on this estimated native-connected face');
const finFractions=eastSource.finFractionsEstimated.map(f=>projected(f).t),windowBounds=eastSource.windowBoundsEstimated.map(f=>projected(f).t);
assert.ok(windowBounds[0]<finFractions[0]&&windowBounds[1]>finFractions.at(-1));
data.eastFrontage={edge:eastEdge,windowBounds,finFractions,width:s.fins.width,projection:s.fins.projection,height:s.fins.height,windowLow:s.fins.windowLow,windowHigh:s.fins.windowHigh,plinthHeightEstimated:eastSource.observed.plinthHeightEstimated,plinthColour:eastSource.observed.eastBaseColour};
data.eastFrontageReview={northControl,southControl,spanMetresEstimated:span,maxWallProjectionMetres:Math.max(...estimates.map(p=>p.distance)),currentAppearanceAccepted:false,canopyGroundRegistrationAccepted:false};
const cache = '.cache/city-valco-main/prepared.json';
await mkdir(new URL('.cache/city-valco-main/', root), {recursive:true});
const bytes = JSON.stringify(data) + '\n';
await writeFile(new URL(cache, root), bytes);
const review = {sourceFile,reviewed:s.reviewed,status:data.status,inputs,cache,sha256:createHash('sha256').update(bytes).digest('hex'),imagery,nativeRecords:nativeRecords.map(({id,nativeWayId,sourceHeightMetres})=>({id,nativeWayId,sourceHeightMetres})),nativeGeometryIdentical:true,frontControl,frontOffsetMetres:frontOffset,southControl,southToTracedEaveMetres:southToEave,bodyAreaMetres2:area(body),supplementAreaMetres2:area(supplement),otherNativeConflicts:conflicts,roof:{parts:roof.partCount,sourceTriangles:roof.sourceTriangleCount,surfaceTriangles:roof.surfaceTriangles.length,capTriangles:roof.capTriangles.length,peakHeightEstimated:peak},eastFrontage:data.eastFrontageReview,runtimeChanged:false,accessCollisionSaveReviewPassed:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,gaps:s.gaps};
await writeFile(new URL('docs/realism/valco-supermarket-main-preparation.json',root),JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify({...review,inputs:Object.keys(inputs)}));
