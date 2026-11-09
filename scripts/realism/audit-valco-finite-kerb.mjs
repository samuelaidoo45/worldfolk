import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {withProductionLease} from '../city/block-runner.mjs';
import {auditCaptureFrame, captureDimensions, auditGroundControl} from '../city/panorama-ground.mjs';
import {auditFiniteGroundEdge} from '../city/panorama-finite-ground.mjs';
const root = new URL('../../', import.meta.url);
const sourceFile = 'docs/realism/valco-finite-kerb-source.json';
const output = 'docs/realism/valco-finite-kerb-review.json';
async function audit() {
  const inputs = {};
  const pin = async (file, expected) => {
    const bytes = await readFile(new URL(file, root));
    inputs[file] = createHash('sha256').update(bytes).digest('hex');
    if (expected) assert.equal(inputs[file], expected, file);
    return bytes;
  };
  const source = JSON.parse(await pin(sourceFile));
  for (const file of ['scripts/realism/audit-valco-finite-kerb.mjs', 'scripts/city/panorama-finite-ground.mjs', 'scripts/city/panorama-ground.mjs', 'scripts/city/panorama-sightlines.mjs']) await pin(file);
  for (const camera of source.captures) {
    const bytes = await pin(camera.file, camera.sha256), size = captureDimensions(bytes);
    assert.deepEqual([size.width, size.height], camera.viewport);
    if (camera.pixelFrame) auditCaptureFrame(camera, bytes);
  }
  const poleSource = JSON.parse(await pin(source.controlSource));
  const pole = auditGroundControl(poleSource.captures, poleSource.shaftPixels);
  // The pole control belongs to the original A190 frame, not the new A270 frame.
  const perCamera = source.captures.map((camera, i) => ({...pole.perCamera[i], cameraId: camera.id}));
  const controls = source.controls.map(row => ({id: row.id, pixels: row.pixels, ...auditGroundControl(source.captures, row.pixels)}));
  const finite = auditFiniteGroundEdge({cameras: source.captures, pixels: source.finiteKerb.pixels, control: {...pole, perCamera}, span: controls.map(row => row.position), estimatedHeightAboveControlMetres: source.finiteKerb.estimatedHeightAboveControlMetres, maximumCrossViewSpreadMetres: source.finiteKerb.maximumCrossViewSpreadMetres});
  const bad = source.rejectedMatch;
  const wrong = auditGroundControl(bad.cameraIndices.map(i => source.captures[i]), bad.pixels);
  const heightDeltas = wrong.perCamera.map(row => row.relativeHeightMetres - perCamera.find(p => p.cameraId === row.cameraId).relativeHeightMetres);
  assert.ok(heightDeltas.every(delta => delta < -1), 'wrong repeated-grate match must stay rejected');
  return {schemaVersion:1, sourceFile, inputs, reviewed:source.reviewed, controls, finite, rejectedMatch:{description:bad.description, position:wrong.position, relativeHeightAbovePoleMetres:heightDeltas, accepted:false}, cameraGroundDatumVerified:false, currentConditionAccepted:false, runtimeActivationAllowed:false, sourcePixelsShipped:false};
}
if (process.argv.includes('--verify')) {
  assert.deepEqual(JSON.parse(await readFile(new URL(output, root))), await audit());
  console.log('Finite kerb audit reproduced; no runtime activation');
} else {
  const prepare = async () => {
  const review = await audit();
  await writeFile(new URL(output, root), JSON.stringify(review, null, 2) + '\n');
  console.log(JSON.stringify({controls:review.controls.map(c => ({id:c.id,residual:c.maxHorizontalResidualMetres})), finite:review.finite},null,2));
  };
  if (process.argv.includes('--production-stage')) {
    const lease = JSON.parse(await readFile(new URL('.cache/city-production/run.lock', root)));
    assert.equal(lease.pid, process.ppid);
    assert.match(lease.command, /^city:block build /);
    await prepare();
  } else await withProductionLease(root.pathname, 'audit-valco-finite-kerb', prepare);
}
