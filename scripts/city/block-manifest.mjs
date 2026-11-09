import {createHash} from 'node:crypto';
import polygonClipping from 'polygon-clipping';

// Offline accounting only. This does not create geometry, activate a map release,
// grant admission or accept a building. Coordinates remain [longitude, latitude].
export const BLOCK_COMPONENTS = Object.freeze({
  building: Object.freeze(['structure', 'roof', 'facade', 'boundary', 'ground', 'access', 'activity', 'persistence']),
  road: Object.freeze(['road', 'pavement', 'drain', 'crossing', 'transport', 'utilities', 'vegetation', 'ground']),
});
const DISPOSITIONS = new Set(['assigned', 'context', 'excluded']);
const COMPONENT_STATES = new Set(['planned', 'built-estimate', 'review-open']);
const MAX_RECORDS = 10000;
const clone = value => JSON.parse(JSON.stringify(value));
const sha256 = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail = message => {throw Error('Block manifest: ' + message);};

function text(value, label) {
  if (typeof value !== 'string' || !value.trim()) fail(label + ' must be a nonempty string');
  return value;
}
function slug(value, label) {
  if (!/^[a-z0-9][a-z0-9-]{0,95}$/.test(text(value, label))) fail(label + ' must be a lowercase slug');
  return value;
}
function array(value, label) {
  if (!Array.isArray(value) || value.length > MAX_RECORDS) fail(label + ' must be a bounded array');
  return value;
}
function sourceId(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) fail(label + ' must be a positive native/published integer ID');
  return value;
}
function indexed(rows, field, label) {
  const result = new Map();
  for (const row of array(rows, label)) {
    if (!row || typeof row !== 'object') fail(label + ' contains a non-record');
    const id = sourceId(row[field], label + '.' + field);
    if (result.has(id)) fail(label + ' duplicates ID ' + id);
    result.set(id, row);
  }
  return result;
}
function noAcceptanceClaims(value, label) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (child === true && /accept|verif|admission|publicAccess|currentAppearance/i.test(key)) {
      fail(label + ' cannot grant admission or claim verified/accepted conditions (' + key + ')');
    }
    noAcceptanceClaims(child, label + '.' + key);
  }
}
function point(value, label) {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isFinite)
    || Math.abs(value[0]) > 180 || Math.abs(value[1]) > 90) fail(label + ' has invalid WGS84 coordinates');
}
function rings(value, label) {
  for (const ring of array(value, label)) {
    if (!Array.isArray(ring) || ring.length < 4) fail(label + ' contains an invalid ring');
    for (const p of ring) point(p, label);
    if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) fail(label + ' ring is not closed');
  }
  if (!value.length) fail(label + ' has no exterior ring');
}
function blockBounds(value) {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isFinite)) fail('bounds must have four finite numbers');
  const [west, south, east, north] = value;
  point([west, south], 'bounds'); point([east, north], 'bounds');
  if (west >= east || south >= north || east - west > .05 || north - south > .05) {
    fail('bounds must be a nonempty block no wider/taller than 0.05 degrees');
  }
  return [[west, south], [east, south], [east, north], [west, north], [west, south]];
}

// Buildings use positive-area intersection: a rectangle wholly inside a native
// courtyard hole must not accidentally assign the surrounding building.
export function buildingIntersectsBlock(building, bounds) {
  const rectangle = blockBounds(bounds);
  rings(building.rings, 'building ' + building.id);
  return polygonClipping.intersection(building.rings, [rectangle]).length > 0;
}

// Liang–Barsky segment clipping includes endpoints and segments on the boundary.
// Checking vertices or road bounding boxes alone misses/certifies false crossings.
function segmentIntersectsBounds(a, b, bounds) {
  let lower = 0, upper = 1;
  const [west, south, east, north] = bounds, dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - west], [dx, east - a[0]], [-dy, a[1] - south], [dy, north - a[1]]]) {
    if (p === 0) {if (q < 0) return false; continue;}
    const t = q / p;
    if (p < 0) lower = Math.max(lower, t); else upper = Math.min(upper, t);
    if (lower > upper) return false;
  }
  return true;
}
export function roadIntersectsBlock(road, bounds) {
  blockBounds(bounds);
  const coordinates = array(road.coordinates, 'road ' + road.id + ' coordinates');
  if (coordinates.length < 2) fail('road ' + road.id + ' needs at least two native coordinates');
  for (const p of coordinates) point(p, 'road ' + road.id);
  return coordinates.slice(1).some((p, i) => segmentIntersectsBounds(coordinates[i], p, bounds));
}

function date(value, label, {nullable = true} = {}) {
  if (value == null && nullable) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(label + ' must be YYYY-MM-DD or null');
  const parsed = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== value) fail(label + ' is not a calendar date');
  return value;
}
export function nativeReferenceBinding(ref) {
  const binding = ref.native_binding;
  if (binding === undefined) return {status: 'legacy-unreviewed', records: [], note: 'No structured native/component binding; existing estimates still require source review.'};
  if (!binding || typeof binding !== 'object' || !['bound', 'unbound', 'context-only'].includes(binding.status)) fail('invalid native reference binding');
  const note = text(binding.note, 'native binding note');
  const records = array(binding.records, 'native binding records');
  if ((binding.status === 'bound') !== (records.length > 0)) fail('native binding: bound references require records; unbound/context references cannot assign native IDs');
  const seen = new Set();
  const normalized = records.map(record => {
    if (!record || !['building', 'road'].includes(record.type)) fail('native binding requires a typed building/road namespace');
    const id = sourceId(record.sourceId, 'native binding sourceId');
    const key = record.type + ':' + id;
    if (seen.has(key)) fail('duplicate typed native binding ' + key);
    seen.add(key);
    const components = array(record.components, 'native binding components');
    if (!components.length || new Set(components).size !== components.length
      || components.some(kind => !BLOCK_COMPONENTS[record.type].includes(kind))) fail('invalid native binding component scope');
    return {type: record.type, sourceId: id, components: [...components].sort()};
  });
  return {status: binding.status, records: normalized, note};
}

export function validateBuiltReferenceBindings(refs, type, id, kind) {
  let eligible = false;
  for (const ref of refs) {
    const binding = ref.nativeBinding ?? nativeReferenceBinding(ref);
    if (binding.status === 'legacy-unreviewed') {eligible = true; continue;}
    if (binding.status === 'bound') {
      if (!binding.records.some(row => row.type === type && row.sourceId === id && row.components.includes(kind))) {
        fail('reference native/component binding mismatch: ' + ref.id + ' for ' + type + ':' + id + ':' + kind);
      }
      eligible = true;
    }
  }
  if (!eligible) fail('built-estimate cannot rely only on unbound/context-only references: ' + type + ':' + id + ':' + kind);
}

function referenceRecord(ref, reviewDate) {
  const id = text(ref.id, 'reference id');
  const url = text(ref.source_url, id + '.source_url');
  let parsed;
  try {parsed = new URL(url);} catch {fail(id + ' has an invalid source URL');}
  if (!['http:', 'https:'].includes(parsed.protocol)) fail(id + ' source must use HTTP(S)');
  const capturedOn = date(ref.captured_on, id + '.captured_on');
  const publishedOn = date(ref.published_on, id + '.published_on');
  const uploadedOn = date(ref.uploaded_on, id + '.uploaded_on');
  const checkedOn = date(ref.checked_on, id + '.checked_on', {nullable: false});
  const month = ref.captured_month ?? null;
  if (month !== null && (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))) fail(id + '.captured_month is invalid');
  if (capturedOn && month && !capturedOn.startsWith(month)) fail(id + ' capture month conflicts with capture date');
  for (const [key, value] of Object.entries({capturedOn, publishedOn, uploadedOn, checkedOn})) {
    if (value && value > reviewDate) fail(id + '.' + key + ' is after the block review date');
  }
  if (month && month > reviewDate.slice(0, 7)) fail(id + ' capture month is in the future');
  const captureStart = capturedOn || (month ? month + '-01' : null);
  const ageDays = captureStart ? (Date.parse(reviewDate) - Date.parse(captureStart)) / 86400000 : null;
  return {
    id, sourceUrl: url, credit: text(ref.credit, id + '.credit'), rights: text(ref.license, id + '.license'),
    capturedOn, capturedMonth: month, publishedOn, uploadedOn, reviewedOn: checkedOn,
    captureCurrency: ageDays === null ? 'capture-date-unknown' : ageDays <= 365 ? 'recent-capture-context' : 'historical-context',
    // Currency is an evidence lead, never architectural or current-site approval.
    currentAppearanceAccepted: false, sourcePixelsLicensedForRuntime: false,
    nativeBinding: nativeReferenceBinding(ref),
    note: ref.notes || ref.review || null,
  };
}

function inventoryRows(rows, native, intersects, label) {
  const selected = indexed(rows, 'sourceId', label);
  for (const [id, row] of selected) {
    const feature = native.get(id);
    if (!feature) fail(label + ' references unknown native ID ' + id);
    if (!DISPOSITIONS.has(row.disposition)) fail(label + ' has unsupported disposition for ' + id);
    if (row.disposition !== 'assigned') text(row.reason, label + ' disposition reason ' + id);
    if (!intersects(feature) && row.disposition !== 'context') fail(label + ' outside geometry must be explicit context: ' + id);
  }
  for (const [id, feature] of native) if (intersects(feature) && !selected.has(id)) fail(label + ' omits intersecting native ID ' + id);
  return selected;
}

/** Compile a bounded construction manifest without mutating any inputs.
 * Ledger geometry hashes are authoritative native witnesses; original contours,
 * holes, labels and area-ID lineage are copied, never regenerated or simplified.
 */
export function compileBlock(manifest, {buildings, roads, ledger, references, reviewDate} = {}) {
  if (!manifest || manifest.schemaVersion !== 1) fail('unsupported schemaVersion');
  noAcceptanceClaims(manifest, 'manifest');
  const id = slug(manifest.id, 'id');
  const areaId = text(manifest.areaId, 'areaId'), parentBatch = text(manifest.parentBatch, 'parentBatch');
  date(reviewDate, 'reviewDate', {nullable: false}); blockBounds(manifest.bounds);
  const nativeBuildings = indexed(buildings, 'id', 'buildings'), nativeRoads = indexed(roads, 'id', 'roads');
  const buildingLedger = indexed(Array.isArray(ledger) ? ledger : ledger?.buildings, 'sourceId', 'building ledger');
  const roadLedger = indexed(Array.isArray(ledger) ? [] : ledger?.roads || [], 'sourceId', 'road ledger');
  const refs = new Map();
  for (const ref of array(Array.isArray(references) ? references : references?.references, 'references')) {
    if (refs.has(ref.id)) fail('duplicate reference ' + ref.id);
    refs.set(ref.id, ref);
  }
  const selectedBuildings = inventoryRows(manifest.inventory?.buildings, nativeBuildings,
    b => buildingIntersectsBlock(b, manifest.bounds), 'building inventory');
  const selectedRoads = inventoryRows(manifest.inventory?.roads, nativeRoads,
    r => roadIntersectsBlock(r, manifest.bounds), 'road inventory');
  const properties = indexed(manifest.properties || [], 'sourceId', 'properties');
  const streets = indexed(manifest.streets || [], 'sourceId', 'streets');
  const usedReferences = new Map(), workQueue = [], compiled = {buildings: [], roads: []};
  function referenceIds(value, label) {
    const ids = array(value || [], label);
    if (new Set(ids).size !== ids.length) fail(label + ' has duplicate reference IDs');
    for (const refId of ids) {
      if (!refs.has(refId)) fail(label + ' references missing source ' + refId);
      if (!usedReferences.has(refId)) usedReferences.set(refId, referenceRecord(refs.get(refId), reviewDate));
    }
    return ids.slice().sort();
  }
  function queue(type, sourceId, component, reason) {
    workQueue.push({id: `${type}:${sourceId}:${component}:${reason}`, type, sourceId, component, reason});
  }
  function work(type, sourceId, input) {
    if (!input) fail('assigned ' + type + ' ' + sourceId + ' lacks a work record');
    const parentRefs = referenceIds(input.referenceIds, type + ' ' + sourceId);
    const componentMap = new Map();
    for (const component of array(input.components || [], type + ' components')) {
      const kind = slug(component.kind, 'component kind');
      if (componentMap.has(kind)) fail('duplicate component ' + type + ':' + sourceId + ':' + kind);
      if (!COMPONENT_STATES.has(component.status)) fail('unsupported component status ' + component.status);
      const boundRefs = referenceIds(component.referenceIds ?? parentRefs, kind + ' references');
      if (component.status === 'built-estimate') {
        text(component.note, kind + ' built estimate note');
        if (!boundRefs.length) fail('built-estimate requires a bound reference: ' + type + ':' + sourceId + ':' + kind);
        validateBuiltReferenceBindings(boundRefs.map(id => usedReferences.get(id)), type, sourceId, kind);
      }
      componentMap.set(kind, {kind, status: component.status, referenceIds: boundRefs, note: component.note || null});
    }
    for (const kind of BLOCK_COMPONENTS[type]) if (!componentMap.has(kind)) {
      componentMap.set(kind, {kind, status: 'planned', referenceIds: [], note: 'Not yet recorded for this native feature.'});
    }
    const components = [...componentMap.values()].sort((a, b) => a.kind.localeCompare(b.kind, 'en'));
    for (const component of components) {
      queue(type, sourceId, component.kind, component.status === 'planned' ? 'construction-or-reference-needed' : 'component-review-open');
      if (!component.referenceIds.some(refId => usedReferences.get(refId).captureCurrency === 'recent-capture-context')) {
        queue(type, sourceId, component.kind, 'current-capture-needed');
      }
    }
    return {referenceIds: parentRefs, components, wholeFeatureAccepted: false};
  }
  for (const [type, selection, native, tasks] of [
    ['building', selectedBuildings, nativeBuildings, properties], ['road', selectedRoads, nativeRoads, streets],
  ]) {
    for (const sourceId of tasks.keys()) if (selection.get(sourceId)?.disposition !== 'assigned') fail(type + ' work must belong to an assigned ID ' + sourceId);
    for (const [sourceId, disposition] of [...selection].sort((a, b) => a[0] - b[0])) {
      const source = native.get(sourceId), witness = (type === 'building' ? buildingLedger : roadLedger).get(sourceId);
      if (!witness) fail('missing ' + type + ' ledger witness ' + sourceId);
      const geometry = type === 'building' ? {type: 'Polygon', coordinates: source.rings} : source.coordinates;
      if (witness.geometrySha256 !== sha256(geometry)) fail(type + ' geometry differs from ledger witness ' + sourceId);
      if (type === 'building') text(witness.ownerId, 'building owner ' + sourceId);
      const entry = {
        sourceId, disposition: disposition.disposition, reason: disposition.reason || null,
        intersectsBlock: type === 'building' ? buildingIntersectsBlock(source, manifest.bounds) : roadIntersectsBlock(source, manifest.bounds),
        native: type === 'building' ? {
          osmType: sourceId % 2 ? 'relation' : 'way', osmId: Math.floor(sourceId / 2),
          name: witness.sourceName || '', rings: clone(source.rings), geometrySha256: witness.geometrySha256,
          sourceHeightMetres: witness.sourceHeightMetres ?? null,
        } : {
          osmType: 'way', osmId: sourceId, name: source.name || '', coordinates: clone(source.coordinates),
          geometrySha256: witness.geometrySha256, class: source.class || null, surface: source.surface || 'unknown',
          oneway: source.oneway ?? null, structure: source.structure || null, layer: source.layer ?? null,
        },
        ownerId: type === 'building' ? witness.ownerId : null,
        work: disposition.disposition === 'assigned' ? work(type, sourceId, tasks.get(sourceId)) : null,
      };
      if (type === 'building') entry.existingModel = {
        family: source.family || null, wallHeightMetres: source.wallHeight ?? null, roofRiseMetres: source.roofRise ?? null,
        roof: source.roof || null, constructionStatus: witness.constructionStatus || 'unreviewed',
      };
      compiled[type === 'building' ? 'buildings' : 'roads'].push(entry);
    }
  }
  workQueue.sort((a, b) => a.type.localeCompare(b.type, 'en') || a.sourceId - b.sourceId
    || a.component.localeCompare(b.component, 'en') || a.reason.localeCompare(b.reason, 'en'));
  const counts = {};
  for (const [key, entries] of Object.entries(compiled)) {
    counts[key] = Object.fromEntries(['assigned', 'context', 'excluded'].map(disposition => [disposition, entries.filter(e => e.disposition === disposition).length]));
  }
  counts.pendingWorkItems = workQueue.length;
  return {
    schemaVersion: 1, id, areaId, parentBatch, bounds: clone(manifest.bounds), reviewedOn: reviewDate,
    status: 'compiled-construction-accounting-not-runtime-or-acceptance',
    geometryScope: 'Positive-area native building intersection and exact road-segment intersection; full source geometry retained.',
    counts, inventory: compiled, references: [...usedReferences.values()].sort((a, b) => a.id.localeCompare(b.id, 'en')), workQueue,
    acceptance: {wholeBlockAccepted: false, wholeTownAccepted: false, currentAppearanceAccepted: false, completionPercent: null},
    limitations: [
      'This block rectangle is a production scope, not a legal locality boundary or exhaustive real-world address census.',
      'Native map records, authored estimates, recent capture dates and compiled work are not accepted replicas.',
      'Unmapped properties, missing surfaces, hidden elevations, current tenants and public/private access require evidence.',
      'No runtime geometry, map/terrain activation, saved-life mutation or admission is produced by this compiler.',
    ],
  };
}
