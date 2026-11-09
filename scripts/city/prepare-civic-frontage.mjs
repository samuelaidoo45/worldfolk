import {bindStarletsEnsemble} from './starlets-ensemble-ledger.mjs';
import {LIBERIA_COVER} from '../../public/game/liberia-kerb-cover-data.js';
import {LIBERIA_TREE} from '../../public/game/liberia-verge-tree-data.js';
import {LIBERIA_ROAD_SECTION} from '../../public/game/liberia-road-section-data.js';
import {LIBERIA_WAVE} from '../../public/game/liberia-wave-data.js';
import {WEST_NORTH_SITES} from '../../public/game/trade-west-north-data.js';
import {STARLETS_L_ANNEX} from '../../public/game/starlets-l-annex-data.js';
import {TRADE_GREY_GUARDHOUSE_PREPARED as GREY_HELD} from '../../public/game/trade-grey-guardhouse-prepared-data.js';
import {TRADE_RED_GATE} from '../../public/game/trade-red-gate-data.js';
import {TRADE_WEST_SITES} from '../../public/game/trade-west-properties-data.js';
import {TRADE_ROW_SITES} from '../../public/game/trade-drive-rows-data.js';
import {TRADE_ANNEX} from '../../public/game/trade-drive-small-annex-data.js';
import {STARLETS_ROAD_PRESENTATION} from '../../public/game/starlets-road-presentation-data.js';
import {STARLETS_SOUTH,STARLETS_SOUTH_BUILDINGS} from '../../public/game/starlets-south-data.js';
import {MINISTRIES_COURTYARD} from '../../public/game/ministries-courtyard-data.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {FrontageSurvey} from './civic-frontage-survey.mjs';
import {unproject} from './geometry.mjs';
import {withProductionLease} from './block-runner.mjs';
import {CIVIC_BUILDINGS, CIVIC_ROADS} from '../../public/game/independence-neighbourhood-map.js';
import {CITY_LANDMARKS} from '../../public/game/city-landmarks.js';
import {LANDS_FRONTAGE,LANDS_REAR_RINGS} from '../../public/game/lands-frontage-data.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const command = process.argv[2];
if (!['prepare', 'verify'].includes(command) || process.argv.length !== 3) throw Error('Use node scripts/city/prepare-civic-frontage.mjs prepare|verify');
const outputFiles = ['osu-civic-frontage-survey.json', 'osu-civic-frontage-work.csv', 'osu-civic-frontage-native.svg'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = file => fs.readFile(path.join(root, file));
const json = async file => JSON.parse(await read(file));

function sourceMapSvg(report) {
  const [w, s, e, n] = report.bounds, p = point => [(point[0] - w) / (e - w) * 640, (n - point[1]) / (n - s) * 640];
  const line = points => points.map((point, i) => (i ? 'L' : 'M') + p(point).map(v => v.toFixed(3)).join(',')).join(' ');
  const parts = [];
  for (const row of report.records) for (const fragment of row.fragments) {
    const g = fragment.geometry;
    if (row.layer === 'road') {
      for (const points of g.type === 'LineString' ? [g.coordinates] : g.coordinates) parts.push(`<path d="${line(points)}" fill="none" stroke="#8a989b" stroke-width="1.4"/>`);
    } else {
      const polygons = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      const fill = row.existingPilot ? '#b77930' : row.civicContext.present ? '#6d9794' : '#c86666';
      for (const polygon of polygons) parts.push(`<path d="${polygon.map(ring => line(ring) + 'Z').join(' ')}" fill="${fill}" fill-rule="evenodd" stroke="#233d3c" stroke-width=".6"><title>${row.key}</title></path>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -55 660 735" role="img" aria-labelledby="title desc"><title id="title">Civic native construction survey, not a game screenshot</title><desc id="desc">Brown: existing Finance pilot. Teal: existing civic context. Red: other released native records; presence in generic game views is not assessed. OSM contributors / ODbL. Not current image evidence or accepted construction.</desc><rect x="-10" y="-55" width="660" height="735" fill="#f6f2e9"/><text x="0" y="-32" font-family="sans-serif" font-size="13">Native civic survey · north up · not a game screenshot</text><svg x="0" y="0" width="640" height="640" viewBox="0 0 640 640">${parts.join('')}</svg><rect x="0" y="0" width="640" height="640" fill="none" stroke="#233d3c"/><text x="0" y="658" font-family="sans-serif" font-size="10">Brown: Finance pilot · teal: civic context · red: other native records</text><text x="0" y="674" font-family="sans-serif" font-size="10">OSM contributors / ODbL · scope rectangle is not an Osu legal boundary</text></svg>\n`;
}

async function prepare(output) {
  const scope = await json('docs/realism/areas/osu.scope.json');
  const bounds = [...unproject([87 * 256, 64 * 256]), ...unproject([89 * 256, 66 * 256])];
  assert.deepEqual(scope.nextCivicCellIds, ['87_64', '88_64', '87_65', '88_65'], 'Review cells changed; revise the trusted connected-envelope recipe');
  const owners = {};
  for (const site of CITY_LANDMARKS) for (const id of site.sourceIds || (site.sourceId === undefined ? [] : [site.sourceId])) (owners[id] ||= []).push(site.id);
  for (const list of Object.values(owners)) list.sort();
  assert.deepEqual(owners, await json(scope.ownershipFile), 'Existing source ownership changed; explicit review required');
  const refs = await json('docs/realism/reference-images.json');
  const separateAuthored = [{sourceId:LANDS_FRONTAGE.sourceId,ownerId:LANDS_FRONTAGE.id,
    geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:LANDS_FRONTAGE.rings}))),
    currentAppearanceAccepted:false,wholePropertyAccepted:false,
    components:[
      {kind:'structure',status:'built-estimate',referenceIds:[LANDS_FRONTAGE.frontageReferenceId],note:'Native footprint retained; two-storey8.4m height and massing are historical estimates, hidden sides neutral.'},
      {kind:'facade',status:'built-estimate',referenceIds:[LANDS_FRONTAGE.frontageReferenceId],note:'Aug2024 south-facing pale screen bays and central entrance frame; repeated counts/dimensions estimated. Current tenant and condition unverified.'},
      {kind:'boundary',status:'built-estimate',referenceIds:[LANDS_FRONTAGE.frontageReferenceId],note:'Selected22mwestern fence estimate only; six pale posts, low plinth and permeable pickets. Native building/road conflicts checked, dimensions/line estimated, no complete perimeter or access claim.'},
      {kind:'ground',status:'built-estimate',referenceIds:[LANDS_FRONTAGE.frontageReferenceId],note:'Selected public-side concrete walk only: 22m by estimated2.4m, shared shallow4cm surface. Historical2024 view; position/width/rise estimated, no complete sidewalk, tree/soil/drain fill or private admission.'},
      {kind:'roof',status:'review-open',referenceIds:[LANDS_FRONTAGE.frontageReferenceId],note:'Estimated neutral flat closure, not source-confirmed roof assembly or walkable floor.'},
      {kind:'access',status:'review-open',referenceIds:[LANDS_FRONTAGE.frontageReferenceId],note:'Solid native exterior collider; no private entry or public admission invented. Boundary/pavement/drain extents remain unverified.'},
    ]},{sourceId:413669996,ownerId:LANDS_FRONTAGE.id,geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:LANDS_REAR_RINGS}))),currentAppearanceAccepted:false,wholePropertyAccepted:false,components:[
      {kind:'structure',status:'review-open',referenceIds:[],note:'Northern plate retains neutral4.5mlegacy map-height context; visible projecting portal belongs to the southern plate. No photographed northern facade assigned.'},
      {kind:'roof',status:'review-open',referenceIds:[],note:'Neutral flat map closure only; roof assembly and hidden elevations unverified.'},
    ]}];
  separateAuthored.push({sourceId:MINISTRIES_COURTYARD.sourceId,ownerId:MINISTRIES_COURTYARD.id,
    geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:MINISTRIES_COURTYARD.rings}))),currentAppearanceAccepted:false,wholePropertyAccepted:false,components:[
      {kind:'structure',status:'built-estimate',referenceIds:MINISTRIES_COURTYARD.referenceIds,note:'Exact released outer ring/courtyard hole; raised timber-coloured hall and six selected western piers from September2024 west-side view. Height/selected support dimensions estimated; hidden structural layout not accepted.'},
      {kind:'facade',status:'built-estimate',referenceIds:[MINISTRIES_COURTYARD.referenceIds[0]],note:'Selected western louvered timber treatment/pale beam and raised piers only; pattern/counts/dimensions illustrative, hidden elevations neutral, no current tenant assigned.'},
      {kind:'boundary',status:'built-estimate',referenceIds:[MINISTRIES_COURTYARD.referenceIds[0]],note:'Selected12m west-side chainlink with original transparent pattern; line/height/span/pole spacing estimated from September2024. Native-road/building margins clear; no complete perimeter/gate/private access claim.'},
      {kind:'ground',status:'review-open',referenceIds:[MINISTRIES_COURTYARD.referenceIds[0]],note:'Candidate roadside pavement retained as whole-piece hold: estimated extent intersects road522486265 width/margin. Do not shift/clip it to fit or widen/change the road; exact pavement/kerb/soil/tree/drain extents remain unverified.'},
      {kind:'activity',status:'built-estimate',referenceIds:[MINISTRIES_COURTYARD.referenceIds[0]],note:'Selected public-side viewing/photo positions outside the fence at existing ground0; static server catalogue identity, no NPC or private room/stair access. Placement historical estimate; actual connected visit and current site review remain open.'},
      {kind:'persistence',status:'review-open',referenceIds:[],note:'Viewing/photo activity IDs use existing authoritative persistent flow; disposable D1/WorldRoom start/restore/stop checks recorded separately. No live saved-life visit or full-property acceptance implied.'},
      {kind:'roof',status:'review-open',referenceIds:MINISTRIES_COURTYARD.referenceIds,note:'Neutral flat closure around native courtyard; hidden pitch/material/assembly not confirmed by dated view.'},
      {kind:'access',status:'review-open',referenceIds:[MINISTRIES_COURTYARD.referenceIds[0]],note:'Physical open understory/pier collision agrees with visible geometry; no stairs, floor navigation, interior activity, private admission or door supplied.'},
    ]});
  separateAuthored.push(...STARLETS_SOUTH_BUILDINGS.map(b=>({sourceId:b.sourceId,ownerId:STARLETS_SOUTH.id,geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:b.rings}))),currentAppearanceAccepted:false,wholePropertyAccepted:false,components:[
    {kind:'structure',status:'built-estimate',referenceIds:b.referenceIds,note:'Exact released whole contour at a low estimated base, with one selected northern upper section. Aug2024 yellow lower/blue-grey upper facade belongs to this same native building; heights/setback/hidden layout estimated, no current tenant/admission.'},
    {kind:'facade',status:'built-estimate',referenceIds:[b.referenceIds[0]],note:'Selected northern yellow lower/dark-bay/pale-casing treatment and recessed blue-grey upper face with narrow glazing strip. Positions/counts/sizes estimated; no source pixels, unseen elevations neutral.'},
    {kind:'roof',status:b.kind==='stepped-roadside-office'?'built-estimate':'review-open',referenceIds:b.kind==='stepped-roadside-office'?[b.referenceIds[0]]:[],note:b.kind==='stepped-roadside-office'?'Selected brown northern sloping strip and two dark dishes with estimated size/tilt/mounts; no provider/live-service claim. Upper/rear roof closures neutral; concealed assembly and pitch unverified.':'Neutral native-contour flat closure; actual hidden roof assembly not confirmed by dated view.'},
    ...['boundary','ground','access','activity','persistence'].map(kind=>({kind,status:'review-open',referenceIds:[],note:kind==='boundary'?'Visible wall candidate is wholly held against road1096884134/class-width margin; no translation/clipping/road edit or complete compound/gate acceptance.':'No ground extent, private entry, public service/interior or connected saved-life acceptance supplied by this historical exterior.'})),
  ]})));
  separateAuthored.push(...WEST_NORTH_SITES.map(site=>({sourceId:site.sourceId,ownerId:site.id,geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:site.rings}))),currentAppearanceAccepted:false,wholePropertyAccepted:false,components:[
    {kind:'structure',status:'built-estimate',referenceIds:site.referenceIds,note:'Complete separate native plate retained; main irregular16-corner outline and western rectangle are not boxes/merged parcels. Eaves/heights estimated; raw2018ways lack height/levels. Hidden faces neutral and no private admission.'},
    {kind:'roof',status:'built-estimate',referenceIds:['trade-west-north-roofs-overhead-unknown'],note:site.roofKind==='hip'?'Selected dark hip silhouette from undated Google map-interior controls. Full native setbacks retained; planes/ridge/pitch/heights provisional. March2025Esri context does not date this Google roof shape.':'Selected pale annex roof from an undated map-interior control. Low flat closure is an estimate; actual pitch/assembly and hidden elevation unverified.'},
    ...['facade','boundary','ground','access','activity','persistence'].map(kind=>({kind,status:'review-open',referenceIds:[],note:'No unseen openings, tenant, compound perimeter, pavement/soil/grass/drain extent, private entry or connected activity/persistence acceptance inferred.'}))]})));
  separateAuthored.push({sourceId:STARLETS_L_ANNEX.sourceId,ownerId:STARLETS_L_ANNEX.id,geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:STARLETS_L_ANNEX.rings}))),currentAppearanceAccepted:false,wholePropertyAccepted:false,components:[
    {kind:'structure',status:'built-estimate',referenceIds:STARLETS_L_ANNEX.referenceIds,note:'Entire native concave L retained, including open recess. Estimated3.2m eaves/4.5m peak, neutral hidden elevations; legacy source height separately retained.'},
    {kind:'roof',status:'built-estimate',referenceIds:STARLETS_L_ANNEX.referenceIds,note:'Red/brown roof mass from11April2025 aerial; hip topology/pitch and eaves remain provisional. Trees/parallax/8.47m source accuracy preclude exact roof assembly/current acceptance.'},
    ...['facade','boundary','ground','access','activity','persistence'].map(kind=>({kind,status:'review-open',referenceIds:[],note:'No current tenant, private doorway/admission, ground extent or connected life inferred from a historical roof view.'}))]});
  separateAuthored.push({sourceId:TRADE_ANNEX.sourceId,ownerId:TRADE_ANNEX.id,
    geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:TRADE_ANNEX.rings}))),currentAppearanceAccepted:false,wholePropertyAccepted:false,
    components:[{kind:'structure',status:'built-estimate',referenceIds:TRADE_ANNEX.referenceIds,note:'Whole native rectangle retained with neutral walls. Eaves3m/peak4.5m are estimates; legacy map height is not a surveyed measurement. No current tenant or admission.'},
      {kind:'roof',status:'built-estimate',referenceIds:TRADE_ANNEX.referenceIds,note:'Brown/red pitched roof from undated overhead with two visible coordinate controls inside the native plate. Hip/ridge topology and pitch estimated; roof vent and concealed assembly not reconstructed.'},
      ...['facade','boundary','ground','access','activity','persistence'].map(kind=>({kind,status:'review-open',referenceIds:[],note:'Hidden facade, boundary/ground extents, private admission and connected life remain unverified. No inferred doorway, compound entry or service is introduced.'}))]});
  separateAuthored.push(...TRADE_ROW_SITES.map(site=>({sourceId:site.sourceId,ownerId:site.id,
    geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:site.rings}))),currentAppearanceAccepted:false,wholePropertyAccepted:false,
    components:[{kind:'structure',status:'built-estimate',referenceIds:site.referenceIds,note:site.kind==='selected-five-storey-office'?'Whole native long row retained. Selected white five-storey massing from September2024 approach/west-end views;16m eaves/17.2m peak estimated, legacy4.5m source attribute retained separately. No current tenant/admission.':'Whole projecting native contour retained at estimated low eaves; no projection removed or courtyard filled. Height and hidden structural layout unverified.'},
      {kind:'roof',status:'built-estimate',referenceIds:[site.referenceIds[0]],note:'Brown/red pitched native-bounded roof sections from undated overhead controls. Ridge/hip shape and selected projection level estimated; hidden assembly and current condition unverified.'},
      {kind:'facade',status:site.kind==='selected-five-storey-office'?'built-estimate':'review-open',referenceIds:site.kind==='selected-five-storey-office'?[site.referenceIds[1]]:[],note:site.kind==='selected-five-storey-office'?'Selected eastern south-face window bands, light flat wall-casing relief and three visible western glazing bands. Counts/spacing/heights estimated; hidden western upper/north elevations neutral. No source pixels, logo/current tenant claim.':'No dated facade assigned to the southern projecting block; hidden walls neutral.'},
      ...['boundary','ground','access','activity','persistence'].map(kind=>({kind,status:'review-open',referenceIds:[],note:'Ground/compound extents, entry/private admission, services and connected life remain unverified. No room, roof floor, doorway or activity is introduced.'}))]})));
  for (const component of separateAuthored.find(r=>r.sourceId===1202583894).components.filter(c=>['structure','roof'].includes(c.kind))) {
    component.referenceIds=[...new Set([...component.referenceIds,'trade-west-carport-overhead-unknown','trade-west-carport-2024'])];
    component.note+=' Selected adjacent western lean-to carport with illustrative angled supports; no new native canopy ID. Undated roof/shadow registration and September2024 dimensions/counts estimated. Open bays use elevated roof collision; no ground fill, floor, private admission or whole parking-complex acceptance.';
  }
  separateAuthored.push(...TRADE_WEST_SITES.map(site=>({sourceId:site.sourceId,ownerId:site.id,
    geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:site.rings}))),currentAppearanceAccepted:false,wholePropertyAccepted:false,
    components:[{kind:'structure',status:'built-estimate',referenceIds:site.referenceIds,note:'Whole distinct native plate retained. Southern three-storey estimate10.2m eaves; other three legacy4.5m contexts remain unmeasured. No native plate shifted/merged or current occupancy/admission inferred.'},
      {kind:'roof',status:'built-estimate',referenceIds:[site.referenceIds[0]],note:'Pale flat roof plate and inward low parapet estimate from6March2025independent aerial;0.46m resolution/8.47m accuracy and parallax are not surveyed/current conditions. Hidden hardware omitted.'},
      {kind:'facade',status:site.sourceId===1275502152?'built-estimate':'review-open',referenceIds:site.sourceId===1275502152?[site.referenceIds[1]]:[],note:site.sourceId===1275502152?'Selected two upper opening rows, pale horizontal bands and red end strip fromSep2024. Counts/dimensions estimated, ground floor and hidden sides neutral.':'No facade borrowed from southern neighbour; neutral source context.'},
      ...['boundary','ground','access','activity','persistence'].map(kind=>({kind,status:'review-open',referenceIds:[],note:'No invented compound perimeter, ground extent, gate/guardhouse, private admission, roof floor, room or service/life acceptance.'}))]})));
  const road = STARLETS_ROAD_PRESENTATION.roads[0];
  const roadOwners = {[road.id]: [STARLETS_ROAD_PRESENTATION.id],[LIBERIA_ROAD_SECTION.road.id]:[LIBERIA_ROAD_SECTION.id]};
  separateAuthored.push({type:'road',sourceId:road.id,ownerId:STARLETS_ROAD_PRESENTATION.id,
    geometrySha256:sha(Buffer.from(JSON.stringify({type:'LineString',coordinates:road.coordinates}))),
    currentAppearanceAccepted:false,wholeRoadAccepted:false,
    components:[{kind:'road',status:'built-estimate',referenceIds:STARLETS_ROAD_PRESENTATION.referenceIds,
      note:'Selected Starlets southern carriageway: exact native line retained, two lanes/one-way/asphalt from pinned raw tags. Existing9m class-default width remains unverified. Unsupported procedural paint/wear held only inside the review envelope; not whole-road or current-condition acceptance.'},
      ...['pavement','drain','crossing','transport','utilities','vegetation','ground'].map(kind=>({kind,status:'review-open',referenceIds:[],
        note:'No physical absence or exact ground/kerb/drain extents established. Unbound procedural extras held only on the selected native span; authored/mapped objects retained. No admission, service or current-condition acceptance.'}))]});
  separateAuthored.push({type:'road',sourceId:LIBERIA_ROAD_SECTION.road.id,ownerId:LIBERIA_ROAD_SECTION.id,geometrySha256:sha(Buffer.from(JSON.stringify({type:'LineString',coordinates:LIBERIA_ROAD_SECTION.road.coordinates}))),currentAppearanceAccepted:false,wholeRoadAccepted:false,components:[{kind:'road',status:'built-estimate',referenceIds:LIBERIA_ROAD_SECTION.referenceIds,note:'Only first-segment fractions0.17–0.70, within both recorded physical-edge polylines: both observed kerb-edge estimates produce an asymmetric5.82–5.96m carriageway. All13 raw native coordinates/two-lane one-way asphalt retained;11m class defaults outside the interval remain estimates, no invented taper. Shared home/2D/3D road surfaces, road warnings, pedestrian intrusion and NPC lane targets use this section. Existing shared ground0; grade/datum unmeasured, no DEM activation.'},...['pavement','drain','crossing','transport','utilities','vegetation','ground'].map(kind=>({kind,status:'review-open',referenceIds:[],note:'Full kerbs, paved/soil extents, planting/drain networks and current operation/condition remain open. No physical absence, private admission or whole-road completion inferred.'}))]});
  const ensemble = bindStarletsEnsemble({binding:await json('docs/realism/starlets-ensemble-ledger-binding.json'),buildings:CIVIC_BUILDINGS,references:refs.references,owners});
  separateAuthored.push(...ensemble.records);
  const survey = new FrontageSurvey({bounds, owners, roadOwners, pilot: await json(scope.pilotFile), civicBuildings: CIVIC_BUILDINGS, civicRoads: CIVIC_ROADS, references: ensemble.references,separateAuthored});
  const inputs = [
    'docs/realism/liberia-facade-candidate-source.json','docs/realism/liberia-facade-candidate-review.json','scripts/city/facade-candidate-review.mjs','scripts/realism/review-liberia-facade.mjs',
    'docs/realism/starlets-ensemble-ledger-binding.json','scripts/city/starlets-ensemble-ledger.mjs','public/game/civic-west-office.js',
    'docs/realism/areas/osu.scope.json', scope.ownershipFile, scope.pilotFile,
    scope.releasedManifest, 'docs/realism/reference-images.json',
    'public/game/independence-neighbourhood-map.js', 'scripts/city/civic-frontage-survey.mjs',
    'public/game/liberia-turn-runtime-data.js','docs/realism/liberia-turn-runtime-review.json','public/game/road-guide-geometry.js','public/game/liberia-turn-runtime.js','public/game/liberia-turn-route.js','public/game/liberia-turn-npc.js','scripts/realism/build-liberia-turn-runtime.mjs','docs/realism/liberia-turn.seed.json','docs/realism/liberia-turn-review.json','scripts/realism/build-liberia-turn.mjs','public/game/reference-road-guide.js','public/game/liberia-turn-prepared-data.js',
    'docs/realism/liberia-incoming-outer-source.json','docs/realism/liberia-incoming-outer-review.json','scripts/realism/build-liberia-incoming-outer.mjs',
    'docs/realism/liberia-road-exclusion.seed.json','docs/realism/liberia-road-exclusion-review.json','scripts/realism/build-liberia-road-exclusion.mjs','public/game/liberia-road-exclusion.js','public/game/liberia-road-exclusion-data.js',
    'docs/realism/liberia-entry-source.json','docs/realism/liberia-entry-review.json','scripts/realism/build-liberia-entry.mjs',
    'docs/realism/liberia-median-outline-source.json','docs/realism/liberia-median-outline-review.json','scripts/realism/build-liberia-median-outline.mjs',
    'docs/realism/liberia-junction-native.json','docs/realism/liberia-junction-controls.seed.json','docs/realism/liberia-junction-controls-review.json','public/game/liberia-junction-controls-data.js','public/game/liberia-junction-controls.js','scripts/realism/build-liberia-junction-controls.mjs','scripts/city/inspect-liberia-junction-native.py',
    'docs/realism/liberia-median-ground-source.json','docs/realism/liberia-median-ground-review.json','scripts/realism/build-liberia-median-ground.mjs',
    'docs/realism/liberia-north-signal-source.json','docs/realism/liberia-north-signal.seed.json','docs/realism/liberia-north-signal-review.json','public/game/liberia-north-signal-prepared-data.js','public/game/liberia-north-signal.js','scripts/realism/build-liberia-north-signal.mjs',
    'docs/realism/liberia-road-section-extent.seed.json','docs/realism/liberia-road-section-extent-review.json','docs/realism/liberia-paving-notch-source.json','docs/realism/liberia-paving-notch-review.json','scripts/realism/build-liberia-paving-notch.mjs',
    'public/game/liberia-road-section-data.js','public/game/local-road-section.js','scripts/realism/build-liberia-road-section.mjs','docs/realism/liberia-verge-tree-source.json','docs/realism/liberia-road-plan-source.json','scripts/city/plan-road-review.mjs','docs/realism/liberia-approach-source.json','docs/realism/liberia-approach-review.json','scripts/city/panorama-ground.mjs','scripts/realism/build-liberia-approach-review.mjs',
    'public/game/liberia-kerb-cover-data.js','public/game/liberia-kerb-cover.js','docs/realism/liberia-kerb-cover-perimeter-source.json','docs/realism/liberia-kerb-cover-perimeter-review.json','scripts/realism/build-liberia-cover.mjs',
    'docs/realism/liberia-kerb-cover-source.json','docs/realism/liberia-kerb-cover-review.json','scripts/realism/build-liberia-kerb-cover.mjs',
    'public/game/liberia-verge-tree-data.js','public/game/liberia-verge-tree.js','docs/realism/liberia-verge-tree.seed.json','docs/realism/liberia-verge-tree-source.json','scripts/realism/build-liberia-verge-tree.mjs',
    'public/game/liberia-wave-data.js','public/game/liberia-wave.js','docs/realism/liberia-wave.seed.json','docs/realism/liberia-wave-source.json','docs/realism/liberia-wave-native.json','scripts/realism/build-liberia-wave.mjs',
    'public/game/trade-west-north-data.js','public/game/trade-west-north.js','docs/realism/trade-west-north.seed.json','docs/realism/trade-west-north-source.json','scripts/realism/build-trade-west-north.mjs',
    'docs/realism/starlets-service-source.json','docs/realism/starlets-service-native-review.json','scripts/city/aerial-plan-review.mjs','scripts/city/audit-starlets-service.mjs',
    'public/game/starlets-l-annex-data.js','public/game/starlets-l-annex.js','docs/realism/starlets-l-annex.seed.json','docs/realism/starlets-l-annex-source.json','scripts/realism/build-starlets-l-annex.mjs',
    'public/game/trade-grey-guardhouse-prepared-data.js','docs/realism/trade-grey-guardhouse-source.json','docs/realism/trade-grey-guardhouse-native-review.json','docs/realism/trade-grey-frontage-roads.json',
    'public/game/trade-red-gate-data.js','public/game/trade-red-gate.js','docs/realism/trade-red-gate.seed.json','docs/realism/trade-red-gate-source.json','scripts/realism/build-trade-red-gate.mjs','scripts/city/panorama-sightlines.mjs',
    'public/game/trade-west-properties-data.js', 'public/game/trade-west-properties.js', 'docs/realism/trade-west-properties.seed.json', 'docs/realism/trade-west-properties-source.json', 'scripts/realism/build-trade-west-properties.mjs',
    'public/game/trade-west-carport-data.js', 'public/game/trade-west-carport-layout.js', 'public/game/trade-west-carport.js', 'docs/realism/trade-west-carport.seed.json', 'docs/realism/trade-west-carport-source.json', 'scripts/realism/build-trade-west-carport.mjs',
    'public/game/trade-drive-rows-data.js', 'public/game/trade-drive-rows.js', 'docs/realism/trade-drive-rows.seed.json', 'docs/realism/trade-drive-rows-source.json', 'scripts/realism/build-trade-drive-rows.mjs',
    'public/game/trade-drive-small-annex-data.js', 'public/game/trade-drive-small-annex.js', 'docs/realism/trade-drive-small-annex.seed.json', 'docs/realism/trade-drive-small-annex-source.json', 'scripts/realism/build-trade-drive-small-annex.mjs',
    'public/game/starlets-road-presentation-data.js', 'public/game/road-presentation.js', 'public/game/road-cache.js',
    'docs/realism/starlets-road-presentation.seed.json', 'docs/realism/starlets-road-access-review.json', 'scripts/realism/build-starlets-road-presentation.mjs',
    'public/game/starlets-south-data.js', 'public/game/starlets-south.js', 'public/game/indexed-static-geometry.js',
    'public/game/ministries-courtyard-data.js', 'public/game/ministries-courtyard.js', 'public/game/ministries-roadside.js', 'public/game/ministries-visit-data.js',
    'public/game/lands-frontage-data.js', 'public/game/lands-frontage.js', 'public/game/lands-boundary.js',
    'scripts/city/prepare-civic-frontage.mjs', 'scripts/city/block-manifest.mjs', 'scripts/city/geometry.mjs',
    ...scope.releasedFiles.filter(file => /source-(building|road)-/.test(file)),
  ];
  const inputSha256 = {};
  for (const file of inputs) {
    const bytes = await read(file); inputSha256[file] = sha(bytes);
    if (scope.inputSha256[file]) assert.equal(inputSha256[file], scope.inputSha256[file], 'Pinned native source changed: ' + file);
    const layer = file.match(/source-(building|road)-/)?.[1];
    if (layer) for (const feature of JSON.parse(gunzipSync(bytes)).features) survey.add(layer, feature, file);
  }
  const report = survey.finish();
  assert.deepEqual(report.counts.civicGeometryMismatches, [], 'Current civic geometry differs from the complete released source');
  const manifest = await json(scope.releasedManifest);
  for (const layer of ['building', 'road']) assert.equal(report.sourceRecordsScanned[layer], manifest.layers[layer]);
  for (const [file, hash] of Object.entries(inputSha256)) assert.equal(sha(await read(file)), hash, 'Source changed during preparation: ' + file);
  report.reviewed = '2026-11-04'; report.inputSha256 = inputSha256;
  report.candidateSourceReviewHolds=[{type:'building',sourceId:1202583866,osmType:'way',osmId:601291933,report:'docs/realism/starlets-service-native-review.json',status:'roof-native-plan-correspondence-unresolved',runtimeChanged:false,nativeOwnershipAdded:false,countsAsCompletedProperty:false,currentAppearanceAccepted:false,note:'Full red-roof envelope and unshifted native thin north projection/notches differ. Approximate pixel comparison is diagnostic only; no footprint revision, roof activation, measured height, current tenant or public admission inferred.'}];
  report.candidateSourceReviewHolds.push({type:'building',sourceId:1275502118,osmType:'way',osmId:637751059,source:'docs/realism/trade-west-north-source.json',status:'roof-identification-open-under-canopy',runtimeChanged:false,nativeOwnershipAdded:false,countsAsCompletedProperty:false,currentAppearanceAccepted:false,note:'The ambiguous pale line is not an accepted roof interior. Native context remains unowned; no inferred demolition, field, height, roof assembly or admission.'});
  report.nonNativePreparedComponents=[{id:GREY_HELD.id,status:'held-wholly-road-conflict',sourceIds:[],nativeBuildingId:null,runtimeActivated:false,countsAsNativeProperty:false,conflicts:GREY_HELD.safety.conflicts,referenceIds:GREY_HELD.referenceIds,note:'Complete booth/canopy remain prepared only; untagged road width is not permission to narrow/shift it. Hidden fourth corner and dimensions estimated. No live collider, ground, gate or admission.'}];
  report.nonNativePreparedComponents.push({id:'osu-liberia-notched-facade-candidate',kind:'native-facade-correspondence-review',source:'docs/realism/liberia-facade-candidate-source.json',report:'docs/realism/liberia-facade-candidate-review.json',sourceIds:[],nativeBuildingContextId:1275502116,status:'candidate-window-bindings-held-or-rejected',runtimeActivated:false,countsAsNativeProperty:false,geometryCreated:false,currentAppearanceAccepted:false,note:'Three-origin provisional window review retains an obscured selection despite low relative residual and approximately0.74m native-plane disagreement, inconsistent end pairing and weak two-ray geometry. No projected windows, changed height, native source shift or facade construction.'});
  report.nonNativeAuthoredComponents=[{id:TRADE_RED_GATE.id,kind:'boundary-gate',sourceIds:[],nativeBoundaryId:null,status:'built-historical-estimate',referenceIds:TRADE_RED_GATE.referenceIds,geometrySha256:sha(Buffer.from(JSON.stringify(TRADE_RED_GATE.gate))),currentAppearanceAccepted:false,publicAdmissionGranted:false,wholePropertyAccepted:false,countsAsNativeProperty:false,heldComponentIds:[TRADE_RED_GATE.heldWall.id],note:'Independent three-view gate/pillar estimate only. Full southern wall held against unchanged service1080265814; northern endpoint rejected. No native parcel ownership or current closure/admission inferred.'}];
  report.nonNativeAuthoredComponents.push({id:LIBERIA_WAVE.id,kind:'boundary-panels',sourceIds:[],nativeBoundaryId:null,status:'built-historical-estimate',referenceIds:LIBERIA_WAVE.referenceIds,geometrySha256:sha(Buffer.from(JSON.stringify(LIBERIA_WAVE.panels))),currentAppearanceAccepted:false,publicAdmissionGranted:false,wholePropertyAccepted:false,countsAsNativeProperty:false,wholeBoundaryConstructed:false,note:'Only three complete source-registered circular-opening panels. Southern continuation, corner return and approach/soil/drains/trees remain open. No native cadastral assignment or current condition.'});
  report.nonNativeAuthoredComponents.push({id:LIBERIA_TREE.id,kind:'single-pruned-verge-tree',sourceIds:[],nativeTreeId:null,status:'built-historical-estimate',referenceIds:LIBERIA_TREE.referenceIds,geometrySha256:sha(Buffer.from(JSON.stringify([LIBERIA_TREE.wood,LIBERIA_TREE.crown]))),currentAppearanceAccepted:false,publicAdmissionGranted:false,wholePropertyAccepted:false,countsAsNativeProperty:false,wholeVergeAccepted:false,note:'Four-camera counterpart/conditional position, estimated layered crown, trunk and root flare. Height-banded wood collision; no solid crown, species claim, surveyed height/grade or inferred ground patch.'});
  report.nonNativeAuthoredComponents.push({id:LIBERIA_COVER.id,kind:'closed-kerb-side-cover',sourceIds:[],nativeCoverId:null,nativeDrainId:null,status:'built-historical-estimate',referenceIds:LIBERIA_COVER.referenceIds,geometrySha256:sha(Buffer.from(JSON.stringify(LIBERIA_COVER.corners))),currentAppearanceAccepted:false,wholeCoverAccepted:false,wholeVergeAccepted:false,countsAsNativeProperty:false,groundHeight:0,note:'Four full perimeter corners matched in three distinct origins. Flush shared-grade closed lid; no deep opening, inferred network, raised floor or private admission. Physical grade/current condition remain unmeasured.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-tree-kerb-cover-study',kind:'kerb-side-cover-centre-study',source:'docs/realism/liberia-kerb-cover-source.json',report:'docs/realism/liberia-kerb-cover-review.json',status:'historical-centre-study-superseded-by-three-view-perimeter',sourceIds:[],nativeCoverId:null,nativeDrainId:null,nativeRoadContextIds:[514875713],constructed:false,runtimeActivated:false,countsAsNativeProperty:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,note:'Earlier two-ray centre remains a non-constructing source artifact. New perimeter construction uses fresh A/D/B-zoom frames and four three-origin controls. Physical grade/network/current condition remain open; no inferred hole.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-starlets-shared-turn-runtime',kind:'shared-horizontal-road-estimate-and-native-traffic-guide',source:'docs/realism/liberia-turn.seed.json',report:'docs/realism/liberia-turn-runtime-review.json',sourceIds:[],nativeRoadContextIds:[514875713,521717607,522486267,515937845,521717608,447600245],runtimeActivated:true,countsAsNativeProperty:false,physicalKerbConstructed:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,note:'Shared map/asphalt queries and raw-cursor rides/ambient traffic use the bounded coupled turn. Original contours and native source IDs remain. This is historical/undated reference-backed horizontal presentation, not current surveyed kerbs, levels, signal placement, property completion or full-visit acceptance.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-starlets-coupled-western-turn',kind:'prepared-five-native-road-surface-and-physical-cursor-guide',source:'docs/realism/liberia-turn.seed.json',report:'docs/realism/liberia-turn-review.json',sourceIds:[],nativeRoadContextIds:[514875713,521717607,522486267,515937845,521717608],runtimeActivated:false,countsAsNativeProperty:false,physicalKerbConstructed:false,currentAppearanceAccepted:false,note:'Five complete native roads; exact exterior/cap clipping and source-node bevel joins. Estimated driving guide preserves original route cursor and physical frame units. Live map/warning/NPC/full-visit integration pending; no kerb height or current-condition acceptance.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-incoming-western-kerb',kind:'historical-single-outer-edge-connected-alignment-study',source:'docs/realism/liberia-incoming-outer-source.json',report:'docs/realism/liberia-incoming-outer-review.json',sourceIds:[],nativeRoadContextIds:[521717607,515937845],runtimeActivated:false,countsAsNativeProperty:false,physicalKerbConstructed:false,currentAppearanceAccepted:false,note:'Full incoming0.1–1 western-edge candidate intersects the preserved native Starlets turning connector and counterfactual bus footprints. No isolated trim, shortened work interval, width/mask/height/ownership or physical kerb activation.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-cap-road-exclusion',kind:'reference-bound-horizontal-road-surface-exclusion',source:'docs/realism/liberia-road-exclusion.seed.json',report:'docs/realism/liberia-road-exclusion-review.json',sourceIds:[],nativeRoadContextIds:[514875713,521717607,522486267],runtimeActivated:true,countsAsNativeProperty:false,physicalMedianConstructed:false,pavingMaterialAssigned:false,currentAppearanceAccepted:false,note:'Offline source-cap subtraction and compiled normal constraints remove generic road spill. Neutral existing grade remains; no raised median, artificial transverse kerb, pole, private access, source-road or graph replacement.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-western-entry-section',kind:'reference-bound-western-entry-road-extension',source:'docs/realism/liberia-entry-source.json',report:'docs/realism/liberia-entry-review.json',sourceIds:[],nativeRoadContextIds:[514875713,521717607],runtimeActivated:true,countsAsNativeProperty:false,physicalMedianConstructed:false,currentAppearanceAccepted:false,note:'Four new edge stations extend existing shared first-segment profile to its native origin. All old straight stations remain unchanged. Incoming-road vehicle targets merge in advance; no native way, road graph, raised kerb/median, paving or ground datum is invented.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-median-north-cap-plan',kind:'horizontal-cap-outline-source-study',source:'docs/realism/liberia-median-outline-source.json',report:'docs/realism/liberia-median-outline-review.json',status:'bounded-horizontal-section-estimate-road-alignment-and-ground-open',sourceIds:[],runtimeActivated:false,countsAsNativeProperty:false,currentAppearanceAccepted:false,physicalMedianConstructed:false,note:'Four native UI map controls register the cap and flanks. Artificial southern review cut is not a kerb. Three road-envelope conflicts retained; no height, slab, collider or ownership assigned.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-starlets-junction-control',kind:'native-approach-gameplay-control',source:'docs/realism/liberia-junction-controls.seed.json',report:'docs/realism/liberia-junction-controls-review.json',status:'four-native-approaches-coordinated-game-simulation',nativeNodeIds:[102665939,102670902,102671098,3579274496],sourceIds:[],runtimeActivated:true,countsAsNativeProperty:false,currentAppearanceAccepted:false,physicalMedianConstructed:false,note:'Retained map nodes and seven exact active road lines drive NPC/auto/taxi/tro-tro controls.9m setback/44-second phases are game estimates; no physical pole/paint placement, real timing or private admission. Generic junction density slot retained.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-north-median-ground-study',kind:'four-origin-kerb-crossing-source-study',source:'docs/realism/liberia-median-ground-source.json',report:'docs/realism/liberia-median-ground-review.json',status:'historical-cap-crossing-height-identity-and-closed-contour-open',sourceIds:[],runtimeActivated:false,countsAsNativeProperty:false,currentAppearanceAccepted:false,uniformRaisedSlabCreated:false,sharedWalkDriveSurfaceImplemented:false,note:'One new northwest origin and three repeated detail views reveal lowered/sloping western crossing kerbs. Wrong cap corners/paving interior and guided ray selections remain unaccepted. No closed median, world datum, signal stop line, native ownership or gameplay change.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-north-median-signal',kind:'source-matched-traffic-signal-mast',source:'docs/realism/liberia-north-signal-source.json',report:'docs/realism/liberia-north-signal-review.json',status:'prepared-native-road-conflicts-median-perimeter-open',sourceIds:[],nativeSignalId:null,nativeRoadContextIds:[514875713,521717607,522486267],runtimeActivated:false,trafficControlEnabled:false,countsAsNativeProperty:false,currentAppearanceAccepted:false,note:'Three-origin mast base and conditional visible3m height; original complete pole/housing/hoods/lenses prepared. Generic road envelopes overlap; no source translation, road narrowing, median polygon, assigned ground, NPC stop line or native ownership. Full median kerbs and conflicting bollard counterpart remain open.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-paving-tree-notch-study',kind:'paving-soil-boundary-turns',source:'docs/realism/liberia-paving-notch-source.json',report:'docs/realism/liberia-paving-notch-review.json',status:'three-turns-matched-fourth-corner-and-perimeter-open',sourceIds:[],nativeRoadContextIds:[514875713],constructed:false,runtimeActivated:false,countsAsNativeProperty:false,currentAppearanceAccepted:false,wholeVergeAccepted:false,note:'Three historical distinct-origin paving turns, including tree opening. Failed fourth selection retained; no closed soil/paving polygon, assigned height, drainage connection or native owner. Road estimate extended only within both recorded kerb polylines to avoid clipping this counterpart against a generic default.'});
  report.nonNativePreparedComponents.push({id:'osu-liberia-public-approach',kind:'public-ground-kerb-drain-tree-verge',status:'held-source-road-envelope-and-edge-correspondence',sourceIds:[],nativeRoadContextIds:[514875713],source:'docs/realism/liberia-approach-source.json',report:'docs/realism/liberia-approach-review.json',runtimeActivated:false,constructed:false,countsAsNativeProperty:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,note:'Historic kerb control is inside the unchanged11m default road envelope; back-edge views disagree. No clipped paving, averaged soil polygon, inferred grass/drain network, shifted road or narrowed carriageway. Undated Google plan now records both selected straight-section kerb edges south of the wall;5.82–5.96m pixel-span estimates exclude georeferencing error and do not set road width. The separately constructed southern interval does not resolve northern rounded median/full wall-span kerbs, optical/datum controls or current conditions. A new four-origin pruned-tree record resolves its counterpart; the single pruned tree is now separately constructed as an estimate; complete ground remains unconstructed. See liberia-road-plan-source.json.'});
  report.nativeGeometryVersion = 'released-v1';
  report.preparedCandidatePolicy = 'The earlier area packet retains prepared-v3 candidates separately. This released-geometry survey neither substitutes nor activates those features.';
  report.sourceDates = scope.sourceDates;
  report.referencePolicy = 'Preserve existing pilot work exactly. Explicit typed native/component bindings constrain built estimates; missing legacy bindings remain unreviewed. Unbound/context-only sources cannot alone justify separate authored construction. Snapshot names and photograph publication/upload dates do not establish current appearance, occupants or admission. New component plans remain unbound until reviewed.';
  const escapeCsv = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  const csv = [['type', 'published_id', 'native_type', 'native_id', 'component', 'status', 'existing_owner_ids', 'note']];
  for (const row of report.records) {
    const components = row.existingPilot ? row.existingPilot.work?.components || [{kind: 'context-followup', status: 'review-open', note: row.existingPilot.reason}] : row.components;
    for (const c of components) csv.push([row.layer, row.sourceId, row.osmType, row.osmId, c.kind, c.status, row.ownerIds.join(';'), c.note]);
  }
  const values = [JSON.stringify(report, null, 2) + '\n', csv.map(row => row.map(escapeCsv).join(',')).join('\n') + '\n', sourceMapSvg(report)];
  await fs.mkdir(output, {recursive: true});
  for (let i = 0; i < outputFiles.length; i++) await fs.writeFile(path.join(output, outputFiles[i]), values[i]);
  return report.counts;
}

await withProductionLease(root, 'civic-frontage-' + command, async () => {
  const state = await json('docs/realism/city-production-state.json');
  assert.equal(state.constructionWorkflow.activeArea.id, 'AREA-0fdc669012ca');
  assert.equal(state.constructionWorkflow.activeArea.batches.find(b => b.status !== 'construction-verified').id, 'OSU-01');
  const destination = path.join(root, 'docs/realism/areas');
  const temporary = await fs.mkdtemp(path.join(command === 'prepare' ? destination : os.tmpdir(), '.worldfolk-civic-survey-'));
  try {
    const counts = await prepare(temporary);
    if (command === 'verify') {
      for (const name of outputFiles) assert.equal(sha(await fs.readFile(path.join(temporary, name))), sha(await fs.readFile(path.join(destination, name))), 'Survey output is stale: ' + name);
    } else {
      // Report last; a failed initial preparation never overwrites a valid report.
      for (const name of [outputFiles[1], outputFiles[2], outputFiles[0]]) await fs.rename(path.join(temporary, name), path.join(destination, name));
    }
    console.log(JSON.stringify({command, counts, outputs: outputFiles.length, runtimeChanged: false, constructionAccepted: false}));
  } finally {await fs.rm(temporary, {recursive: true, force: true});}
});
