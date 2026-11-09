import {createHash} from 'node:crypto';
import polygonClipping from 'polygon-clipping';
import {bounds as geometryBounds} from './geometry.mjs';
import {roadIntersectsBlock, BLOCK_COMPONENTS, nativeReferenceBinding, validateBuiltReferenceBindings} from './block-manifest.mjs';

// Construction preparation only; no imports from the game frame loop.
export const geometryHash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const positiveId = value => Number.isSafeInteger(value) && value > 0;

export function intersectsFrontage(geometry, bounds) {
  const b = geometryBounds(geometry.coordinates);
  if (!b.every(Number.isFinite)) throw Error('Non-finite source geometry');
  if (b[2] < bounds[0] || b[0] > bounds[2] || b[3] < bounds[1] || b[1] > bounds[3]) return false;
  const [w, s, e, n] = bounds;
  if (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    return polygonClipping.intersection(polygons, [[[[w, s], [e, s], [e, n], [w, n], [w, s]]]]).length > 0;
  }
  if (geometry.type === 'LineString' || geometry.type === 'MultiLineString') {
    const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
    return lines.some(coordinates => roadIntersectsBlock({id: 1, coordinates}, bounds));
  }
  throw Error('Unsupported native geometry: ' + geometry.type);
}

export class FrontageSurvey {
  constructor({bounds, owners = {}, roadOwners = {}, pilot, civicBuildings = [], civicRoads = [], references = [], separateAuthored = []}) {
    if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)
      || bounds[0] >= bounds[2] || bounds[1] >= bounds[3] || bounds[2] - bounds[0] > .01 || bounds[3] - bounds[1] > .01) throw Error('Explicit bounded construction envelope required');
    this.bounds = [...bounds];
    this.rows = new Map(); this.owners = owners; this.roadOwners = roadOwners; this.counts = {building: 0, road: 0};
    this.separateAuthored = new Map();
    for (const record of separateAuthored) {
      const type = record.type || 'building', key = type + ':' + record.sourceId;
      if (!['building', 'road'].includes(type) || !positiveId(record.sourceId)) throw Error('Typed separate authored identity required');
      if (this.separateAuthored.has(key)) throw Error('Duplicate separate authored identity');
      this.separateAuthored.set(key, clone(record));
    }
    this.pilot = new Map(); this.models = new Map(); this.references = new Set(references.map(r => r.id));
    this.referenceRecords = new Map(references.map(ref => [ref.id, {...ref, nativeBinding: nativeReferenceBinding(ref)}]));
    for (const [layer, plural] of [['building', 'buildings'], ['road', 'roads']]) {
      for (const row of pilot?.inventory?.[plural] || []) {
        const key = layer + ':' + row.sourceId;
        if (this.pilot.has(key)) throw Error('Duplicate pilot identity');
        this.pilot.set(key, clone(row));
      }
    }
    for (const row of civicBuildings) this.models.set('building:' + row.id, {row, geometry: {type: 'Polygon', coordinates: row.rings}});
    for (const row of civicRoads) this.models.set('road:' + row.id, {row, geometry: {type: 'LineString', coordinates: row.coordinates}});
  }

  add(layer, feature, sourceFile) {
    if (!['building', 'road'].includes(layer) || !positiveId(feature.id)) throw Error('Typed positive source identity required');
    this.counts[layer]++;
    if (!intersectsFrontage(feature.geometry, this.bounds)) return;
    if (layer === 'building' && !['Polygon', 'MultiPolygon'].includes(feature.geometry.type)
      || layer === 'road' && !['LineString', 'MultiLineString'].includes(feature.geometry.type)) throw Error('Source layer/geometry mismatch');
    const key = layer + ':' + feature.id;
    let row = this.rows.get(key);
    if (!row) {
      const model = this.models.get(key), prior = this.pilot.get(key);
      const sourceRefs = [...new Set([...(model?.row.referenceIds || []), ...(prior?.work?.referenceIds || [])])].sort();
      for (const id of sourceRefs) if (!this.references.has(id)) throw Error('Unknown bound reference: ' + id);
      row = {
        key, layer, sourceId: feature.id,
        osmType: layer === 'road' || feature.id % 2 === 0 ? 'way' : 'relation',
        osmId: layer === 'road' ? feature.id : Math.floor(feature.id / 2),
        fragments: [], sourceRecordCount: 0, ownerIds: [...((layer === 'building' ? this.owners : this.roadOwners)[feature.id] || [])].sort(),
        existingPilot: prior || null,
        civicContext: model ? {present: true, geometryHash: geometryHash(model.geometry), family: model.row.family || null,
          dimensionsEstimated: model.row.dimensionsEstimated ?? null, sourceReferenceIds: sourceRefs} : {present: false, sourceReferenceIds: sourceRefs},
        constructionStatus: prior ? 'existing-pilot-work-retained' : 'source-reconciled-review-plan',
        components: prior ? [] : BLOCK_COMPONENTS[layer].map(kind => ({kind, status: 'planned', referenceIds: [],
          note: 'Whole native property/route needs component-specific image, access and connected construction review; existing massing/ownership is not acceptance.'})),
        currentAppearanceAccepted: false, wholePropertyAccepted: false, publicAdmissionGranted: false,
      };
      const separate = this.separateAuthored.get(key);
      if (separate) {
        if (prior) throw Error('Separate authored work must not replace existing pilot work');
        if (geometryHash(feature.geometry) !== separate.geometrySha256) throw Error('Separate authored native geometry mismatch');
        if (!row.ownerIds.includes(separate.ownerId)) throw Error('Separate authored owner mismatch');
        for (const c of separate.components) {
          if (!BLOCK_COMPONENTS[layer].includes(c.kind) || !['planned', 'review-open', 'built-estimate'].includes(c.status)) throw Error('Invalid separate component');
          for (const id of c.referenceIds) if (!this.references.has(id)) throw Error('Unregistered separate reference');
          if (c.status === 'built-estimate') validateBuiltReferenceBindings(c.referenceIds.map(id => this.referenceRecords.get(id)), layer, feature.id, c.kind);
        }
        row.separateAuthoredWork = separate;
        row.components = row.components.map(c => separate.components.find(item => item.kind === c.kind) || c);
        row.constructionStatus = 'separate-authored-estimate-partial';
      }
      this.rows.set(key, row);
    }
    row.sourceRecordCount++;
    const hash = geometryHash(feature.geometry), propertiesHash = geometryHash(feature.properties);
    let fragment = row.fragments.find(part => part.geometrySha256 === hash && part.propertiesSha256 === propertiesHash);
    if (!fragment) {
      fragment = {geometry: clone(feature.geometry), geometrySha256: hash,
        sourceProperties: clone(feature.properties), propertiesSha256: propertiesHash, sourceFiles: [], records: 0};
      row.fragments.push(fragment);
    }
    fragment.records++;
    if (!fragment.sourceFiles.includes(sourceFile)) fragment.sourceFiles.push(sourceFile);
  }

  finish() {
    const records = [...this.rows.values()].sort((a, b) => a.layer.localeCompare(b.layer) || a.sourceId - b.sourceId);
    const missingPilot = [...this.pilot.keys()].filter(key => !this.rows.has(key));
    if (missingPilot.length) throw Error('Connected envelope omitted pilot identities: ' + missingPilot.join(','));
    for (const row of records) {
      row.fragments.sort((a, b) => a.geometrySha256.localeCompare(b.geometrySha256) || a.propertiesSha256.localeCompare(b.propertiesSha256));
      for (const part of row.fragments) part.sourceFiles.sort();
      if (row.civicContext.present) row.civicContext.sourceGeometryMatches = row.fragments.some(part => part.geometrySha256 === row.civicContext.geometryHash);
      row.coverage = row.civicContext.present ? 'existing-civic-context-not-accepted'
        : row.ownerIds.length ? 'existing-owner-outside-civic-context-review'
          : 'native-source-without-authored-civic-context';
    }
    return {
      schemaVersion: 1, id: 'osu-civic-finance-adjoining', areaId: 'AREA-0fdc669012ca', parentBatch: 'OSU-01',
      status: 'source-reconciled-connected-construction-plan-not-runtime', bounds: this.bounds,
      scope: 'Exact intersections of whole released native building/road geometry with the four-cell review envelope, including outside-centre and courtyard-hole cases; not a legal Osu boundary or complete address census.',
      counts: {
        buildings: records.filter(r => r.layer === 'building').length,
        roads: records.filter(r => r.layer === 'road').length,
        existingPilotLinks: records.filter(r => r.existingPilot).length,
        existingCivicContext: records.filter(r => r.civicContext.present).length,
        outsideAuthoredCivicContext: records.filter(r => !r.civicContext.present).length,
        civicGeometryMismatches: records.filter(r => r.civicContext.present && !r.civicContext.sourceGeometryMatches).map(r => r.key),
        declaredOutsidePilotComponentSlots: records.reduce((n, r) => n + r.components.length, 0),
        plannedNewReviewComponents: records.reduce((n, r) => n + r.components.filter(c => c.status === 'planned').length, 0),
        separateAuthoredEstimateProperties: records.filter(r => r.layer === 'building' && r.separateAuthoredWork).length,
        separateAuthoredEstimateRoads: records.filter(r => r.layer === 'road' && r.separateAuthoredWork).length,
      },
      records, sourceRecordsScanned: this.counts,
      acceptance: {runtimeGeometryChanged: false, ownershipChanged: false, mapActivated: false,
        currentAppearanceAccepted: false, fullBlockAccepted: false, fullTownAccepted: false, completionPercent: null},
      gaps: [
        'Source counts, named institutions, authored context and declared components are not accepted reconstruction or current occupancy.',
        'Properties absent from civic context may still appear as generic map buildings; this audit does not claim they are absent from every game view.',
        'Current capture dates, hidden facades/roofs, pavement/soil/grass extents, drains, utilities, access, daily life and connected visits/persistence remain open.',
        'Original geometry and all fragments are retained; the review rectangle does not clip away crossing parcels/routes or change their ownership.',
        'Existing pilot dispositions and component work are retained separately, not reset to planned or silently counted complete.',
      ],
    };
  }
}
