import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import pc from 'polygon-clipping';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {prepareNativeHipRoof} from './native-hip-roof.mjs';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
import {distanceMetres,projectOnSegment} from '../../public/game/motion.js';
import {roadWidth} from '../../public/game/street-safety.js';

const root=new URL('../../',import.meta.url);
const sourceFile='docs/realism/kinbu-neighbour-source.json',inputs={};
const write=(file,value)=>writeFile(new URL(file,root),value);
async function pinned(file,expected){
  const bytes=await readFile(new URL(file,root));
  const sha=createHash('sha256').update(bytes).digest('hex');
  if(expected)assert.equal(sha,expected,file);
  inputs[file]=sha;
  return bytes;
}
const source=JSON.parse(await pinned(sourceFile));
const {frontId,rearId}=source;
assert.deepEqual([frontId,rearId],source.osmWays.map(id=>id*2));
for(const frame of source.captures)await pinned(frame.file,frame.sha256);
const candidate=JSON.parse(await pinned('docs/realism/map-source-candidate.json'));
await pinned('public/game/independence-neighbourhood-map.js');
const [front,rear]=[frontId,rearId].map(id=>CIVIC_BUILDINGS.find(b=>b.id===id));
assert.equal(front.zone,'east-north');
assert.equal(rear.zone,'east-south');
for(const b of [front,rear]){
  assert.equal(b.sourceWallHeight,4.5);
  assert.equal(b.wallHeight+b.roofRise,4.5);
  assert.equal(b.currentAppearanceVerified,false);
}

const {streetFace,roofSplitMetres,wallFrontStart,wallFrontEnd}=source.dimensions;
const [a,b]=front.rings[0].slice(streetFace,streetFace+2).reverse();
const sx=111320*Math.cos(a[1]*Math.PI/180),sy=111320;
const e=(b[0]-a[0])*sx,n=(b[1]-a[1])*sy,length=Math.hypot(e,n),axis=[e/length,n/length],normal=[axis[1],-axis[0]];
const uv=([lng,lat])=>{
  const x=(lng-a[0])*sx,y=(lat-a[1])*sy;
  return [x*axis[0]+y*axis[1],x*normal[0]+y*normal[1]];
};
const geo=([u,v])=>[a[0]+(u*axis[0]+v*normal[0])/sx,a[1]+(u*axis[1]+v*normal[1])/sy];
const bounds=(x0,y0,x1,y1)=>[[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]]];
const native=front.rings.map(r=>r.map(uv));
const roofSections=[bounds(-1,roofSplitMetres,length+1,1),bounds(-1,-35,length+1,roofSplitMetres)]
  .flatMap(box=>pc.intersection(native,box));
const ringArea=ring=>Math.abs(ring.slice(1).reduce((sum,p,i)=>sum+ring[i][0]*p[1]-ring[i][1]*p[0],0))/2;
assert.equal(roofSections.length,2);
const partitionError=pc.xor(native,pc.union(...roofSections)).flat().reduce((sum,r)=>sum+ringArea(r),0);
assert.ok(partitionError<.00001,'Roof sections must retain the entire original plate');
const roofFor=(b,rings)=>prepareNativeHipRoof({...b,rings,roofRise:b.roofRise-.1});
const triangles=parts=>parts.flatMap(r=>[...r.surfaceTriangles,...r.capTriangles]);
const frontRoof=triangles(roofSections.map(rings=>roofFor(front,rings.map(r=>r.map(geo)))));
const rearRoof=triangles([roofFor(rear,rear.rings)]);
assert.ok(Math.max(...frontRoof.flat().map(p=>p[1]))<=4.5&&Math.max(...rearRoof.flat().map(p=>p[1]))<=4.5);
assert.ok(wallFrontStart>0&&wallFrontEnd<length&&wallFrontEnd-wallFrontStart>39);

function control(name,maximumResidualMetres=.4){
  const picks=source.controls[name];
  const frames=picks.map(([id])=>source.captures.find(f=>f.id===id));
  return fitPanoramaControl(frames,picks.map(([,x])=>x),{maximumResidualMetres});
}
const facade=control('frontEast'),[frontOffset,faceResidual]=uv(facade.position);
assert.ok(Math.abs(frontOffset)<1.2&&Math.abs(faceResidual)<.5,'Photographed front does not bind to the native street face');
const {pavement}=source;
const walk={id:'kinbu-neighbour-paved-apron',position:geo([23,2.4]),elevation:pavement.elevation,rings:[pavement.outline.map(geo)]};
const trees=source.trees.map(({controlName,radius,height,crownRadius})=>{
  const fit=control(controlName);
  assert.ok(fit.independentThirdRay);
  const [u,v]=uv(fit.position);
  const ring=bounds(u-radius,v-radius,u+radius,v+radius)[0].map(geo);
  assert.deepEqual(pc.difference([ring],walk.rings),[],'Tree base must fit on the apron');
  return {id:'kinbu-apron-tree-'+controlName,position:fit.position,radius,height,crownRadius,rings:[ring],fit};
});
const drain=control('drain'),[du,dv]=uv(drain.position),grate={position:drain.position,
  rings:bounds(du-.32,dv-.2,du+.32,dv+.2).map(r=>r.map(geo)),
  bars:Array.from({length:5},(_,i)=>{const u=du+(i-2)*.112;return bounds(u-.02,dv-.18,u+.02,dv+.18)[0].map(geo);})};
assert.deepEqual(pc.intersection(grate.rings,walk.rings),[],'Grate is outside the raised paving');
const route=pavement.route.map(geo);
assert.ok(route.every(p=>pc.intersection(walk.rings,bounds(...uv(p).map(x=>x-.16),...uv(p).map(x=>x+.16)).map(r=>r.map(geo))).length));
const activity={id:'kinbu-neighbour-street-watch',kind:'watch',label:'Watch Starlets ’91 Road',
  position:route[2],target:geo([23,-.4]),elevation:walk.elevation,
  text:'Watch from the paved Starlets roadside. The louvred wing, shade trees and curb follow August 2024 imagery. Stop watching whenever you choose.'};

const mapDir='public/maps/accra-v1/',clip=[-.19538,5.55073,-.19459,5.55144],seen=new Set(),clearance={};
const insideExtent=points=>[0,1].every(k=>Math.max(...points.map(p=>p[k]))>=clip[k]&&Math.min(...points.map(p=>p[k]))<=clip[k+2]);
const samples=walk.rings[0].slice(1).flatMap((b,i)=>{
  const a=walk.rings[0][i],steps=Math.ceil(distanceMetres(a,b)/.1);
  return Array.from({length:steps+1},(_,j)=>a.map((x,k)=>x+(b[k]-x)*j/steps));
});
let nearbyBuildingCount=0,drainRoadOffset=Infinity;
for(const file of (await readdir(new URL(mapDir,root))).filter(f=>/^source-(road|building)-\d+\.geojson\.gz$/.test(f)).sort()){
  for(const {id,geometry,properties} of JSON.parse(gunzipSync(await pinned(mapDir+file))).features){
    const {type,coordinates}=geometry;
    if(file.startsWith('source-building')){
      const b=[front,rear].find(v=>v.id===id);
      if(b){assert.deepEqual(b.rings,coordinates);seen.add(id);}
      for(const rings of type==='Polygon'?[coordinates]:type==='MultiPolygon'?coordinates:[]){
        if(!insideExtent(rings[0]))continue;
        nearbyBuildingCount++;
        assert.deepEqual(pc.intersection(rings,walk.rings),[],String(id));
      }
      continue;
    }
    if(['path','pedestrian','steps','cycleway'].includes(properties.class))continue;
    for(const line of type==='LineString'?[coordinates]:type==='MultiLineString'?coordinates:[]){
      for(let i=1;i<line.length;i++){
        const a=line[i-1],b=line[i];
        if(!insideExtent([a,b]))continue;
        const halfWidth=roadWidth(properties.class)/2;
        const d=p=>projectOnSegment(p,a,b).distance-halfWidth;
        const clearanceMetres=Math.min(...samples.map(d));
        clearance[id]=Math.min(clearance[id]??Infinity,clearanceMetres);
        if(id===352410323)drainRoadOffset=Math.min(drainRoadOffset,d(grate.position));
      }
    }
  }
}
assert.equal(seen.size,2);
assert.ok(nearbyBuildingCount>3&&[352410323,630245164].every(id=>Number.isFinite(clearance[id])));
assert.ok(Object.values(clearance).every(v=>v>.38),'Apron crosses a mapped road margin');
assert.ok(drainRoadOffset> -2.4&&drainRoadOffset<0,'Flush grate must remain on the south road surface');

const streetBays=Array.from({length:15},(_,i)=>{
  const width=(wallFrontEnd-wallFrontStart)/15;
  // The renderer's native face runs west to east.
  const start=length-wallFrontEnd+i*width;
  return [start+.075,start+width-.075];
});
const output={frontId,rearId,streetFace,streetBays,frontRoof,rearRoof,walk,route,activity,grate,
  trees:trees.map(({fit,...tree})=>tree)};
await write('public/game/kinbu-neighbour-data.js','// Offline native geometry and bounded August 2024 streetscape estimates.\nexport const KINBU_NEIGHBOUR='+JSON.stringify(output)+';\n');
const proof={sourceFile,inputs,candidateDataThrough:candidate.providerDataThrough,frontId,rearId,partitionError,
  frontFit:{...facade,alongMetres:frontOffset,faceOffsetMetres:faceResidual},frontRoofTriangles:frontRoof.length,rearRoofTriangles:rearRoof.length,
  nearbyBuildingCount,walkLengthMetres:source.pavement.outline[1][0]-source.pavement.outline[0][0],walkElevation:walk.elevation,
  clearanceMetres:clearance,grate:{...drain,roadEdgeOffsetMetres:drainRoadOffset},trees:trees.map(t=>({id:t.id,...t.fit})),
  acceptedBuildingsAdded:0,currentAppearanceAccepted:false,privateAdmission:false};
await write('docs/realism/kinbu-neighbour-review.json',JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify({clearance:proof.clearanceMetres,grate:drainRoadOffset,trees:trees.length}));
