// Reproduce the 24 October Lokko Street obstruction from the active local map.
// This only writes an offline fixture, never map assets or player state.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {VectorTile} from '@mapbox/vector-tile';
import Pbf from 'pbf';
import {ACTIVE_MAP_RELEASE} from '../../public/game/map-release.js';
import {createRouter,readRoadGraph} from '../../public/game/osm-routing.js';
import {projectOnSegment} from '../../public/game/motion.js';
import {STATE_PLACES} from '../../public/game/state-house-data.js';
const root='public'+ACTIVE_MAP_RELEASE.basePath,graphBytes=fs.readFileSync(root+'/graph.bin');
const router=createRouter(readRoadGraph(graphBytes.buffer.slice(graphBytes.byteOffset,graphBytes.byteOffset+graphBytes.byteLength)));
const places=JSON.parse(fs.readFileSync(root+'/places.json'));
const restaurant=places.find(p=>p.name==='El Cabrón');
if(!restaurant)throw Error('Missing source restaurant');
const route=router.route([restaurant.lng,restaurant.lat],STATE_PLACES[0].position),coordinates=route.geometry.coordinates,z=15,tiles=new Set();
for(const [lng,lat] of coordinates){
  const x=Math.floor((lng+180)/360*2**z),y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z);
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)tiles.add(`${x+dx}/${y+dy}`);
}
const sourceTiles=[],collected={building:[],road:[]},seen=new Set();
const nearRoute=p=>coordinates.slice(1).some((b,i)=>projectOnSegment(p,coordinates[i],b).distance<24);
for(const key of [...tiles].sort()){
  const file=`${root}/${z}/${key}.pbf`;
  if(!fs.existsSync(file))continue;
  const bytes=fs.readFileSync(file),tile=new VectorTile(new Pbf(bytes)),[x,y]=key.split('/').map(Number);
  sourceTiles.push({path:`${z}/${key}.pbf`,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  for(const layerName of ['building','road']){
    const layer=tile.layers[layerName];if(!layer)continue;
    for(let i=0;i<layer.length;i++){
      const f=layer.feature(i).toGeoJSON(x,y,z),g=f.geometry;
      const points=g.type==='Polygon'?g.coordinates.flat():g.type==='MultiPolygon'?g.coordinates.flat(2):g.type==='LineString'?g.coordinates:g.type==='MultiLineString'?g.coordinates.flat():[];
      if(!points.some(nearRoute))continue;
      const key=layerName+':'+f.id+':'+JSON.stringify(f.geometry);
      if(seen.has(key))continue;seen.add(key);collected[layerName].push(f);
    }
  }
}
const output={schema:1,purpose:'Native-map regression for Lokko Street public-transport clearance; not current imagery or route access acceptance.',source:{release:ACTIVE_MAP_RELEASE.id,sourceSha256:ACTIVE_MAP_RELEASE.sourceSha256,graphSha256:crypto.createHash('sha256').update(graphBytes).digest('hex'),tiles:sourceTiles,credit:'© OpenStreetMap contributors, ODbL 1.0. See NOTICE and public/maps/README.html.'},coordinates,...collected};
fs.writeFileSync('tests/fixtures/lokko-transit-clearance.json',JSON.stringify(output)+'\n');
console.log(JSON.stringify({points:coordinates.length,buildings:collected.building.length,roads:collected.road.length,tiles:sourceTiles.length}));
