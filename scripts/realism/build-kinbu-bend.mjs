import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {prepareNativeGableRoof,prepareNativeMonoRoof} from './native-hip-roof.mjs';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
import {KINBU_NEIGHBOUR} from '../../public/game/kinbu-neighbour-data.js';
import {distanceMetres,offsetMetres,projectOnSegment} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';

const root=new URL('../../',import.meta.url),sourceFile='docs/realism/kinbu-bend-source.json',inputs={};
const save=(file,value)=>writeFile(new URL(file,root),value);
async function pinned(file,expected){
  const bytes=await readFile(new URL(file,root));
  const sha=createHash('sha256').update(bytes).digest('hex');
  if(expected)assert.equal(sha,expected,file);
  inputs[file]=sha;
  return bytes;
}
const source=JSON.parse(await pinned(sourceFile));
const {origin,captures}=source,byId=new Map(captures.map(f=>[f.id,f]));
for(const f of captures)await pinned(f.file,f.sha256);
const candidate=JSON.parse(await pinned('docs/realism/map-source-candidate.json'));
await pinned('public/game/independence-neighbourhood-map.js');
await pinned('public/game/kinbu-neighbour-data.js');
const toGeo=point=>offsetMetres(origin,...point),scale=111320*Math.cos(origin[1]*Math.PI/180);
const toMetres=([lng,lat])=>[(lng-origin[0])*scale,(lat-origin[1])*111320];
function control(name,maximumResidualMetres=.32){
  const picks=source.controls[name];
  return fitPanoramaControl(picks.map(([id])=>byId.get(id)),picks.map(([,x])=>x),{maximumResidualMetres});
}
const [{id:leftId,x:leftX},{id:rightId,x:rightX}]=source.yawCalibration;
const left=byId.get(leftId),right=byId.get(rightId);
assert.equal(left.pano,right.pano);
assert.deepEqual(left.viewport,right.viewport);
assert.equal(left.verticalFovDegreesEstimated,right.verticalFovDegreesEstimated);
function bearing(frame,x,focal){
  return frame.headingDegrees+Math.atan((x-frame.viewport[0]/2)/focal)*180/Math.PI;
}
const focal=left.viewport[1]/2/Math.tan(left.verticalFovDegreesEstimated*Math.PI/360);
const yawResidual=Math.abs(bearing(left,leftX,focal)-bearing(right,rightX,focal));
assert.ok(yawResidual<.6,'The same root in rotated views must agree in bearing');

function quadrilateralHip(b){
  const [r]=b.rings;
  assert.equal(r.length,5);
  const [a,c,d,e]=r;
  const lerp=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
  const l=lerp(a,e,.5),m=lerp(c,d,.5);
  const at=([lng,lat],height=b.wallHeight)=>[lng,height,lat];
  const A=at(a),B=at(c),C=at(d),D=at(e),peak=b.wallHeight+b.roofRise;
  const P=at(lerp(l,m,.12),peak),Q=at(lerp(l,m,.88),peak);
  return {surfaceTriangles:[[A,B,Q],[A,Q,P],[B,C,Q],[C,D,P],[C,P,Q],[D,A,P]],capTriangles:[]};
}
const roofs={gable:prepareNativeGableRoof,mono:prepareNativeMonoRoof,hip:quadrilateralHip};
const authored=source.plates.map(({id,osmWay,face})=>{
  assert.equal(id,osmWay*2);
  const b=CIVIC_BUILDINGS.find(m=>m.id===id),prepare=roofs[b.roof];
  assert.ok(prepare&&b.currentAppearanceVerified===false&&b.heightBoundedCollision);
  const spec=prepare(b);
  const triangles=[...spec.surfaceTriangles,...spec.capTriangles];
  assert.ok(Math.max(...triangles.flat().map(p=>p[1]))<=b.wallHeight+b.roofRise+1e-8);
  return {id,face,triangles:spec.surfaceTriangles,caps:spec.capTriangles};
});
const [main,wing,rear]=authored;
const mainNative=CIVIC_BUILDINGS.find(b=>b.id===main.id),facade=mainNative.rings[0].slice(main.face,main.face+2);
const sign=control('sign'),signFit=projectOnSegment(sign.position,...facade);
assert.ok(signFit.distance<1.1&&signFit.t>.15&&signFit.t<.85,'Observed department sign must bind to the native gable');

const neighbour=KINBU_NEIGHBOUR.walk.rings[0],elevation=KINBU_NEIGHBOUR.walk.elevation;
const eastRing=[neighbour[1],...source.walkEast.map(toGeo),neighbour[2],neighbour[1]],westRing=source.walkWest.map(toGeo);
const walk=(name,rings,anchor)=>({id:'kinbu-bend-'+name,elevation,rings:[rings],position:toGeo(anchor)});
const walks=[walk('east-apron',eastRing,[6.6,2.8]),walk('west-apron',westRing,[-15,2.6])];
assert.deepEqual(pc.intersection(walks[0].rings,KINBU_NEIGHBOUR.walk.rings),[],'Adjoining walks meet along their shared edge');
const route=[KINBU_NEIGHBOUR.route.at(-1),...source.route.map(toGeo)];
const intersects=(ring,p)=>{
  const [x,y]=toMetres(p),s=.04;
  return pc.intersection([ring],[[[x-s,y-s],[x+s,y-s],[x+s,y+s],[x-s,y+s],[x-s,y-s]].map(toGeo)]).length>0;
};
const activity={id:'kinbu-bend-department-view',kind:'watch',label:'View the Department of Community Development frontage',
  position:toGeo(source.activity),target:sign.position,elevation,
  text:'View the cream gable and roadside boundary from the Starlets ’91 pavement. The observed frontage and gates follow August 2024 imagery. Stop watching whenever you choose.'};
assert.ok(intersects(westRing,activity.position));
const east=control('gateEast'),west=control('gateWest'),treeFit=control('tree'),drain=control('drain');
assert.ok([east,west,treeFit,drain].every(x=>x.independentThirdRay));
assert.ok(distanceMetres(east.position,west.position)>8.7&&distanceMetres(east.position,west.position)<9.6);

function rectangle(a,b,width){
  const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
  const side=width/2;
  const pad=[-dy/l*side,dx/l*side];
  const corner=(p,s)=>p.map((v,i)=>v+s*pad[i]);
  const points=[corner(a,1),corner(b,1),corner(b,-1),corner(a,-1)];
  return [...points,points[0]].map(toGeo);
}
function beam(id,a,b,width,height,type){
  return {id:'kinbu-bend-'+id,a:toGeo(a),b:toGeo(b),rings:[rectangle(a,b,width)],width,height,type};
}
function square(id,p,side,height,type){
  const [x,y]=p,r=side/2;
  return beam(id,[x-r,y],[x+r,y],side,height,type);
}
const ex=toMetres(east.position),wx=toMetres(west.position),tx=toMetres(treeFit.position);
const fixtures=[
  square('east-post',ex,.43,1.88,'post'),square('west-post',wx,.45,1.88,'post'),
  beam('east-leaf',ex,[3.68,-1.35],.15,1.63,'gate'),
  beam('west-leaf',wx,[-5.67,-3.05],.15,1.63,'gate'),
  beam('front-fence',wx,source.fenceEnd,.27,1.55,'fence'),
];
const tree={id:'kinbu-bend-verge-tree',position:treeFit.position,radius:.36,height:8.45,crownRadius:2.84};
const treeSolid=square('verge-tree',tx,.74,tree.height*.4,'tree');
assert.deepEqual(pc.difference(treeSolid.rings,walks[1].rings),[],'Tree base must fit on the paved edge');
const [dx,dy]=toMetres(drain.position);
const grate={position:drain.position,rings:[rectangle([dx-.34,dy],[dx+.34,dy],.45)],
  bars:Array.from({length:5},(_,i)=>rectangle([dx+(i-2)*.118-.021,dy],[dx+(i-2)*.118+.021,dy],.38))};
for(const w of walks)assert.deepEqual(pc.intersection(w.rings,grate.rings),[]);

const mapDir='public/maps/accra-v1/',bounds=source.auditBounds,seen=new Set(),roadClearance={},fixtureClearance={};
const inBounds=points=>[0,1].every(i=>Math.max(...points.map(p=>p[i]))>=bounds[i]&&Math.min(...points.map(p=>p[i]))<=bounds[i+2]);
function ringSamples(ring){
  return ring.slice(1).flatMap((b,i)=>{
    const a=ring[i],steps=Math.max(1,Math.ceil(distanceMetres(a,b)/.08));
    return Array.from({length:steps+1},(_,j)=>a.map((x,k)=>x+(b[k]-x)*j/steps));
  });
}
const walkSamples=walks.flatMap(w=>ringSamples(w.rings[0]));
const fixedSamples=[...fixtures,treeSolid].flatMap(f=>ringSamples(f.rings[0]));
let drainRoadOffset=Infinity,nearbyBuildingCount=0;
for(const file of (await readdir(new URL(mapDir,root))).filter(f=>/^source-(road|building)-\d+\.geojson\.gz$/.test(f)).sort()){
  for(const {id,geometry,properties} of JSON.parse(gunzipSync(await pinned(mapDir+file))).features){
    const {type,coordinates}=geometry;
    if(file.startsWith('source-building')){
      const b=authored.find(v=>v.id===id);
      if(b){assert.deepEqual(CIVIC_BUILDINGS.find(p=>p.id===id).rings,coordinates);seen.add(id);}
      for(const rings of type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[]){
        if(!inBounds(rings[0]))continue;
        nearbyBuildingCount++;
        for(const shape of [...walks,...fixtures,treeSolid])assert.deepEqual(pc.intersection(rings,shape.rings),[],`${id} intersects ${shape.id}`);
      }
      continue;
    }
    if(['path','pedestrian','steps','cycleway'].includes(properties.class))continue;
    for(const line of type==='LineString'?[coordinates]:type==='MultiLineString'?coordinates:[]){
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i];
        if(!inBounds([a,b]))continue;
        const width=roadWidth(properties.class);
        const clearance=p=>projectOnSegment(p,a,b).distance-width/2;
        roadClearance[id]=Math.min(roadClearance[id]??Infinity,...walkSamples.map(clearance));
        fixtureClearance[id]=Math.min(fixtureClearance[id]??Infinity,...fixedSamples.map(clearance));
        if(id===352410323)drainRoadOffset=Math.min(drainRoadOffset,clearance(grate.position));
      }
    }
  }
}
assert.equal(seen.size,3);
assert.ok(nearbyBuildingCount>4);
for(const id of [352410323,1535129607])assert.ok(Number.isFinite(roadClearance[id]));
assert.ok(Object.values(roadClearance).every(v=>v>.38),JSON.stringify(roadClearance));
assert.ok(Object.values(fixtureClearance).every(v=>v>.38),JSON.stringify(fixtureClearance));
assert.ok(drainRoadOffset> -3.45&&drainRoadOffset<-.3,'Flush drain must lie on the active road side');
const output={main,wing,rear,walks,route,activity,fixtures,tree,treeSolid,grate};
await save('public/game/kinbu-bend-data.js','// Offline construction from released native outlines and scoped historical views.\nexport const KINBU_BEND='+JSON.stringify(output)+';\n');
const proof={sourceFile,inputs,candidateDataThrough:candidate.providerDataThrough,yawResidualDegrees:yawResidual,
  sign:{...sign,offsetFromFacadeMetres:signFit.distance},gates:{east,west,openingMetres:distanceMetres(east.position,west.position)},
  tree:treeFit,grate:{...drain,offsetFromNominalEdgeMetres:drainRoadOffset},nearbyBuildingCount,
  roadClearanceMetres:roadClearance,fixtureClearanceMetres:fixtureClearance,walkElevation:elevation,
  nativePlateCount:seen.size,currentAppearanceAccepted:false,compoundAdmissionAdded:false};
await save('docs/realism/kinbu-bend-review.json',JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify({roads:roadClearance,fixtures:fixtureClearance,yawResidual,drainRoadOffset,sign:signFit.distance}));
