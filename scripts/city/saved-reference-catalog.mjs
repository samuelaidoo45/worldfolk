// Offline cataloguing/review only. No database, network, account discovery,
// migration or recovery action. Resolved IDs are not proof of physical access.
import {savedLife, savedMapCompatible} from '../../public/game/map-save.js';
import {savedMapStateDigest, transitionDigest} from './saved-map-transition.mjs';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = value => JSON.parse(JSON.stringify(value));
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,192}$/.test(id);
const point = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
  && p[0] >= -180 && p[0] <= 180 && p[1] >= -85 && p[1] <= 85;
const active = value => value !== undefined && value !== null && value !== false;
function require(condition, message) { if (!condition) throw Error(message); }
function unique(rows, kind) {
  require(Array.isArray(rows) && rows.length <= 2000, 'Invalid bounded ' + kind + ' catalogue');
  const ids = new Set();
  for (const row of rows) { require(object(row) && (kind === 'activity' ? typeof row.id === 'string' && /^[a-zA-Z0-9_:-]{1,100}$/.test(row.id) : validId(row.id)) && !ids.has(row.id), 'Duplicate or invalid ' + kind + ' identity'); ids.add(row.id); }
}

export function buildSavedReferenceCatalog({places, homes, jobs, terminals, activities = [], mapRelease}) {
  require(object(mapRelease) && /^accra-[a-z0-9-]+$/.test(mapRelease.id) && /^[a-f0-9]{64}$/.test(mapRelease.sourceSha256), 'Explicit immutable map identity required');
  for (const [key, rows] of Object.entries({place: places, home: homes, job: jobs, terminal: terminals, activity: activities})) unique(rows, key);
  const named = row => {
    require(typeof row.name === 'string' && row.name.length > 0 && row.name.length <= 512 && point([row.lng, row.lat]), 'Invalid named reference');
    return {id: row.id, name: row.name, position: [row.lng, row.lat]};
  };
  const publicPlaces = places.map(named), ids = new Set(publicPlaces.map(p => p.id));
  const residences = homes.map(home => {
    require(Number.isSafeInteger(home.buildingId) && home.buildingId > 0 && Array.isArray(home.footprint)
      && home.footprint.length >= 4 && home.footprint.length <= 20000 && home.footprint.every(point)
      && JSON.stringify(home.footprint[0]) === JSON.stringify(home.footprint.at(-1)), 'Home needs a closed native footprint');
    return {...named(home), buildingId: home.buildingId, nativeReference: {type: home.buildingId % 2 ? 'relation' : 'way', id: Math.floor(home.buildingId / 2)}, footprint: clone(home.footprint)};
  });
  const professions = jobs.map(job => {
    require(ids.has(job.place) && Array.isArray(job.steps) && job.steps.length > 0 && job.steps.length <= 32 && job.steps.every(s => ids.has(s.place)), 'Unresolved workplace or assignment destination');
    return {id: job.id, name: job.name, placeId: job.place, steps: job.steps.map(s => ({placeId: s.place}))};
  });
  const outdoorActivities = activities.map(a => {
    require(point(a.position) && Number.isFinite(a.elevation) && ['sit','watch','photo','dance'].includes(a.kind), 'Invalid outdoor activity');
    return {id:a.id,kind:a.kind,position:[...a.position],elevation:a.elevation};
  });
  const body = {schema: 1, status: 'catalogued-not-access-accepted', mapActivationAccepted: false,
    mapRelease: clone(mapRelease), activities: outdoorActivities, places: publicPlaces, homes: residences, jobs: professions, terminals: terminals.map(named)};
  return {...body, catalogSha256: transitionDigest(body)};
}

// Output can include a private property owner/location and save fingerprint.
// Never publish this output for a real player or log its input life JSON.
export function reviewSavedReferences(row, catalog) {
  const references = [], issues = [], requiredEvidence = new Set(['position-access', 'persistent-references']);
  try {
    const {catalogSha256, ...body} = catalog;
    require(transitionDigest(body) === catalogSha256, 'Catalogue integrity mismatch');
    const stateSha256 = savedMapStateDigest(row), life = savedLife(row.life_json);
    require(savedMapCompatible(life, catalog.mapRelease), 'Saved map provenance mismatch');
    const places = new Map(catalog.places.map(p => [p.id, p])), homes = new Map(catalog.homes.map(p => [p.id, p]));
    const jobs = new Map(catalog.jobs.map(p => [p.id, p])), terminals = new Map(catalog.terminals.map(p => [p.id, p]));
    const homeId = own(life, 'home') ? life.home : 'starter', owned = own(life, 'properties') ? life.properties : ['starter'];
    require(typeof homeId === 'string' && homes.has(homeId) && Array.isArray(owned) && owned.length <= 2000
      && owned.every(id => typeof id === 'string' && homes.has(id)) && new Set(owned).size === owned.length && owned.includes(homeId), 'Selected/owned homes need review');
    references.push({role: 'selected-home', ...homes.get(homeId), implicitLegacyDefault: !own(life, 'home')});
    for (const id of owned) references.push({role: 'owned-home', ...homes.get(id), implicitLegacyDefault: !own(life, 'properties')});

    function place(id, role) {
      if (typeof id !== 'string' || id.length > 192) { issues.push(role + ':invalid-place'); return; }
      const property = /^p_([a-f0-9-]{36})_([a-z-]+)$/.exec(id);
      if (property) {
        const home = homes.get(property[2]);
        if (!home) { issues.push(role + ':unknown-property'); return; }
        if (property[1] === row.id && owned.includes(home.id)) references.push({role, kind: 'own-property', propertyId: id, ...home});
        else {
          references.push({role, kind: 'external-property-review-required', propertyId: id, ...home});
          issues.push(role + ':owner-and-access-grant-review-required');
        }
      } else if (id.startsWith('ride_')) {
        if (!object(life.transit) || typeof life.transit.rideId !== 'string' || id !== 'ride_' + life.transit.rideId) issues.push(role + ':orphaned-ride-place');
        else references.push({role, kind: 'pending-ride', rideId: life.transit.rideId});
      } else if (id === 'home') {
        // Old generic home markers are not the current owned property's door.
        issues.push(role + ':legacy-home-placeholder-needs-review');
      } else if (places.has(id)) references.push({role, kind: 'public-catalogue', ...places.get(id)});
      else issues.push(role + (/^g_-?\d{1,6}_-?\d{1,6}$/.test(id) ? ':grid-alias-needs-named-native-review' : ':unknown-place'));
    }
    place(row.place_id, 'current-place');
    if (own(life, 'startPlaceId') && life.startPlaceId !== null) place(life.startPlaceId, 'starting-place');
    if (active(life.precinctActivity)) {
      const a=life.precinctActivity;
      require(object(a) && typeof a.id==='string' && Number.isSafeInteger(a.startedAt) && a.startedAt>0, 'Invalid outdoor activity reference');
      requiredEvidence.add('active-outdoor-activity');
      const spot=(catalog.activities||[]).find(p=>p.id===a.id);
      if(!spot) issues.push('outdoor-activity:unknown-id');
      else references.push({role:'active-outdoor-activity',kind:'outdoor-activity',...spot});
    }
    if (active(life.rest)) {
      require(object(life.rest) && ['sleep', 'relax'].includes(life.rest.kind) && life.rest.placeId === row.place_id, 'Rest reference does not match the saved place');
      requiredEvidence.add('active-rest'); place(life.rest.placeId, 'rest-place');
    }
    function profession(id, role) {
      const job = jobs.get(id);
      if (!job) { issues.push(role + ':unknown-job'); return null; }
      place(job.placeId, role + ':workplace');
      job.steps.forEach((step, i) => place(step.placeId, role + ':assignment-' + i));
      return job;
    }
    if (active(life.job)) profession(life.job, 'selected-job');
    if (active(life.shift)) {
      require(object(life.shift) && typeof life.shift.jobId === 'string' && life.shift.jobId === life.job, 'Shift and selected job differ');
      requiredEvidence.add('active-shift'); const job = profession(life.shift.jobId, 'active-shift');
      if (job && life.shift.version === 2) {
        require(Number.isInteger(life.shift.step) && life.shift.step >= 0 && life.shift.step <= job.steps.length, 'Invalid active assignment step');
        place(job.steps[Math.min(life.shift.step, job.steps.length - 1)].placeId, 'active-shift:current-task');
      } else if (life.shift.version !== undefined && life.shift.version !== 1) issues.push('active-shift:unknown-version');
      else if (job) place(job.id === 'driver' ? 'osu' : job.placeId, 'active-shift:legacy-completion');
    }
    if (active(life.flight)) {
      require(object(life.flight) && life.flight.from !== life.flight.to, 'Invalid pending flight');
      requiredEvidence.add('flight-terminals');
      for (const key of ['from', 'to']) {
        const terminal = terminals.get(life.flight[key]);
        if (terminal) references.push({role: 'flight:' + key, kind: 'game-terminal', ...terminal});
        else issues.push('flight:' + key + ':unknown-terminal');
      }
    }
    if (active(life.transit)) requiredEvidence.add('transit-route');
    return {schema: 1, status: issues.length ? 'held' : 'references-resolved-not-accepted', accepted: false,
      stateSha256, catalogSha256, references, issues, requiredEvidence: [...requiredEvidence],
      limitations: 'Read-only ID resolution. Native contours, position/access, owner invites, active tasks, journeys and terminal geometry still need independent evidence. No state is changed.'};
  } catch (error) { return {schema: 1, status: 'held', accepted: false, references, issues: [...issues, error.message], requiredEvidence: [...requiredEvidence]}; }
}
