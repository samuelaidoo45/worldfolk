import {auditGroundEdge} from './panorama-ground.mjs';

// Build-time conditional projection only. Image endpoints bound each observation;
// an infinite line cannot manufacture evidence between disjoint visible segments.
export function auditFiniteGroundEdge(args) {
  if (!Array.isArray(args.cameras) || args.cameras.length < 2 || args.cameras.length > 16) throw Error('Finite ground edge: 2–16 cameras required');
  args.cameras.forEach((camera, i) => {
    if (!Array.isArray(camera.position) || camera.position.length !== 2 || !camera.position.every(Number.isFinite)) throw Error('Finite ground edge: invalid camera origin');
    for (const previous of args.cameras.slice(0, i)) {
      const separation = Math.hypot((camera.position[0] - previous.position[0]) * 111320 * Math.cos(camera.position[1] * Math.PI / 180), (camera.position[1] - previous.position[1]) * 111320);
      if (separation < .25 || camera.pano && camera.pano === previous.pano) throw Error('Finite ground edge: duplicate camera origin/panorama');
    }
  });
  const untrimmed = auditGroundEdge(args); // Validate bounded cameras/pixels/span.
  const {cameras, pixels, control, span, estimatedHeightAboveControlMetres} = args;
  const origin = cameras[0].position;
  const sx = 111320 * Math.cos(origin[1] * Math.PI / 180);
  const metric = p => [(p[0] - origin[0]) * sx, (p[1] - origin[1]) * 111320];
  const global = p => [origin[0] + p[0] / sx, origin[1] + p[1] / 111320];
  const ends = span.map(metric), length = untrimmed.spanLengthMetres;
  const tangent = ends[1].map((v, k) => (v - ends[0][k]) / length);
  const observations = cameras.map((camera, i) => {
    const h = control.perCamera.find(row => row.cameraId === camera.id).relativeHeightMetres + estimatedHeightAboveControlMetres;
    if (h >= 0) throw Error('Finite ground edge: plane must be below camera');
    const angle = camera.headingDegrees * Math.PI / 180;
    const f = camera.viewport[1] / 2 / Math.tan(camera.verticalFovDegreesEstimated * Math.PI / 360);
    const cameraPoint = metric(camera.position);
    const points = pixels[i].map(([x, y]) => {
      const down = (camera.viewport[1] / 2 - y) / f;
      if (down >= 0) throw Error('Finite ground edge: endpoint at/above horizon');
      const distance = h / down;
      if (!Number.isFinite(distance) || distance <= 0 || distance > 200) throw Error('Finite ground edge: projection outside 200m');
      const right = (x - camera.viewport[0] / 2) / f;
      return [cameraPoint[0] + distance * (Math.sin(angle) + right * Math.cos(angle)), cameraPoint[1] + distance * (Math.cos(angle) - right * Math.sin(angle))];
    });
    const along = points.map(p => p.reduce((sum, value, k) => sum + (value - ends[0][k]) * tangent[k], 0));
    return {cameraId: camera.id, projectedEndpoints: points.map(global), intervalMetres: [Math.min(...along), Math.max(...along)]};
  });
  const start = Math.max(0, ...observations.map(row => row.intervalMetres[0]));
  const end = Math.min(length, ...observations.map(row => row.intervalMetres[1]));
  const overlap = Math.max(0, end - start);
  const limits = {observations, requestedSpan: span, overlapLengthMetres: overlap, extrapolated: false, actualPavingHeightMeasured: false, currentConditionAccepted: false, runtimeActivationAllowed: false, averagedPolygonCreated: false};
  if (overlap < 1) return {...limits, status: 'no-shared-finite-span', span: null, perCamera: []};
  const clipped = [start, end].map(t => global(ends[0].map((v, k) => v + tangent[k] * t)));
  return {...auditGroundEdge({...args, span: clipped}), ...limits};
}
