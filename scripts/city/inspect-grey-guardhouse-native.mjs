import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {fitPanoramaControl} from './panorama-sightlines.mjs';
import {bounds} from './geometry.mjs';
const source=JSON.parse(fs.readFileSync('docs/realism/trade-grey-guardhouse-source.json'));
const controls=Object.fromEntries(source.controls.map(c=>[c.id,fitPanoramaControl(source.cameras,c.pixelsX,{maximumResidualMetres:source.maximumResidualMetres})]));
const a=controls.near.position,b=controls['front-end'].position,d=controls['side-end'].position,e=b.map((v,i)=>v+d[i]-a[i]),rings=[[a,b,e,d,a]],query=[-.1986,5.5499,-.1983,5.55021];
const sha=b=>createHash('sha256').update(b).digest('hex'),versions=[];
for(const [name,root]of[['released-v1','public/maps/accra-v1/'],['prepared-v3','.cache/city-production/bundles/accra-20261022-v3/']]){
 const files=fs.readdirSync(root).filter(n=>/^source-building-.*\.geojson\.gz$/.test(n)).sort(),pins={},nearby=[],bodyIntersections=[];let scanned=0;
 if(files.length!==14)throw Error('Unreviewed native building file count');
 for(const file of files){const bytes=fs.readFileSync(root+file);pins[root+file]=sha(bytes);for(const f of JSON.parse(gunzipSync(bytes)).features){if(++scanned>1000000)throw Error('Native scan budget exceeded');const b=bounds(f.geometry.coordinates);if(b[0]>query[2]||b[2]<query[0]||b[1]>query[3]||b[3]<query[1])continue;nearby.push({id:f.id,geometry:f.geometry,properties:f.properties});for(const polygon of f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.type==='MultiPolygon'?f.geometry.coordinates:[])if(pc.intersection(rings,polygon).length)bodyIntersections.push(f.id);}}
 versions.push({name,sourceFiles:pins,scanned,nearby,bodyIntersections});
}
const report={schemaVersion:1,reviewed:'2026-11-03',queryBounds:query,estimatedBody:{geometry:{type:'Polygon',coordinates:rings},geometrySha256:sha(Buffer.from(JSON.stringify({type:'Polygon',coordinates:rings}))),hiddenFourthCornerEstimated:true},versions,providerPin:'docs/realism/map-source-candidate.json',providerSha256:JSON.parse(fs.readFileSync('docs/realism/map-source-candidate.json')).sha256,rights:'OpenStreetMap contributors / ODbL1.0',nativeBuildingId:null,preparedSourceActivated:false,currentAppearanceAccepted:false,note:'No matching/intersecting native footprint is not proof of physical absence. Prepared source stays disabled; no native ownership or private admission inferred.'};
if(versions.some(v=>v.bodyIntersections.length))throw Error('An existing native body now intersects the estimate; review its identity');
const file='docs/realism/trade-grey-guardhouse-native-review.json',text=JSON.stringify(report,null,2)+'\n';if(process.argv.includes('--verify')){if(fs.readFileSync(file,'utf8')!==text)throw Error('Native review snapshot does not reproduce');}else fs.writeFileSync(file,text);
console.log(JSON.stringify({versions:versions.map(v=>({name:v.name,scanned:v.scanned,nearby:v.nearby.map(f=>f.id),bodyIntersections:v.bodyIntersections})),nativeBuildingId:null,activated:false}));
