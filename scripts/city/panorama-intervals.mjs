// Build-time conditional silhouette support. No runtime placement or surveyed
// accuracy follows from this intersection: panorama optics/datum remain unknown.
const pair = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const fail = message => {throw Error('Silhouette bounds: ' + message);};
function clip(polygon, normal, offset) {
  const result = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const da = a[0] * normal[0] + a[1] * normal[1] - offset;
    const db = b[0] * normal[0] + b[1] * normal[1] - offset;
    if (da >= 0) result.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      result.push(a.map((v, k) => v + (b[k] - v) * t));
    }
  }
  return result;
}
export function intersectPanoramaSilhouettes(cameras, rectangles, {
  maximumDistanceMetres = 100, maximumDiameterMetres = 4, maximumAreaMetres2 = 8,
} = {}) {
  if (!Array.isArray(cameras) || cameras.length < 3 || cameras.length > 16 ||
      !Array.isArray(rectangles) || rectangles.length !== cameras.length) fail('3–16 independent matching views required');
  for (const [value, low, high] of [[maximumDistanceMetres, 2, 200], [maximumDiameterMetres, .05, 20], [maximumAreaMetres2, .001, 400]]) {
    if (!Number.isFinite(value) || value < low || value > high) fail('bounded explicit review limits required');
  }
  if (!pair(cameras[0].position) || Math.abs(cameras[0].position[1]) >= 85) fail('invalid local origin');
  const origin = cameras[0].position, sx = 111320 * Math.cos(origin[1] * Math.PI / 180);
  const metric = p => [(p[0] - origin[0]) * sx, (p[1] - origin[1]) * 111320];
  const geographic = p => [origin[0] + p[0] / sx, origin[1] + p[1] / 111320];
  const views = [];
  let aa = 0, ab = 0, bb = 0;
  cameras.forEach((camera, i) => {
    const rect = rectangles[i];
    if (!pair(camera.position) || !pair(camera.viewport) || camera.viewport.some(v => !Number.isInteger(v) || v < 64 || v > 16384) ||
        camera.pitchDegrees !== 0 || !Number.isFinite(camera.headingDegrees) || !Number.isFinite(camera.verticalFovDegreesEstimated) ||
        camera.verticalFovDegreesEstimated <= 10 || camera.verticalFovDegreesEstimated >= 140 ||
        !Array.isArray(rect) || rect.length !== 4 || !rect.every(Number.isFinite) ||
        rect[0] < 0 || rect[2] > camera.viewport[0] || rect[0] >= rect[2] || rect[2] - rect[0] > camera.viewport[0] / 5 ||
        rect[1] <= camera.viewport[1] / 2 || rect[3] > camera.viewport[1] || rect[1] >= rect[3]) fail('upright native-frame lower-base rectangle required');
    const position = metric(camera.position);
    if (Math.hypot(...position) > 200) fail('camera baseline exceeds 200 metres');
    if (views.some(v => Math.hypot(...position.map((n, k) => n - v.position[k])) < .25 || camera.pano && camera.pano === v.camera.pano)) fail('duplicate camera origin/panorama');
    const focal = camera.viewport[1] / 2 / Math.tan(camera.verticalFovDegreesEstimated * Math.PI / 360);
    const heading = camera.headingDegrees * Math.PI / 180;
    const bearings = [rect[0], rect[2]].map(x => heading + Math.atan((x - camera.viewport[0] / 2) / focal));
    if (bearings[1] - bearings[0] > Math.PI / 9) fail('silhouette angular width exceeds 20 degrees');
    const center = (bearings[0] + bearings[1]) / 2, normal = [Math.cos(center), -Math.sin(center)];
    aa += normal[0] ** 2; ab += normal[0] * normal[1]; bb += normal[1] ** 2;
    views.push({camera, rect, position, focal, heading, bearings});
  });
  if ((aa * bb - ab * ab) / views.length ** 2 < .01) fail('parallel or weakly conditioned camera bearings');
  // This wide numerical frame never becomes an accepted truncation boundary.
  const frame = 500;
  let polygon = [[-frame, -frame], [frame, -frame], [frame, frame], [-frame, frame]];
  for (const view of views) {
    for (let side = 0; side < 2; side++) {
      const angle = view.bearings[side], sign = side ? -1 : 1;
      const normal = [Math.cos(angle) * sign, -Math.sin(angle) * sign];
      polygon = clip(polygon, normal, normal[0] * view.position[0] + normal[1] * view.position[1]);
    }
    const forward = [Math.sin(view.heading), Math.cos(view.heading)];
    polygon = clip(polygon, forward, forward[0] * view.position[0] + forward[1] * view.position[1] + 1e-6);
    if (polygon.length < 3) fail('views have no common support; inspect correspondence, do not widen to fit');
  }
  if (polygon.some(p => p.some(v => Math.abs(v) > frame - .001) || views.some(view => Math.hypot(...p.map((v, k) => v - view.position[k])) > maximumDistanceMetres))) fail('unbounded or distant support');
  let twiceArea = 0, cx = 0, cy = 0, diameter = 0;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length], cross = a[0] * b[1] - b[0] * a[1];
    twiceArea += cross; cx += (a[0] + b[0]) * cross; cy += (a[1] + b[1]) * cross;
    for (const b of polygon) diameter = Math.max(diameter, Math.hypot(...a.map((v, k) => v - b[k])));
  });
  const area = Math.abs(twiceArea) / 2;
  if (!Number.isFinite(area) || area < 1e-8 || area > maximumAreaMetres2 || diameter > maximumDiameterMetres) fail('degenerate or overly broad support; do not certify a point');
  const centroid = [cx / (3 * twiceArea), cy / (3 * twiceArea)];
  const perCamera = views.map(view => {
    const heights = polygon.flatMap(p => {
      const forward = (p[0] - view.position[0]) * Math.sin(view.heading) + (p[1] - view.position[1]) * Math.cos(view.heading);
      return [view.rect[1], view.rect[3]].map(y => (view.camera.viewport[1] / 2 - y) / view.focal * forward);
    });
    return {cameraId: view.camera.id, rectangle: view.rect, relativeRootHeightRangeMetres: [Math.min(...heights), Math.max(...heights)]};
  });
  const ring = polygon.map(geographic); ring.push([...ring[0]]);
  return {rings: [ring], diagnosticCentroid: geographic(centroid), areaMetres2: area, diameterMetres: diameter,
    centroidRadiusMetres: Math.max(...polygon.map(p => Math.hypot(...p.map((v, k) => v - centroid[k])))),
    independentOrigins: views.length, perCamera, status: 'conditional-silhouette-support-only',
    calibratedOptics: false, absoluteAccuracyMetres: null, groundHeightAssigned: null,
    acceptedTreePosition: null, currentConditionAccepted: false, runtimeActivationAllowed: false};
}
