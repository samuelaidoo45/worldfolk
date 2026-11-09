import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import polygonClipping from 'polygon-clipping';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
import {distanceMetres,offsetMetres,projectOnSegment} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';

const root=new URL('../../',import.meta.url),read=file=>readFile(new URL(file,root));
const save=(file,value)=>writeFile(new URL(file,root),value);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const inputs={};
async function checked(file,expected){
  const bytes=await read(file),hash=sha(bytes);
  if(expected)assert.equal(hash,expected,file);
  inputs[file]=hash;
  return bytes;
}
const sourcePath='docs/realism/kinbu-starlets-frontage-source.json';
const source=JSON.parse(await checked(sourcePath));
const candidate=JSON.parse(await checked(source.candidateMap));
const plan=JSON.parse(await checked(source.aerialContext)).frames.find(f=>f.id==='malam-awudu-plan-undated');
await checked(plan.file,plan.sha256);
for(const f of source.captures)await checked(f.file,f.sha256);
assert.equal(source.owner,2*source.osmWay);

const building=CIVIC_BUILDINGS.find(b=>b.id===source.owner);
const {wallHeight,roofRise,roofColor,frontFace,returnFace}=source.dimensions;
assert.equal(building.wallHeight,wallHeight);
assert.equal(building.roofRise,roofRise);
assert.equal(building.roofColor,roofColor);
assert.equal(building.sourceWallHeight,wallHeight+roofRise);
assert.equal(building.rings.length,1);
const [ring]=building.rings;
assert.equal(ring.length,9);
const [west,east,rearEast,innerRearEast,innerEast,innerWest,innerRearWest,rearWest]=ring;
const eastCorner=fitPanoramaControl(source.captures.slice(0,2),source.controls.eastCorner,{maximumResidualMetres:.3});
const cornerOffset=distanceMetres(eastCorner.position,east);
assert.ok(cornerOffset<=source.controls.permittedNativeOffsetMetres,'Photographed corner differs from the native plate');

const scale=111320*Math.cos(west[1]*Math.PI/180);
const local=([x,y])=>[(x-west[0])*scale,(y-west[1])*111320];
const geographic=([x,y])=>offsetMetres(west,x,y);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const delta=(a,b)=>a.map((v,i)=>v-b[i]);
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const length=Math.hypot(...local(east)),axis=local(east).map(v=>v/length),normal=[-axis[1],axis[0]];
const position=(u,v)=>geographic(axis.map((d,i)=>d*u+normal[i]*v));
const cut=delta(local(innerEast),local(innerWest));
const split=(front,rear)=>{
 const a=local(front),d=delta(local(rear),a),t=cross(delta(local(innerWest),a),cut)/cross(d,cut);
 assert.ok(t>0&&t<1,'Roof cut leaves the native return');
 return lerp(front,rear,t);
};
const westCut=split(west,rearWest),eastCut=split(east,rearEast);
const roofBar=[west,east,eastCut,westCut,west];
const roofReturns=[[eastCut,rearEast,innerRearEast,innerEast,eastCut],[westCut,innerWest,innerRearWest,rearWest,westCut]];
const parts=[roofBar,...roofReturns].map(r=>[r.map(local)]);
const area=r=>Math.abs(r.slice(1).reduce((sum,p,i)=>sum+cross(r[i],p),0))/2;
const remainder=polygonClipping.xor([ring.map(local)],polygonClipping.union(...parts)).flat().reduce((s,r)=>s+area(r),0);
const totalPartArea=parts.reduce((s,[r])=>s+area(r),0);
assert.ok(remainder<1e-5&&Math.abs(totalPartArea-area(ring.map(local)))<1e-5,'Roof split changes the native footprint');

const depth=Math.min(-dot(local(westCut),normal),-dot(local(eastCut),normal));
assert.ok(depth>12&&depth<16);
const roofInset=depth*.48/length;
const ridgeWest=lerp(lerp(west,westCut,.5),lerp(east,eastCut,.5),roofInset);
const ridgeEast=lerp(lerp(west,westCut,.5),lerp(east,eastCut,.5),1-roofInset);
const capHeight=.13,eave=wallHeight+capHeight,peak=wallHeight+roofRise;
const at=([x,y],height=eave)=>[x,height,y];
const W=at(west),E=at(east),S=at(eastCut),R=at(westCut),P=at(ridgeWest,peak),Q=at(ridgeEast,peak);
const roofTriangles=[[W,P,Q],[W,Q,E],[E,Q,S],[S,Q,P],[S,P,R],[R,P,W]];
const {start,end,inside,outside,elevation}=source.walk;
assert.ok(start>=1&&end<length-1&&inside>=.1&&outside-inside>=1.25&&elevation<.15);
const {westGround}=source;
const westFrames=westGround.frameIds.map(id=>source.captures.find(frame=>frame.id===id));
const fit=pixels=>fitPanoramaControl(westFrames,pixels.map(([x])=>x));
const turn=fit(westGround.turnPixels),returnControl=fit(westGround.returnPixels),drain=fit(westGround.drainPixels);
const groundUV=point=>[dot(local(point),axis),dot(local(point),normal)];
const returnLimit=westGround.outsideEdge.at(-1)[1];
const outerEdge=westGround.outsideEdge.map(([u,v])=>position(u,v));
const turnClearance=outerEdge.reduce((d,p,i)=>i?Math.min(d,projectOnSegment(turn.position,outerEdge[i-1],p).distance):d,Infinity);
const returnClearance=outerEdge.reduce((d,p,i)=>i?Math.min(d,projectOnSegment(returnControl.position,outerEdge[i-1],p).distance):d,Infinity);
assert.ok(turnClearance<.85&&returnClearance<.85,'Bounded return diverges from the curb controls');
const walk={id:'kinbu-starlets-frontage-walk',elevation,position:position((start+end)/2,(inside+outside)/2),
  rings:[[[start,inside],[end,inside],[end,outside],[start,outside],...westGround.outsideEdge,...westGround.insideEdge,[start,inside]]
    .map(([u,v])=>position(u,v))]};
const path=[start+.5,(start+end)/2,end-.5].map(u=>position(u,(inside+outside)/2));
const westPath=[path[0],...westGround.walkCentres.map(([u,v])=>position(u,v))];
const [drainU,drainV]=groundUV(drain.position);
const {width:grateWidth,depth:grateDepth}=westGround.grate;
const drainRing=(u,v,w,d)=>[[-w,-d],[w,-d],[w,d],[-w,d],[-w,-d]].map(([x,y])=>position(u+x/2,v+y/2));
const grate={position:drain.position,rings:[drainRing(drainU,drainV,grateWidth,grateDepth)],
  bars:Array.from({length:5},(_,i)=>drainRing(drainU+((i+.5)/5-.5)*grateWidth,drainV,.042,grateDepth*.9))};
assert.deepEqual(polygonClipping.intersection(grate.rings,walk.rings),[],'Grate should be on the road side of the curb');
const width=(bays,max)=>bays.reduce((previous,[a,b])=>{assert.ok(a>previous&&b>a&&b<max);return b;},0);
width(source.streetBays,length);
width(source.shortReturnBays,distanceMetres(east,rearEast));

const bounds=[-.19491,5.55052,-.19391,5.55121];
const within=points=>[0,1].every(k=>Math.max(...points.map(p=>p[k]))>=bounds[k]&&Math.min(...points.map(p=>p[k]))<=bounds[k+2]);
const mapRoot='public/maps/accra-v1/';
const shards=(await readdir(new URL(mapRoot,root))).filter(f=>/^source-(road|building)-\d+\.geojson\.gz$/.test(f)).sort();
assert.equal(shards.length,16);
let candidates=0,nativeFound=false,grateRoadOffset=Infinity;
const clearance=new Map();
for(const file of shards){
 for(const {id,geometry,properties} of JSON.parse(gunzipSync(await checked(mapRoot+file))).features){
  const {type,coordinates}=geometry;
  if(file.startsWith('source-building')){
   if(id===source.owner){assert.deepEqual(coordinates,building.rings);nativeFound=true;}
   for(const rings of type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[]){
    if(!within(rings[0]))continue;
    candidates++;
    assert.deepEqual(polygonClipping.intersection(rings,walk.rings),[],String(id));
   }
  }else if(!['path','pedestrian','steps','cycleway'].includes(properties.class)){
   for(const line of type==='LineString'?[coordinates]:type==='MultiLineString'?coordinates:[]){
    for(let i=1;i<line.length;i++){
     const a=line[i-1],b=line[i];
     if(!within([a,b]))continue;
     if(id===352410323)grateRoadOffset=Math.min(grateRoadOffset,projectOnSegment(grate.position,a,b).distance-roadWidth(properties.class)/2);
    const r=walk.rings[0];
     for(let j=1;j<r.length;j++){
      const p=r[j-1],q=r[j],steps=Math.max(1,Math.ceil(distanceMetres(p,q)/.06));
      for(let k=0;k<=steps;k++){
       const d=projectOnSegment(lerp(p,q,k/steps),a,b).distance-roadWidth(properties.class)/2;
       clearance.set(id,Math.min(clearance.get(id)??Infinity,d));
      }
     }
    }
   }
  }
 }
}
assert.ok(nativeFound&&candidates>0&&clearance.has(352410323));
assert.ok([...clearance.values()].every(d=>d>.38),'Pavement exceeds the protected road margin');

assert.ok(clearance.has(630245164),'Service lane must participate in pavement clearance');
assert.ok(grateRoadOffset> -3.3&&grateRoadOffset<0,'Flush grate must remain on the south road surface');
const layout={sourceId:source.owner,frontFace,returnFace,roofTriangles,roofBar,roofReturns,capHeight,streetBays:source.streetBays,shortReturnBays:source.shortReturnBays,walk,path,westPath,grate};
const proof={sourcePath,inputs,candidateDataThrough:candidate.providerDataThrough,corner:{...eastCorner,native:east,offsetMetres:cornerOffset},
  wallHeight,peak,frontageMetres:length,roofSplitDifferenceSquareMetres:remainder,pavementMetres:end-start,pavementWidthMetres:outside-inside,
  westReturn:{returnDepthMetres:-returnLimit,turn,returnControl,turnClearance,returnClearance,
    grate:{...drain,roadEdgeOffsetMetres:grateRoadOffset,width:grateWidth,depth:grateDepth},treesPlaced:0},
  nativeBuildingCandidates:candidates,clearanceMetres:Object.fromEntries([...clearance].map(([id,d])=>[id,+d.toFixed(3)])),
  authoredEstimatedBuildings:1,currentAppearanceAccepted:false,privateAccess:false};
await save('public/game/kinbu-starlets-data.js','// Prepared from the scoped historical frontage and released native outline.\nexport const KINBU_STARLETS='+JSON.stringify(layout)+';\n');
await save('docs/realism/kinbu-starlets-frontage-review.json',JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify({cornerOffset,frontageMetres:length,clearance:proof.clearanceMetres}));
