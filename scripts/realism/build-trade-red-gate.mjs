import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {offsetMetres,distanceMetres} from '../../public/game/motion.js';
import {areaLocal} from '../../public/game/mahama-neighbourhood-data.js';
import {roadStrip} from '../../public/game/road-geometry.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {profiledRoadWidth} from '../../public/game/road-elevation.js';
const seedFile='docs/realism/trade-red-gate.seed.json',sourceFile='docs/realism/trade-red-gate-source.json',seed=JSON.parse(fs.readFileSync(seedFile)),source=JSON.parse(fs.readFileSync(sourceFile));
if(seed.sourceIds.length||seed.nativeBoundaryId!==null||seed.wallConstructed!==false||seed.northWallConstructed||seed.hiddenCompoundConstructed||seed.gateSegments!==8)throw Error('Unreviewed boundary scope');
const controls=Object.fromEntries(source.controls.map(c=>[c.id,fitPanoramaControl(source.cameras,c.pixelsX,{maximumResidualMetres:source.maximumResidualMetres})]));
const south=controls['gate-south'].position,north=controls['gate-north'].position,position=south.map((n,k)=>(n+north[k])/2),frame={position};
if(distanceMetres(position,source.knownDistinctNativeGate.position)<8)throw Error('Red gate confused with native service gate');
function strip(a,b,width){const aa=areaLocal(frame,a),bb=areaLocal(frame,b),dx=bb[0]-aa[0],dz=bb[1]-aa[1],len=Math.hypot(dx,dz),n=[-dz/len*width/2,dx/len*width/2];const p=[[aa[0]+n[0],aa[1]+n[1]],[bb[0]+n[0],bb[1]+n[1]],[bb[0]-n[0],bb[1]-n[1]],[aa[0]-n[0],aa[1]-n[1]]].map(p=>offsetMetres(position,p[0],-p[1]));return[...p,p[0]];}
const wall=[controls['wall-south'].position,south],gate=[south,north],gateHeight=u=>seed.gateEdgeHeight+seed.gateArchRise*(1-(2*u-1)**2),lerp=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
const candidateWall={id:seed.id+':held-wall',rings:[strip(...wall,seed.wallThickness)],minHeight:0,height:seed.wallHeight,noDoor:true},wallConflicts=[];
const colliders=[...gate.map((p,i)=>({id:seed.id+':post:'+i,rings:[strip(offsetMetres(p,0,-seed.capWidth/2),offsetMetres(p,0,seed.capWidth/2),seed.capWidth)],minHeight:0,height:seed.pillarHeight+seed.capHeight,noDoor:true})),...Array.from({length:seed.gateSegments},(_,i)=>{const u=i/seed.gateSegments,v=(i+1)/seed.gateSegments;return{id:seed.id+':leaf:'+i,rings:[strip(lerp(...gate,u),lerp(...gate,v),seed.gateThickness)],minHeight:seed.gateBase,height:Math.max(gateHeight(u),gateHeight(v),u<=.5&&v>=.5?gateHeight(.5):0)+seed.spikeHeight,noDoor:true};})];
const files=fs.readdirSync('public/maps/accra-v1').filter(n=>/^source-(road|building)-.*\.geojson\.gz$/.test(n)).sort(),conflicts=[];
for(const file of files)for(const f of JSON.parse(gunzipSync(fs.readFileSync('public/maps/accra-v1/'+file))).features){const g=f.geometry;if(file.startsWith('source-road')){const w=profiledRoadWidth(f.id,roadWidth(f.properties.class));for(const line of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[])for(let i=1;i<line.length;i++){if(Math.min(line[i-1][0],line[i][0])>position[0]+.003||Math.max(line[i-1][0],line[i][0])<position[0]-.003||Math.min(line[i-1][1],line[i][1])>position[1]+.003||Math.max(line[i-1][1],line[i][1])<position[1]-.003)continue;const polygon=[roadStrip(line[i-1],line[i],w+.6)];if(colliders.some(c=>pc.intersection(c.rings,polygon).length))conflicts.push(['road',f.id]);if(pc.intersection(candidateWall.rings,polygon).length)wallConflicts.push(['road',f.id]);}}else{for(const p of g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]){if(colliders.some(c=>pc.intersection(c.rings,p).length))conflicts.push(['building',f.id]);if(pc.intersection(candidateWall.rings,p).length)wallConflicts.push(['building',f.id]);}}}
if(conflicts.length)throw Error('Whole selected gate held: '+JSON.stringify(conflicts));
if(!wallConflicts.some(([type,id])=>type==='road'&&id===1080265814))throw Error('Held wall review changed; inspect source rather than activate it');
const vertices=colliders.flatMap(c=>c.rings[0]).map(p=>areaLocal(frame,p)),width=Math.max(...vertices.map(p=>p[0]))-Math.min(...vertices.map(p=>p[0]))+1,depth=Math.max(...vertices.map(p=>p[1]))-Math.min(...vertices.map(p=>p[1]))+1;
const inputFiles=[seedFile,sourceFile,'scripts/realism/build-trade-red-gate.mjs','scripts/city/panorama-sightlines.mjs',...files.map(n=>'public/maps/accra-v1/'+n)],inputSha256=Object.fromEntries(inputFiles.map(p=>[p,createHash('sha256').update(fs.readFileSync(p)).digest('hex')]));
const site={...seed,position,rotation:0,width,depth,height:seed.gateEdgeHeight+seed.gateArchRise+seed.spikeHeight,wall,gate,controls,colliders,heldWall:{...candidateWall,constructed:false,conflicts:wallConflicts,translatedOrClipped:false},inputSha256,safety:{conflicts,roadMarginMetres:.6,sourceRoadsTranslatedClippedOrNarrowed:false},currentCaptureAccepted:false};
fs.writeFileSync('public/game/trade-red-gate-data.js','// Generated historical placement estimate; not a native gate assignment or admission.\nexport const TRADE_RED_GATE='+JSON.stringify(site)+';\nexport const tradeRedGateColliders=()=>TRADE_RED_GATE.colliders;\n');
console.log(JSON.stringify({id:site.id,gateWidthMetres:distanceMetres(...gate),wallLengthMetres:distanceMetres(...wall),controls,conflicts,heldWallConflicts:wallConflicts}));
