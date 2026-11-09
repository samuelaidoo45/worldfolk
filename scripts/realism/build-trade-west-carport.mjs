import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {bounds} from '../city/geometry.mjs';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
const seedFile = 'docs/realism/trade-west-carport.seed.json';
const sourceFile = 'docs/realism/trade-west-carport-source.json';
const seed = JSON.parse(fs.readFileSync(seedFile));
const review = JSON.parse(fs.readFileSync(sourceFile));
const sha = b => createHash('sha256').update(b).digest('hex');
if (seed.parentSourceId !== 1202583894 || seed.sourceIds.length || seed.sourceId !== undefined || review.nativeCanopyId !== null) throw Error('Do not invent canopy native ownership');
if (seed.rings.length !== 1 || seed.rings[0].length !== 5 || seed.collisionSegments !== 8 || seed.frameStations.length !== 4) throw Error('Unreviewed canopy scope');
if (JSON.stringify(seed.rings[0].slice(0,4)) !== JSON.stringify(review.overhead.controls.map(c => c.position))) throw Error('Do not translate/clip source controls');
const files = fs.readdirSync('public/maps/accra-v1').filter(n => /^source-(road|building)-.*\.geojson\.gz$/.test(n)).sort();
const inputFiles = [seedFile, sourceFile, 'scripts/realism/build-trade-west-carport.mjs', ...files.map(n => 'public/maps/accra-v1/'+n)];
const inputSha256 = Object.fromEntries(inputFiles.map(p => [p,sha(fs.readFileSync(p))]));
const envelope = bounds(seed.rings), conflicts = [];
let buildingsChecked = 0, roadSegmentsChecked = 0, parentFound = false;
const nearby = coordinates => { const b=bounds(coordinates);return b[0]<envelope[2]+.001&&b[2]>envelope[0]-.001&&b[1]<envelope[3]+.001&&b[3]>envelope[1]-.001; };
for (const name of files) for (const feature of JSON.parse(gunzipSync(fs.readFileSync('public/maps/accra-v1/'+name))).features) {
  if (feature.id === seed.parentSourceId && name.startsWith('source-building-')) parentFound = true;
  if (!nearby(feature.geometry.coordinates)) continue;
  const g = feature.geometry;
  if (name.startsWith('source-building-')) {
    const polygons = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const polygon of polygons) { buildingsChecked++; if (pc.intersection(seed.rings,polygon).length) conflicts.push({type:'building',id:feature.id}); }
  } else {
    const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    const width = profiledRoadWidth(feature.id,roadWidth(feature.properties.class));
    for (const line of lines) for(let i=1;i<line.length;i++) {roadSegmentsChecked++;if(pc.intersection(seed.rings,[roadStrip(line[i-1],line[i],width+.6)]).length) conflicts.push({type:'road',id:feature.id,width});}
  }
}
if (!parentFound || conflicts.length) throw Error('Whole canopy held: '+JSON.stringify(conflicts));
const data = {...seed, reviewDate:review.reviewDate, nativeCanopyId:null, inputSha256,
  safety:{buildingsChecked,roadSegmentsChecked,roadMarginMetres:.6,conflicts,footprintTranslatedOrClipped:false}};
fs.writeFileSync('public/game/trade-west-carport-data.js','// Generated selected historical estimate; no new native ownership or admission.\nexport const TRADE_CARPORT = '+JSON.stringify(data)+';\n');
console.log(JSON.stringify({id:seed.id,...data.safety,currentAppearanceAccepted:false}));
