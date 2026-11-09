import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {bearingTo,distanceMetres,projectOnSegment} from '../../public/game/motion.js';

const root=new URL('../../',import.meta.url);
const sourceFile='docs/realism/valco-pwd-booth-source.json',inputs={};
async function readPinned(file,expected){
 const bytes=await readFile(new URL(file,root)),digest=createHash('sha256').update(bytes).digest('hex');
 if(expected)assert.equal(digest,expected,file);
 inputs[file]=digest;
 return bytes;
}
const load=async file=>JSON.parse(await readPinned(file));
const source=await load(sourceFile);
const gate=await load('docs/realism/valco-pwd-gate-source.json');
const walk=await load('docs/realism/valco-pwd-link-source.json');
const gateReview=await load('docs/realism/valco-pwd-gate-review.json');
const picks=Object.values(source.controls).flat();
const relevant=new Set(picks.map(([id])=>id));
const frames=new Map();
for(const frame of [...source.captures,...[...gate.captures,...walk.captures].filter(f=>relevant.has(f.id))]){
 const {width,height}=captureDimensions(await readPinned(frame.file,frame.sha256));
 assert.deepEqual(frame.viewport,[width,height],frame.id);
 frames.set(frame.id,frame);
}
const controls=Object.fromEntries(Object.entries(source.controls).map(([id,pixels])=>[
 id,fitPanoramaControl(pixels.map(([frame])=>frames.get(frame)),pixels.map(([,x])=>x),{maximumResidualMetres:.35})
]));
const native=[];
for(const file of [source.activeTile,source.candidateTile]){
 const {features}=JSON.parse(gunzipSync(await readPinned(file)));
 const records=features.filter(f=>f.id===source.westSourceId);
 assert.equal(records.length,1,file);
 assert.equal(records[0].geometry.type,'Polygon');
 native.push(records[0]);
}
assert.equal(native[1].properties.osm_id,source.westNativeWayId);
assert.equal(native[1].properties.osm_type,'way');
assert.deepEqual(native[0].geometry,native[1].geometry);
const [rings]=native.map(f=>f.geometry.coordinates);
const nearest=(p,ring)=>Math.min(...ring.slice(1).map((q,i)=>projectOnSegment(p,ring[i],q).distance));
const wallWidth=distanceMetres(controls.westNorth.position,controls.westSouth.position);
const west={
 sourceId:source.westSourceId,osmId:source.westNativeWayId,activeAndCandidateMatch:true,
 northCornerDistanceMetres:nearest(controls.westNorth.position,rings[0]),
 southCornerDistanceMetres:nearest(controls.westSouth.position,rings[0]),
 estimatedVisibleWidthMetres:wallWidth,nativeRoadsideEdgeMetres:distanceMetres(rings[0][0],rings[0][1]),
 fullFootprintAccepted:false,stairsPlaced:false
};
assert.ok(west.northCornerDistanceMetres<.5&&west.southCornerDistanceMetres>5);
const [south,north]=[controls.boothSouth.position,controls.boothNorth.position];
const booth={front:[south,north],depth:source.estimatedBooth.depth,
 frontWidth:distanceMetres(south,north),intoCompound:(bearingTo(south,north)+90)%360,...source.estimatedBooth};
assert.ok(booth.frontWidth>5.8&&booth.frontWidth<6.9);
const rearEaveFromFront=nearest(controls.boothRearSouthEave.position,[south,north]);
assert.ok(rearEaveFromFront>2.5&&rearEaveFromFront<4);
const pedestrian={from:gateReview.controls.inNorth.position,to:controls.pedestrianPier.position};
pedestrian.pierSpacing=distanceMetres(pedestrian.from,pedestrian.to);
assert.ok(pedestrian.pierSpacing>1.05&&pedestrian.pierSpacing<1.5);
const report={sourceFile,inputs,controls,west,booth:{...booth,rearEaveFromFront,depthEstimated:true},
 pedestrian,currentAppearanceAccepted:false,privateAccessAdded:false,held:source.held};
await writeFile(new URL('docs/realism/valco-pwd-booth-review.json',root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({west,booth,pedestrian}));
