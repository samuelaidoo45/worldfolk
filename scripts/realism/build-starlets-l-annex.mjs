import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {prepareNativeHipRoof} from './native-hip-roof.mjs';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
const seedFile='docs/realism/starlets-l-annex.seed.json',sourceFile='docs/realism/starlets-l-annex-source.json',s=JSON.parse(fs.readFileSync(seedFile)),sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=fs.readFileSync(s.sourceFile),f=JSON.parse(gunzipSync(bytes)).features.find(f=>f.id===s.sourceId);
if(s.sourceId!==1202583874||s.osmId*2!==s.sourceId||sha(bytes)!==s.sourceSha256||!f||f.geometry.type!=='Polygon'||f.geometry.coordinates.length!==1||sha(Buffer.from(JSON.stringify(f.geometry)))!==s.geometrySha256)throw Error('Unreviewed whole native annex geometry');
const roads=fs.readdirSync('public/maps/accra-v1').filter(n=>/^source-road-.*\.geojson\.gz$/.test(n)).sort().map(n=>'public/maps/accra-v1/'+n),conflicts=[];
for(const file of roads)for(const r of JSON.parse(gunzipSync(fs.readFileSync(file))).features)for(const line of r.geometry.type==='LineString'?[r.geometry.coordinates]:r.geometry.type==='MultiLineString'?r.geometry.coordinates:[])for(let i=1;i<line.length;i++){
 if(Math.min(line[i-1][0],line[i][0])>s.position[0]+.002||Math.max(line[i-1][0],line[i][0])<s.position[0]-.002||Math.min(line[i-1][1],line[i][1])>s.position[1]+.002||Math.max(line[i-1][1],line[i][1])<s.position[1]-.002)continue;
 if(pc.intersection(f.geometry.coordinates,[roadStrip(line[i-1],line[i],profiledRoadWidth(r.id,roadWidth(r.properties.class))+.6)]).length)conflicts.push(r.id);
}
if(conflicts.length)throw Error('Whole native annex held against unchanged road margins: '+conflicts);
const roof=prepareNativeHipRoof({id:s.sourceId,rings:f.geometry.coordinates,wallHeight:s.wallHeight,roofRise:s.roofRise,roofColor:s.roofColor});
const inputs=[seedFile,sourceFile,s.sourceFile,...roads,'scripts/realism/build-starlets-l-annex.mjs','scripts/realism/native-hip-roof.mjs'];
const site={...s,rotation:0,rings:f.geometry.coordinates,sourceIds:[s.sourceId],sourceHeight:f.properties.height,sourceHeightProvenance:'Legacy map value; surveyed height/levels not established',roof,inputSha256:Object.fromEntries(inputs.map(p=>[p,sha(fs.readFileSync(p))])),safety:{roadConflicts:conflicts,roadMarginMetres:.6,sourceRoadsChanged:false}};
fs.writeFileSync('public/game/starlets-l-annex-data.js','// Generated complete native concave plate; historical roof estimate, no admission.\nexport const STARLETS_L_ANNEX='+JSON.stringify(site)+';\nexport const starletsLAnnexColliders=()=>[{id:STARLETS_L_ANNEX.id,rings:STARLETS_L_ANNEX.rings,minHeight:0,height:STARLETS_L_ANNEX.height,noDoor:true}];\n');
console.log(JSON.stringify({id:site.id,sourceId:site.sourceId,roofTriangles:roof.surfaceTriangles.length,roadConflicts:conflicts,currentAppearanceAccepted:false}));
