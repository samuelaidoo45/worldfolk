import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {prepareNativeHipRoof,prepareNativeFlatRoof} from './native-hip-roof.mjs';
import {auditImageryCitation} from '../city/imagery-citation.mjs';
import {areaLocal,areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
const seedFile='docs/realism/trade-west-north.seed.json',sourceFile='docs/realism/trade-west-north-source.json';
const seed=JSON.parse(fs.readFileSync(seedFile)),source=JSON.parse(fs.readFileSync(sourceFile));
const sha=b=>createHash('sha256').update(b).digest('hex'),bytes=fs.readFileSync(seed.sourceFile);
if(sha(bytes)!==seed.sourceSha256||JSON.stringify(seed.sites.map(s=>s.sourceId))!=='[1275502116,1275502132]')throw Error('Unreviewed western group source');
if(source.citations.length!==3||source.citations.some(c=>!c.attributes.length))throw Error('Missing per-property imagery citation');
for(const c of source.citations)for(const a of c.attributes){
  if(auditImageryCitation(a,seed.reviewed).capturedOn!=='2025-03-06')throw Error('Dated canopy context changed');
}
if(source.roofObservation.captureDate!==null||source.streetContext.facadeBindingAccepted||source.northernReview.constructed)throw Error('Unreviewed source acceptance');
const native=JSON.parse(gunzipSync(bytes)).features;
const roadFiles=fs.readdirSync('public/maps/accra-v1').filter(n=>/^source-road-.*\.geojson\.gz$/.test(n)).sort().map(n=>'public/maps/accra-v1/'+n);
const roads=roadFiles.flatMap(p=>JSON.parse(gunzipSync(fs.readFileSync(p))).features);
const sites=seed.sites.map(s=>{
  const f=native.find(f=>f.id===s.sourceId);
  if(!f||f.geometry.type!=='Polygon'||f.geometry.coordinates.length!==1||s.osmId*2!==s.sourceId
      ||sha(Buffer.from(JSON.stringify(f.geometry)))!==s.geometrySha256)throw Error('Whole native contour changed');
  const raw=source.rawWayTags.find(r=>r.osmId===s.osmId);
  if(!raw||raw.tags.height||raw.tags['building:levels']||!['hip','flat-estimate'].includes(s.roofKind))throw Error('Reviewed height/roof policy changed');
  if(s.fasciaColor&&!(s.fasciaHeight>0&&s.fasciaHeight<s.wallHeight))throw Error('Invalid estimated fascia height');
  const controls=source.roofObservation.acceptedInteriorControls.filter(c=>c.sourceId===s.sourceId);
  if(!controls.length||controls.some(c=>!areaInside(c.position,f.geometry.coordinates)))throw Error('Selected roof controls are outside their native plate');
  for(const r of roads)for(const line of r.geometry.type==='LineString'?[r.geometry.coordinates]:r.geometry.type==='MultiLineString'?r.geometry.coordinates:[])for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i];
    if(Math.min(a[0],b[0])>s.position[0]+.002||Math.max(a[0],b[0])<s.position[0]-.002
        ||Math.min(a[1],b[1])>s.position[1]+.002||Math.max(a[1],b[1])<s.position[1]-.002)continue;
    if(pc.intersection(f.geometry.coordinates,[roadStrip(a,b,profiledRoadWidth(r.id,roadWidth(r.properties.class))+.6)]).length)throw Error('Whole native building conflicts with road '+r.id);
  }
  const roof=(s.roofKind==='hip'?prepareNativeHipRoof:prepareNativeFlatRoof)({id:s.sourceId,rings:f.geometry.coordinates,wallHeight:s.wallHeight,roofRise:s.roofRise,roofColor:s.roofColor});
  const local=f.geometry.coordinates[0].map(p=>areaLocal(s,p));
  return{...s,rings:f.geometry.coordinates,sourceIds:[s.sourceId],rotation:0,
    width:Math.max(...local.map(p=>p[0]))-Math.min(...local.map(p=>p[0]))+2,
    depth:Math.max(...local.map(p=>p[1]))-Math.min(...local.map(p=>p[1]))+2,
    height:s.wallHeight+s.roofRise+.1,sourceHeight:f.properties.height,
    sourceHeightProvenance:'Legacy4.5m retained; raw ways have no height or levels tags',
    selectedRoofCaptureDate:null,datedCanopyContextCaptureDate:'2025-03-06',roof,
    roadClearanceMetres:.6,sourceRoadsChanged:false};
});
const hidden=native.find(f=>f.id===1275502118);
if(!hidden||source.roofObservation.rejectedControls.some(c=>areaInside(c.position,hidden.geometry.coordinates)))throw Error('Northern rejected control changed; review independently');
const inputs=[seedFile,sourceFile,seed.sourceFile,'docs/realism/map-source-candidate.json','scripts/realism/build-trade-west-north.mjs','scripts/realism/native-hip-roof.mjs','scripts/city/imagery-citation.mjs',...roadFiles];
const hashes=Object.fromEntries(inputs.map(p=>[p,sha(fs.readFileSync(p))]));
fs.writeFileSync('public/game/trade-west-north-data.js','// Generated complete native exteriors; Google roof capture unknown, hidden faces neutral.\nexport const WEST_NORTH_SITES='+JSON.stringify(sites)+';\nexport const WEST_NORTH_SOURCE_HASHES='+JSON.stringify(hashes)+';\nconst obstacles=new Map(WEST_NORTH_SITES.map(s=>[s.id,[{id:s.id,rings:s.rings,minHeight:0,height:s.height,noDoor:true}]]));\nexport const westNorthColliders=site=>obstacles.get(site.id)||[];\n');
console.log(JSON.stringify({sourceIds:sites.map(s=>s.sourceId),northernNativeUnbound:1275502118,currentAppearanceAccepted:false}));
