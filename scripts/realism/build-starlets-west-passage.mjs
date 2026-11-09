import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {KINBU_BEND} from '../../public/game/kinbu-bend-data.js';
import {CIVIC_ROADSIDE_SURFACES,CIVIC_SOUTH_FRONTAGE} from '../../public/game/civic-roadside-map.js';
import {distanceMetres,offsetMetres,projectOnSegment} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';

const root=new URL('../../',import.meta.url),sourceFile='docs/realism/starlets-west-passage-source.json',inputs={};
async function pinned(file,expected){
  const bytes=await readFile(new URL(file,root)),sha=createHash('sha256').update(bytes).digest('hex');
  if(expected)assert.equal(sha,expected,file);
  inputs[file]=sha;
  return bytes;
}
const source=JSON.parse(await pinned(sourceFile));
const {origin,captures}=source;
for(const capture of captures)await pinned(capture.file,capture.sha256);
for(const file of ['public/game/civic-roadside-map.js','public/game/kinbu-bend-data.js','scripts/city/panorama-sightlines.mjs','docs/realism/map-source-candidate.json'])await pinned(file);
const toGeo=([x,y])=>offsetMetres(origin,x,y);
const toLocal=([x,y])=>[(x-origin[0])*111320*Math.cos(origin[1]*Math.PI/180),(y-origin[1])*111320];
const controls=Object.fromEntries(Object.entries(source.controls).map(([id,pixels])=>
  [id,fitPanoramaControl(captures.slice(1),pixels,{maximumResidualMetres:.2})]
));
const masonryEnd=toLocal(controls.wallEnd.position);
const poster=toLocal(controls.firstPoster.position),lastPoster=toLocal(controls.secondPoster.position);
const fenceWest=lastPoster.map((n,i)=>n+(n-poster[i])*.17);

const bend=KINBU_BEND.walks[1],ring=bend.rings[0];
const seam=[ring[7],ring[6]];
const newOutline=[seam[0],...source.curb.map(toGeo),...source.back.map(toGeo),seam[1],seam[0]];
const oldPath=CIVIC_ROADSIDE_SURFACES.find(s=>s.id==='south-public-path-0');
const clipped=pc.difference([newOutline],oldPath.rings);
assert.equal(clipped.length,1,'The new raised strip must remain connected after clipping against the older path');
const [rings]=clipped;
assert.deepEqual(pc.intersection(rings,bend.rings),[],'The pavement joint must be edge-to-edge');
assert.deepEqual(pc.intersection(rings,oldPath.rings),[],'Preserve the older public path without z-fighting');
assert.ok(seam.every(p=>rings[0].some(q=>p.every((n,i)=>n===q[i]))),'Both ends of the old pavement edge must be retained');
const walk={id:'starlets-west-passage-walk',position:toGeo([-54,-2]),rings,elevation:bend.elevation};

function strip(a,b,width){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  const normal=[-dy*width/(2*length),dx*width/(2*length)];
  const edge=(p,side)=>p.map((n,i)=>n+side*normal[i]);
  return [edge(a,1),edge(b,1),edge(b,-1),edge(a,-1),edge(a,1)].map(toGeo);
}
function fixture(id,a,b,width,height,kind){
  return {id:'starlets-west-passage-'+id,kind,a:toGeo(a),b:toGeo(b),width,height,rings:[strip(a,b,width)]};
}
const masonry=fixture('masonry',source.masonryStart,masonryEnd,.23,1.79,'wall');
const pickets=fixture('pickets',masonryEnd,fenceWest,.23,1.72,'pickets');
const posts=[masonryEnd,poster,lastPoster,fenceWest].map(([x,y],i)=>
  fixture('pier-'+i,[x-.16,y],[x+.16,y],.34,1.83,'pier')
);
const fixtures=[masonry,pickets,...posts];
const tree={id:'starlets-west-passage-boundary-tree',position:toGeo(source.tree),radius:.35,height:source.treeHeight,crownRadius:source.crownRadius};
const [tx,ty]=source.tree;
const treeSolid=fixture('boundary-tree',[tx-.35,ty],[tx+.35,ty],.7,tree.height*.4,'tree');
const [gx,gy]=toLocal(controls.largeGrate.position);
const grateRing=(start,end,width)=>strip([gx+start,gy+start*.145],[gx+end,gy+end*.145],width);
const grate={position:controls.largeGrate.position,rings:[grateRing(-.35,.35,.43)],
  bars:Array.from({length:5},(_,i)=>grateRing((i-2)*.115-.018,(i-2)*.115+.018,.35))};
assert.deepEqual(pc.intersection(walk.rings,grate.rings),[]);
assert.deepEqual(pc.intersection(walk.rings,treeSolid.rings),[]);
const route=[KINBU_BEND.route.at(-1),...source.route.map(toGeo),CIVIC_SOUTH_FRONTAGE.photo];
const roadClearance={},drainRoadOffset={},bounds=source.auditBounds;
const inBounds=points=>[0,1].every(i=>Math.max(...points.map(p=>p[i]))>=bounds[i]&&Math.min(...points.map(p=>p[i]))<=bounds[i+2]);
function samples(points){
  return points.slice(1).flatMap((b,i)=>{
    const a=points[i],steps=Math.max(1,Math.ceil(distanceMetres(a,b)/.25));
    return Array.from({length:steps+1},(_,j)=>a.map((n,k)=>n+(b[k]-n)*j/steps));
  });
}
const shapeSamples=[walk,...fixtures,treeSolid].flatMap(f=>samples(f.rings[0]));
const routeSamples=samples(route);
for(const shape of [...fixtures,treeSolid]){
  const hull=shape.rings[0].map(toLocal);
  for(const p of routeSamples){
    const [x,y]=toLocal(p),gap=.29;
    const walker=[[[x-gap,y-gap],[x+gap,y-gap],[x+gap,y+gap],[x-gap,y+gap],[x-gap,y-gap]]];
    assert.deepEqual(pc.intersection(walker,[hull]),[],`Public route crosses ${shape.id} at ${x.toFixed(2)}, ${y.toFixed(2)}`);
  }
}
const mapDir='public/maps/accra-v1/';
let nearbyBuildingCount=0;
for(const file of (await readdir(new URL(mapDir,root))).filter(f=>/^source-(road|building)-\d+\.geojson\.gz$/.test(f)).sort()){
  for(const {id,geometry,properties} of JSON.parse(gunzipSync(await pinned(mapDir+file))).features){
    const {type,coordinates}=geometry;
    if(file.startsWith('source-building')){
      for(const outline of type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[]){
        if(!inBounds(outline[0]))continue;
        nearbyBuildingCount++;
        for(const shape of [walk,...fixtures,treeSolid])assert.deepEqual(pc.intersection(outline,shape.rings),[],`Native plate ${id} intersects ${shape.id}`);
      }
      continue;
    }
    if(['path','pedestrian','steps','cycleway'].includes(properties.class))continue;
    for(const line of type==='LineString'?[coordinates]:type==='MultiLineString'?coordinates:[]){
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i];
        if(!inBounds([a,b]))continue;
        const margin=p=>projectOnSegment(p,a,b).distance-roadWidth(properties.class)/2;
        roadClearance[id]=Math.min(roadClearance[id]??Infinity,...shapeSamples.map(margin));
        drainRoadOffset[id]=Math.min(drainRoadOffset[id]??Infinity,margin(grate.position));
      }
    }
  }
}
assert.ok(nearbyBuildingCount>=2);
assert.ok(Object.hasOwn(roadClearance,352410323),'Audit must include the south Starlets carriageway');
assert.ok(Object.values(roadClearance).every(v=>v>.38),JSON.stringify(roadClearance));
assert.ok(Math.abs(drainRoadOffset[352410323])<.45,JSON.stringify(drainRoadOffset));
const save=(file,content)=>writeFile(new URL(file,root),content);
const runtime={walk,route,fixtures,tree,treeSolid,grate};
await save('public/game/starlets-west-passage-data.js','// Scoped historical pavement and boundary, checked against released road and building geometry.\nexport const STARLETS_WEST_PASSAGE='+JSON.stringify(runtime)+';\n');
const proof={sourceFile,inputs,controls,nearbyBuildingCount,roadClearanceMetres:roadClearance,grateRoadOffsetMetres:drainRoadOffset[352410323],
  routeLengthMetres:route.slice(1).reduce((total,p,i)=>total+distanceMetres(route[i],p),0),
  walkElevation:walk.elevation,nativeOwnershipChanges:0,currentAppearanceAccepted:false,compoundAdmissionAdded:false};
await save('docs/realism/starlets-west-passage-review.json',JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify({clearance:roadClearance,grateRoadOffset:proof.grateRoadOffsetMetres,length:proof.routeLengthMetres}));
