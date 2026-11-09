import {loadEnvironmentManifest, loadEnvironmentChunk} from './environment-data.js';

// Owns only the current local estimate. Geometry construction/compilation and
// atomic scene/collision publication are injected by the shared render loop.
export const ENVIRONMENT_STREAM_LIMITS = Object.freeze({
  desktop: {chunks: 9, cache: 18, radius: 260, vertices: 100000, draws: 4},
  mobile: {chunks: 4, cache: 8, radius: 160, vertices: 35000, draws: 4},
});
export function createEnvironmentStream({mobile = false, loadManifest = loadEnvironmentManifest, loadChunk = loadEnvironmentChunk, stage, activate = () => {}, release, wake = () => {}}) {
  const budget = ENVIRONMENT_STREAM_LIMITS[mobile ? 'mobile' : 'desktop'];
  const cache = new Map(), requests = new Map(), failures = new Map();
  const reservation = {vertices: budget.vertices, draws: budget.draws}, noReservation = {vertices: 0, draws: 0};
  let manifest = null, entries = null, manifestRequest = null, manifestError = null, manifestRetryAt = 0;
  let enabled = false, closed = false, revision = 0, committed = -1, selected = [], focus = null, current = null, job = null, checkAt = -Infinity, clock = 0, buildError = null, buildRetryAt = 0;
  let built = 0, released = 0, peakRequests = 0, decodedBytes = 0, latestPosition = null, latestExclusions = [];
  function releaseModel(model) {if (model) {release(model); released++;}}
  function beginManifest() {
    if (manifest || manifestRequest || !enabled || clock < manifestRetryAt) return;
    const request = {controller: new AbortController()}; manifestRequest = request;
    Promise.resolve().then(() => loadManifest({signal: request.controller.signal})).then(data => {
      if (closed || !enabled || manifestRequest !== request || request.controller.signal.aborted) return;
      manifest = data; entries = new Map(data.chunks.map(entry => [entry.key, entry])); manifestError = null; checkAt = -Infinity;
    }).catch(error => {
      if (manifestRequest === request && !request.controller.signal.aborted) {manifestError = error.message; manifestRetryAt = clock + 5000;}
    }).finally(() => {if (manifestRequest === request) manifestRequest = null; wake();});
  }
  function select(position) {
    const x = (position[0] - manifest.frame.origin[0]) * manifest.frame.longitudeScale;
    const y = (position[1] - manifest.frame.origin[1]) * manifest.frame.latitudeScale;
    const cell = manifest.cellMetres, radius = budget.radius, candidates = [];
    for (let i = Math.floor((x - radius) / cell); i <= Math.floor((x + radius) / cell); i++) {
      for (let j = Math.floor((y - radius) / cell); j <= Math.floor((y + radius) / cell); j++) {
        const entry = entries.get(`${i}_${j}`); if (!entry) continue;
        const dx = Math.max(i * cell - x, 0, x - (i + 1) * cell), dy = Math.max(j * cell - y, 0, y - (j + 1) * cell);
        if (Math.hypot(dx, dy) <= radius) candidates.push({entry, distance: Math.hypot((i + .5) * cell - x, (j + .5) * cell - y)});
      }
    }
    return candidates.sort((a, b) => a.distance - b.distance || a.entry.key.localeCompare(b.entry.key)).slice(0, budget.chunks).map(c => c.entry);
  }
  function requestChunks() {
    if (!enabled || !manifest) return;
    const wanted = new Set(selected.map(entry => entry.key));
    for (const [key, request] of requests) if (!wanted.has(key)) request.controller.abort();
    for (const entry of selected) {
      if (requests.size >= 2) break;
      if (cache.has(entry.key) || requests.has(entry.key) || clock < (failures.get(entry.key)?.retryAt || 0)) continue;
      const request = {controller: new AbortController()}; requests.set(entry.key, request); peakRequests = Math.max(peakRequests, requests.size);
      Promise.resolve().then(() => loadChunk(entry, {signal: request.controller.signal})).then(data => {
        if (closed || !enabled || request.controller.signal.aborted || !selected.some(e => e.key === entry.key)) return;
        if (!cache.has(entry.key)) decodedBytes += entry.bytes;
        cache.delete(entry.key); cache.set(entry.key, data); failures.delete(entry.key);
        while (cache.size > budget.cache) {
          const key = [...cache.keys()].find(k => !selected.some(e => e.key === k));
          if (key === undefined) break;
          cache.delete(key); decodedBytes -= entries.get(key).bytes;
        }
      }).catch(error => {
        if (!request.controller.signal.aborted && enabled) failures.set(entry.key, {message: error.message, retryAt: clock + 5000});
      }).finally(() => {if (requests.get(entry.key) === request) requests.delete(entry.key); requestChunks(); wake();});
    }
  }
  function clear() {
    enabled = false; revision++; committed = -1; focus = null; selected = []; checkAt = -Infinity;
    manifestRequest?.controller.abort(); manifestRequest = null;
    for (const request of requests.values()) request.controller.abort();
    // Requests retain their slots until their promises settle: cancellation must
    // not double the concurrency limit during a quick leave/re-enter.
    cache.clear(); decodedBytes = 0; failures.clear(); buildError = null; manifestError = null;
    if (current) {activate(null); releaseModel(current); current = null;}
    if (job?.ready) {releaseModel(job.model); job = null;}
  }
  return {
    update(position, now, active = true, exclusions = []) {
      clock = now;
      if (closed) return;
      if (!active) {if (enabled) clear(); return;}
      if (!Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite) || Math.abs(position[0]) > 180 || Math.abs(position[1]) > 85) return;
      latestPosition = position; latestExclusions = exclusions;
      enabled = true; beginManifest();
      if (!manifest || now < checkAt || !position?.every(Number.isFinite)) return;
      checkAt = now + 250;
      const next = select(position), keys = next.map(entry => entry.key).sort().join(',');
      const moved = !focus || Math.hypot((position[0] - focus.position[0]) * manifest.frame.longitudeScale, (position[1] - focus.position[1]) * manifest.frame.latitudeScale) >= 48;
      if (moved || keys !== selected.map(entry => entry.key).sort().join(',')) {
        revision++; focus = {position: [...position], exclusions: exclusions.map(p => [...p])}; selected = next;
        buildError = null; buildRetryAt = 0;
        for (const entry of selected) if (cache.has(entry.key)) {const data = cache.get(entry.key); cache.delete(entry.key); cache.set(entry.key, data);}
      }
      requestChunks();
    },
    pump() {
      if (!enabled || closed || !manifest || !focus) return;
      if (job?.ready) {
        const finished = job; job = null;
        if (finished.revision === revision) {
          const overlapsBody = finished.model.treePositions?.some(p => latestExclusions.some(body => Math.hypot((p[0] - body[0]) * manifest.frame.longitudeScale, (p[1] - body[1]) * manifest.frame.latitudeScale) < (body[2] || 4)));
          if (overlapsBody) {
            releaseModel(finished.model); revision++; buildRetryAt = clock + 250;
            focus = {position: [...latestPosition], exclusions: latestExclusions.map(p => [...p])};
            return;
          }
          const previous = current; current = finished.model; committed = revision;
          activate(current); releaseModel(previous);
        } else releaseModel(finished.model);
      }
      if (job || committed === revision || clock < buildRetryAt || selected.some(entry => !cache.has(entry.key))) return;
      if (!selected.length) {
        const previous = current; current = null; activate(null); releaseModel(previous); committed = revision; return;
      }
      const ticket = {revision, ready: false, model: null}; job = ticket;
      const valid = () => enabled && !closed && ticket.revision === revision;
      const origin = focus.position;
      const rows = selected.flatMap(entry => cache.get(entry.key).points).filter(row => {
        const p = [row[2] / 1e7, row[3] / 1e7];
        return Math.hypot((p[0] - origin[0]) * manifest.frame.longitudeScale, (p[1] - origin[1]) * manifest.frame.latitudeScale) <= budget.radius
          && !focus.exclusions.some(point => Math.hypot((p[0] - point[0]) * manifest.frame.longitudeScale, (p[1] - point[1]) * manifest.frame.latitudeScale) < (point[2] || 4));
      });
      Promise.resolve().then(() => stage(rows, {origin, mobile, valid})).then(model => {
        if (!model) {if (valid()) throw Error('Vegetation graphics preparation failed'); return;}
        built++; model.origin = origin;
        if (valid()) {ticket.model = model; ticket.ready = true;} else releaseModel(model);
      }).catch(error => {if (valid()) {buildError = error.message; buildRetryAt = clock + 5000;}})
        .finally(() => {if (!ticket.ready && job === ticket) job = null; wake();});
    },
    snapshot() {
      const error = manifestError || buildError || selected.map(entry => failures.get(entry.key)?.message).find(Boolean);
      return {ready: !enabled || !!manifest && committed === revision && !job, error: !!error, message: error || null,
        pending: !enabled ? 0 : !manifest ? 1 : selected.filter(entry => !cache.has(entry.key)).length + Number(committed !== revision),
        selected: selected.length, cached: cache.size, decodedBytes,
        requests: requests.size, peakRequests, built, released, cost: current?.cost || null, estimated: true};
    },
    get model() {return current;},
    get reservation() {return enabled && (selected.length || current) ? reservation : noReservation;},
    clear,
    close() {clear(); closed = true;},
  };
}
