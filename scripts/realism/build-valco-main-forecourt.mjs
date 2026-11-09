import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {withProductionLease} from '../city/block-runner.mjs';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {VALCO_SUPERMARKET_MAIN as main} from '../../public/game/valco-supermarket-main-data.js';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
const root=new URL('../../',import.meta.url),sourceFile='docs/realism/valco-main-forecourt-source.json',inputs={},sha=b=>createHash('sha256').update(b).digest('hex');
async function pin(file,expected){const bytes=await readFile(new URL(file,root)),hash=sha(bytes);if(expected)assert.equal(hash,expected,file);inputs[file]=hash;return bytes;}
async function prepare(){
 const s=JSON.parse(await pin(sourceFile));for(const file of ['scripts/realism/build-valco-main-forecourt.mjs','scripts/city/panorama-ground.mjs','public/game/valco-supermarket-main-data.js','docs/realism/valco-supermarket-main-runtime-review.json','public/game/independence-neighbourhood-map.js','public/game/road-elevation.js','public/game/road-geometry.js','public/game/street-safety.js','public/game/local-road-section.js','public/game/liberia-road-section-data.js','package-lock.json'])await pin(file);
 for(const c of s.captures){const d=captureDimensions(await pin(c.file,c.sha256));assert.deepEqual([d.width,d.height],c.viewport);assert.ok(c.captureMonth&&c.publicationDate===null&&c.uploadDate===null);}
 assert.deepEqual(s.nativeIds,main.fragmentIds);assert.equal(s.currentAppearanceAccepted,false);assert.equal(s.extent.physicalOuterBoundaryVerified,false);assert.equal(s.extent.entireForecourtComplete,false);
 assert.ok(s.extent.depthMetresEstimated>=1&&s.extent.depthMetresEstimated<=10);assert.equal(s.surface.gameplayFloorMetres,0);assert.ok(s.surface.visualOffsetMetres>0&&s.surface.visualOffsetMetres<.025);
 const t=main.porch.steps.at(-1),b=t.rings[0][2],a=t.rings[0][3],n=main.porch.normal,sx=111320*Math.cos(a[1]*Math.PI/180),sy=111320;
 const offset=p=>[p[0]+n[0]*s.extent.depthMetresEstimated/sx,p[1]+n[1]*s.extent.depthMetresEstimated/sy];
 const rings=[[a,b,offset(b),offset(a),a]],area=p=>Math.abs(p[0].slice(1).reduce((v,q,i)=>{const r=p[0][i];return v+(r[0]-a[0])*(q[1]-a[1])-(q[0]-a[0])*(r[1]-a[1]);},0)*sx*sy/2);
 const points=rings[0];const intersectsBox=line=>[0,1].every(k=>Math.min(...line.map(p=>p[k]))<=Math.max(...points.map(p=>p[k]))+50/[sx,sy][k]&&Math.max(...line.map(p=>p[k]))>=Math.min(...points.map(p=>p[k]))-50/[sx,sy][k]);
 const roads=[];for(const file of(await readdir(new URL('public/maps/accra-v1/',root))).filter(f=>/^source-road-\d+\.geojson\.gz$/.test(f)).sort()){
  const {features}=JSON.parse(gunzipSync(await pin('public/maps/accra-v1/'+file)));for(const f of features){if(['path','pedestrian','steps','cycleway'].includes(f.properties.class)||['bridge','tunnel'].includes(f.properties.structure))continue;for(const line of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.type==='MultiLineString'?f.geometry.coordinates:[])for(let i=1;i<line.length;i++){const segment=[line[i-1],line[i]];if(!intersectsBox(segment))continue;const width=profiledRoadWidth(f.id,roadWidth(f.properties.class));const blocked=[roadStrip(...segment,width+.64)];assert.deepEqual(pc.intersection(rings,blocked),[],'Paving overlaps retained road '+f.id);roads.push({id:f.id,width});}}
 }
 for(const building of CIVIC_BUILDINGS)assert.ok(pc.intersection(rings,building.rings).every(p=>area(p)<.000001),'Paving overlaps native '+building.id);
 for(const solid of [main.bodyRings,...main.porch.steps.map(t=>t.rings)])assert.ok(pc.intersection(rings,solid).every(p=>area(p)<.000001));
 const data={id:s.id,source:sourceFile,rings,colour:s.surface.colour,visualOffsetMetres:s.surface.visualOffsetMetres,gameplayFloorMetres:0,areaMetres2:area(rings),estimated:true,constructionScopeBoundary:true,physicalOuterBoundaryVerified:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,publicAdmissionGranted:false};
 assert.ok(s.activity.depthFraction>=.25&&s.activity.depthFraction<=.75);
 const midpoint=(a,b)=>a.map((v,k)=>(v+b[k])/2),front=midpoint(points[0],points[1]),outer=midpoint(points[3],points[2]);
 data.approach=outer;
 data.activity={id:s.activity.id,kind:s.activity.kind,label:s.activity.label,position:front.map((v,k)=>v+(outer[k]-v)*s.activity.depthFraction),target:main.porch.steps[0].position,elevation:0,text:s.activity.text};
 const output='public/game/valco-main-forecourt-data.js',bytes=Buffer.from('// Selected inner historical paving scope; outer line is not a physical kerb.\nexport const VALCO_MAIN_FORECOURT='+JSON.stringify(data)+';\n');
 const review={reviewed:s.reviewed,sourceFile,inputs,output,outputSha256:sha(bytes),areaMetres2:data.areaMetres2,vertices:4,roadMarginsChecked:roads,groundFloorUnchanged:true,physicalOuterBoundaryVerified:false,currentAppearanceAccepted:false,wholePropertyAccepted:false,sourcePixelsShipped:false};return{bytes,review};
}
if(process.argv.includes('--verify')){const {bytes,review}=await prepare();assert.equal(sha(await readFile(new URL(review.output,root))),sha(bytes));assert.deepEqual(JSON.parse(await readFile(new URL('docs/realism/valco-main-forecourt-review.json',root))),review);console.log(JSON.stringify({verified:true,areaMetres2:review.areaMetres2}));}
else{const write=async()=>{const {bytes,review}=await prepare();await writeFile(new URL(review.output,root),bytes);await writeFile(new URL('docs/realism/valco-main-forecourt-review.json',root),JSON.stringify(review,null,2)+'\n');console.log(JSON.stringify({areaMetres2:review.areaMetres2,vertices:review.vertices}));};if(process.argv.includes('--production-stage')){const lease=JSON.parse(await readFile(new URL('.cache/city-production/run.lock',root)));assert.equal(lease.pid,process.ppid);assert.match(lease.command,/^city:block build /);await write();}else await withProductionLease(root.pathname,'prepare-main-shop-forecourt',write);}
