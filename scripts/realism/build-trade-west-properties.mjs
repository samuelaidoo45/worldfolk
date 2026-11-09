import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {auditImageryCitation} from '../city/imagery-citation.mjs';
import {areaLocal} from '../../public/game/mahama-neighbourhood-data.js';
import {offsetMetres} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
import {roadStrip} from '../../public/game/road-geometry.js';
const seedFile='docs/realism/trade-west-properties.seed.json',sourceFile='docs/realism/trade-west-properties-source.json';
const seed=JSON.parse(fs.readFileSync(seedFile)),source=JSON.parse(fs.readFileSync(sourceFile)),sha=b=>createHash('sha256').update(b).digest('hex');
const raw=fs.readFileSync(seed.sourceFile);if(sha(raw)!==seed.sourceSha256||JSON.stringify(seed.sites.map(s=>s.sourceId))!=='[1275502146,1275502148,1275502150,1275502152]')throw Error('Unreviewed western native batch');
for(const citation of source.overhead.citations){if(!citation.attributes.length)throw Error('Missing imagery metadata');for(const attributes of citation.attributes)if(auditImageryCitation(attributes,seed.reviewed).capturedOn!==source.overhead.captureDate)throw Error('Unexpected imagery date');}
const native=JSON.parse(gunzipSync(raw)).features,roadFiles=fs.readdirSync('public/maps/accra-v1').filter(n=>/^source-road-.*\.geojson\.gz$/.test(n)).sort(),roads=roadFiles.flatMap(n=>JSON.parse(gunzipSync(fs.readFileSync('public/maps/accra-v1/'+n))).features);
const sites=seed.sites.map(site=>{
 const f=native.find(f=>f.id===site.sourceId);if(!f||site.osmId*2!==site.sourceId||sha(Buffer.from(JSON.stringify(f.geometry)))!==site.geometrySha256||f.geometry.type!=='Polygon'||f.geometry.coordinates.length!==1||f.geometry.coordinates[0].length!==5)throw Error('Native western contour changed');
 const ring=f.geometry.coordinates[0].slice(0,-1),local=ring.map(p=>areaLocal(site,p));
 const inner=local.map((p,i)=>{const a=local[(i+3)%4].map((v,k)=>v-p[k]),b=local[(i+1)%4].map((v,k)=>v-p[k]),al=Math.hypot(...a),bl=Math.hypot(...b);return offsetMetres(site.position,p[0]+site.parapetWidth*(a[0]/al+b[0]/bl),-p[1]-site.parapetWidth*(a[1]/al+b[1]/bl));});
 if(pc.difference([[...inner,inner[0]]],f.geometry.coordinates).length)throw Error('Roof inset leaves native plate');
 for(const road of roads){const g=road.geometry,lines=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[],width=profiledRoadWidth(road.id,roadWidth(road.properties.class));for(const line of lines)for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i];if(Math.min(a[0],b[0])>site.position[0]+.001||Math.max(a[0],b[0])<site.position[0]-.001||Math.min(a[1],b[1])>site.position[1]+.001||Math.max(a[1],b[1])<site.position[1]-.001)continue;
  if(pc.intersection(f.geometry.coordinates,[roadStrip(a,b,width+.6)]).length)throw Error('Whole western property conflicts with road '+road.id);
 }}
 const width=Math.max(...local.map(p=>p[0]))-Math.min(...local.map(p=>p[0]))+2,depth=Math.max(...local.map(p=>p[1]))-Math.min(...local.map(p=>p[1]))+2;
 return {...site,rings:f.geometry.coordinates,innerRoof:[...inner,inner[0]],sourceIds:[site.sourceId],sourceHeight:f.properties.height,sourceHeightProvenance:'Legacy v1 height retained separately; authored heights are not surveyed',width,depth,rotation:0};
});
const files=[seedFile,sourceFile,seed.sourceFile,'scripts/realism/build-trade-west-properties.mjs','scripts/city/imagery-citation.mjs',...roadFiles.map(n=>'public/maps/accra-v1/'+n)],hashes=Object.fromEntries(files.map(p=>[p,sha(fs.readFileSync(p))]));
fs.writeFileSync('public/game/trade-west-properties-data.js','// Generated native-bound historical estimates; no current occupancy or private admission.\nexport const TRADE_WEST_SITES='+JSON.stringify(sites)+';\nexport const TRADE_WEST_FACADE='+JSON.stringify(seed.facade)+';\nexport const TRADE_WEST_SOURCE_HASHES='+JSON.stringify(hashes)+';\nexport const tradeWestColliders=site=>[{id:site.id,rings:site.rings,minHeight:0,height:site.height,noDoor:true}];\n');
console.log(JSON.stringify({nativeIds:sites.map(s=>s.sourceId),properties:sites.length,roadClearanceMetres:.6,currentAppearanceAccepted:false}));
