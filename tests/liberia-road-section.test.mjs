import {makeRoadPath} from '../public/game/traffic-routing.js';
import {readRoadGraph,createRouter} from '../public/game/osm-routing.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import {validateStyleMin} from '@maplibre/maplibre-gl-style-spec';
import {LIBERIA_ROAD_SECTION as profile} from '../public/game/liberia-road-section-data.js';
import {localRoadCompatible,localRoadSection,localRoadSpans,roadSpanRing,localRoadMapFeatures,offsetRoadCentre,localRoadLaneTarget} from '../public/game/local-road-section.js';
import {createRoadGeometry,roadPresentationGeometry,roadStrip} from '../public/game/road-geometry.js';
import {createStreetSafety} from '../public/game/street-safety.js';import {roadIntrusion,sidewalkMove} from '../public/game/pedestrian-paths.js';import {roadFeatures} from '../public/game/road-cache.js';import {cityMapStyle} from '../public/game/map-style.js';import {createCityLife} from '../public/game/city-life.js';import {distanceMetres,projectOnSegment,offsetMetres,bearingTo} from '../public/game/motion.js';import {validatedElevation} from '../public/game/precinct-navigation.js';import {planPixelPosition} from '../scripts/city/plan-road-review.mjs';import {auditGroundControl} from '../scripts/city/panorama-ground.mjs';
const line=profile.road.coordinates,[a,b]=profile.nativeSegment,at=t=>a.map((v,i)=>v+(b[i]-v)*t),feature={id:profile.road.id,properties:profile.road,geometry:{type:'LineString',coordinates:line}},roads=[{roadId:profile.road.id,line,width:11,roadClass:'primary'}],safe=()=>createStreetSafety({querySourceFeatures:()=>[feature]},{collision:()=>null});
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');

test('bounded road source preserves every native vertex, lane and direction while keeping historic and undated evidence separate',()=>{
 for(const[p,h]of Object.entries(profile.inputSha256))assert.equal(sha(p),h,p);
 const source=JSON.parse(fs.readFileSync('docs/realism/liberia-road-plan-source.json')),native=JSON.parse(fs.readFileSync(source.nativeSource)).ways.find(w=>w.osmId===profile.road.id);
 assert.deepEqual(line,native.coordinates);assert.equal(line.length,13);assert.equal(native.tags.lanes,'2');assert.equal(native.tags.oneway,'yes');assert.equal(profile.road.oneway,1);assert.equal(native.tags.width,undefined);assert.equal(profile.retainedDefaultWidth,11);assert.equal(localRoadCompatible(profile.mapRelease),true);assert.equal(localRoadCompatible({...profile.mapRelease,id:'prepared-v3'}),false);assert.equal(localRoadCompatible({...profile.mapRelease,sourceSha256:'0'.repeat(64)}),false);
 assert.deepEqual(profile.sections.map(s=>s.t),[0,.05,.1,.14,.17,.2,.4,.6,.7]);for(const s of profile.sections.filter(s=>s.t>=.17)){assert.ok(s.left<0&&s.right>0);assert.ok(s.width===undefined);assert.ok(s.right-s.left>5.8&&s.right-s.left<6);assert.ok(s.pixelSelectionOnlyAllowanceMetres>1.3);}
 for(const key of['sourceGeometryChanged','sourceVerticesAdded','wholeWayWidthOverridden','currentAppearanceAccepted','wholeRoadAccepted','northernJunctionConstructed','pavementConstructed','grassOrVergeInferred'])assert.equal(profile[key],false);
 assert.equal(profile.captureDate,null);assert.equal(profile.publicationDate,null);assert.equal(profile.uploadDate,null);assert.equal(profile.streetContextCaptureMonth,'2024-09');assert.equal(profile.groundHeight,0);
});
test('only the referenced interior native interval gets asymmetric geometry, with no guessed taper, whole-way override or foreign-road change',()=>{
 const spans=localRoadSpans(profile.road.id,a,b,11);assert.equal(spans.length,9);assert.deepEqual(spans.map(s=>[s.start,s.end]),[[0,.05],[.05,.1],[.1,.14],[.14,.17],[.17,.2],[.2,.4],[.4,.6],[.6,.7],[.7,1]]);
 for(const t of[.70001,.8,1])assert.equal(localRoadSection(profile.road.id,at(t)),null);
 for(const t of[.17,.19,.2,.3,.4,.5,.6,.7]){const s=localRoadSection(profile.road.id,at(t));assert.ok(s.width<6);assert.ok(s.offset<0,'physical centre moves toward the eastern median, left of the southeast-going native way');}
 assert.equal(localRoadSection(123,at(.4)),null);assert.equal(localRoadSection(profile.road.id,offsetMetres(at(.4),500,0)),null);
 for(const i of[8])assert.deepEqual(roadSpanRing(spans[i]),roadStrip(spans[i].a,spans[i].b,11));
 assert.deepEqual(localRoadSpans(1,a,b,11),[{a,b,start:0,end:1,width:11,referenceBounded:false}]);assert.equal(localRoadLaneTarget(1,at(.3),a,b,2,11),null);
});
test('the physical western and median edges have the correct geographic handedness in rendering and street warnings',()=>{
 const plan=JSON.parse(fs.readFileSync('docs/realism/liberia-approach-review.json')).roadPlanReview.registration,safety=safe();
 for(const pixel of[[533,518],[582,533]]){const p=planPixelPosition(plan,pixel),r=safety.at(p);assert.equal(r.roadId,profile.road.id);assert.ok(Math.abs(r.distance-r.width/2)<.15,'plan edge is on the matching physical road boundary');}
 const base=at(.4),section=localRoadSection(profile.road.id,base),centre=offsetRoadCentre(base,a,b,section.offset);assert.equal(safety.at(centre).onRoad,true);assert.ok(safety.at(centre).distance<.001);
 for(const offset of[section.left-.5,section.right+.5])assert.equal(safety.at(offsetRoadCentre(base,a,b,offset)).onRoad,false);
 for(const offset of[section.left+.3,section.right-.3])assert.equal(safety.at(offsetRoadCentre(base,a,b,offset)).onRoad,true);
 assert.equal(safety.at(at(.1)).width,localRoadSection(profile.road.id,at(.1)).width);assert.equal(safety.at(at(.8)).width,11);
});
test('public-side footsteps use the same corrected road envelope and existing client/server ground without introducing a raised visual-only floor',()=>{
 const step=(t,extra)=>{const base=at(t),s=localRoadSection(profile.road.id,base);return offsetRoadCentre(base,a,b,s.right+extra);},from=step(.27,1.2),to=step(.55,1.2),physics={move:(_a,b)=>({position:b,blocked:false})};
 assert.equal(roadIntrusion(from,roads),0);assert.equal(roadIntrusion(to,roads),0);const moved=sidewalkMove(from,to,physics,roads,0);assert.equal(moved.blocked,false);assert.ok(distanceMetres(moved.position,to)<.001);assert.equal(validatedElevation(from,to,0,0),0);
 assert.ok(roadIntrusion(at(.4),roads)>2);const refused=sidewalkMove(from,at(.4),physics,roads,0);assert.equal(refused.blocked,true);assert.equal(roadIntrusion(refused.position,roads),0);assert.equal(validatedElevation(from,refused.position,0,refused.elevation),0);
 const tree=JSON.parse(fs.readFileSync('docs/realism/liberia-verge-tree-source.json'));assert.equal(safe().at(tree.control.position).onRoad,false);assert.equal(roadIntrusion(tree.control.position,roads,.3),0);assert.equal(tree.constructed,false);
});
test('home, 2D and 3D road surfaces use bounded native geometry; old wide tiles are masked and unverified generic pavement is absent in the band',()=>{
 const prior=globalThis.location;globalThis.location={origin:'http://127.0.0.1:3002'};try{const style=cityMapStyle();assert.deepEqual(validateStyleMin(style),[]);assert.ok(style.layers.find(l=>l.id==='worldfolk-roads').filter.flat(Infinity).includes(String(profile.road.id)));assert.equal(style.sources['worldfolk-local-road-profiles'].data.features.filter(f=>f.properties.sourceId===profile.road.id).length,57);}finally{if(prior===undefined)delete globalThis.location;else globalThis.location=prior;}
 const features=localRoadMapFeatures();assert.equal(features.filter(f=>f.properties.referenceBounded).length,8);assert.equal(features.filter(f=>f.properties.referenceBounded&&f.properties.pavement).length,0);assert.equal(features.filter(f=>f.properties.nativeJoin).length,24);assert.ok(features.reduce((n,f)=>n+(f.geometry.type==='Polygon'?f.geometry.coordinates[0].length:f.geometry.coordinates.length),0)<1024);
 const presentation=roadPresentationGeometry([feature],at(.4));for(const f of features.filter(f=>f.properties.referenceBounded))assert.ok(presentation.some(p=>JSON.stringify(p.geometry)===JSON.stringify(f.geometry)));
 assert.equal(presentation.filter(f=>f.properties.roadMarking).length,1);for(const f of features.filter(f=>f.geometry.type==='Polygon'))for(const ring of f.geometry.coordinates){assert.deepEqual(ring[0],ring.at(-1));assert.ok(ring.flat().every(Number.isFinite));}
});
test('clipped vector features restore the complete original way for all simulation consumers without duplicate native IDs',()=>{
 const clipped={...feature,geometry:{type:'LineString',coordinates:[at(.3),at(.4)]}},map={querySourceFeatures:()=>[clipped,clipped]};const result=roadFeatures(map,3000);assert.equal(result.length,1);assert.equal(result[0].id,profile.road.id);assert.deepEqual(result[0].geometry.coordinates,line);assert.equal(result[0].properties.oneway,1);
});
test('a driver merges before the bounded section, traverses it on asphalt and exits without position resets or a fake native junction',()=>{
 let seeding=true;const physics={get count(){return seeding?1:0},collision:()=>null,vehicleCollision:()=>null,move:(_a,b)=>({position:b,blocked:false}),moveVehicle:(_a,b)=>({position:b,blocked:false})},seedOrigin=[-.18,5.56],seedFeatures=Array.from({length:6},(_,i)=>({id:'seed-'+i,properties:{class:'street'},geometry:{type:'LineString',coordinates:[offsetMetres(seedOrigin,i*25-60,-120),offsetMetres(seedOrigin,i*25-60,120)]}})),map={querySourceFeatures:()=>seeding?seedFeatures:[feature]},player=offsetMetres(at(.3),70,0),city=createCityLife(map,physics);
 // The synthetic grid supplies an isolated actor only; driving below uses the
 // real full native Liberia way and its actual shared model, not grid geometry.
 city.tick(0,offsetMetres(seedOrigin,0,0),3000);seeding=false;
 const npc=city.actors.find(a=>a.driving);assert.ok(npc);for(const other of city.actors)if(other!==npc)other.position=offsetMetres(player,2000,2000);
 const initialSection=localRoadSection(profile.road.id,at(.01));Object.assign(npc,{position:offsetRoadCentre(at(.01),a,b,initialSection.offset+initialSection.width*.23),line,index:1,direction:1,width:11,roadBaseWidth:11,roadOffset:0,side:11*.23,vehicle:'bus',heading:bearingTo(a,b),roadHeading:bearingTo(a,b),roadId:profile.road.id,maxSpeed:12,speed:0,pauseUntil:0,stalled:0,impactVelocity:null,retired:false,parked:false,cleared:false,layer:0});
 const safety=safe();let visited=0,exited=false;
 for(let i=1;i<=700;i++){const before=[...npc.position];city.tick(.05,player,3000+i*50);assert.ok(distanceMetres(before,npc.position)<1,'no body teleport on section/lane changes');const q=projectOnSegment(npc.position,a,b);if(q.t>.175&&q.t<.695){const road=safety.at(npc.position);assert.equal(road.onRoad,true);assert.ok(road.distance+1.16<road.width/2+.03,'full bus width stays on the corrected asphalt');for(const forward of[-3.48,3.48])for(const side of[-1.16,1.16]){const r=npc.heading*Math.PI/180,corner=offsetMetres(npc.position,Math.sin(r)*forward+Math.cos(r)*side,Math.cos(r)*forward-Math.sin(r)*side);assert.equal(safety.at(corner).onRoad,true,'all rotated bus corners stay on the shared road');}visited++;}if(q.t>.8){exited=true;break;}}
 assert.ok(visited>10);assert.equal(exited,true);assert.equal(npc.line,line);assert.equal(npc.index,1);assert.equal(npc.roadId,profile.road.id);
});
test('the fourth tree counterpart uses newly observed native frames and remains separate from any constructed tree or current-condition claim',()=>{
 const source=JSON.parse(fs.readFileSync('docs/realism/liberia-verge-tree-source.json'));assert.equal(new Set(source.cameras.map(c=>c.pano)).size,4);
 const audit=JSON.parse(fs.readFileSync('docs/realism/liberia-adjoining-source-review.json'));for(const[p,h]of Object.entries(audit.inputSha256)){if(!p.startsWith('.cache/'))assert.equal(sha(p),h,p);}assert.equal(audit.frames.length,4);assert.equal(audit.constructedJunction,false);assert.equal(audit.constructedTree,false);
 const fit=auditGroundControl(source.cameras,source.cameras.map(c=>c.rootPixel));assert.deepEqual(fit,source.control);assert.ok(fit.maxHorizontalResidualMetres<.14);assert.ok(fit.relativeHeightSpreadMetres<.21);
 for(const c of source.cameras){assert.deepEqual(c.viewport,[1106,902]);assert.deepEqual(c.pixelFrame.beforeViewport,c.viewport);assert.deepEqual(c.pixelFrame.afterViewport,c.viewport);assert.equal(c.captureMonth,'2024-09');assert.equal(c.captureDate,null);assert.equal(c.publicationDate,null);assert.equal(c.uploadDate,null);}
 assert.equal(source.cameras[3].headingDegrees,210);assert.equal(source.constructed,false);assert.equal(source.speciesIdentified,false);assert.equal(source.currentAppearanceAccepted,false);assert.equal(source.control.groundHeightAssigned,null);
});

test('the normal map draws the complete pinned profile once while legacy fixture maps retain the same pure geometry fallback',t=>{
 t.mock.method(performance,'now',()=>10000);let fixed,dynamic;const make=hasFixed=>({addSource(){},addLayer(){},querySourceFeatures:()=>[feature],getSource:id=>id==='worldfolk-local-road-profiles'?(hasFixed?{}:null):{setData:data=>{if(hasFixed)fixed=data;else dynamic=data;}}});
 createRoadGeometry(make(true)).update(at(.4));assert.equal(fixed.features.length,0,'fixed profile source is not redrawn as a conflicting dynamic road');createRoadGeometry(make(false)).update(at(.4));assert.ok(dynamic.features.length>0);assert.ok(dynamic.features.some(f=>f.geometry.type==='Polygon'));
});

test('taxi/tro-tro and auto-driving lanes follow the actual immutable road graph through the same bounded section without changing saved route progress',()=>{
 const bytes=fs.readFileSync('public/maps/accra-v1/graph.bin'),router=createRouter(readRoadGraph(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))),route=router.route(a,line.at(-1),'driving'),coordinates=route.geometry.coordinates,before=JSON.stringify(coordinates),safety=safe();let samples=0;
 for(const lane of[1.25,1.6,-.8]){const path=makeRoadPath(coordinates,lane),originalTotal=path.total;for(let d=0;d<=path.total;d+=.25){const point=path.at(d),q=projectOnSegment(point.position,a,b);if(q.t<.175||q.t>.695||q.distance>10)continue;samples++;assert.equal(safety.at(point.position).onRoad,true);for(const forward of[-3.48,3.48])for(const side of[-1.16,1.16]){const r=point.heading*Math.PI/180,corner=offsetMetres(point.position,Math.sin(r)*forward+Math.cos(r)*side,Math.cos(r)*forward-Math.sin(r)*side);assert.equal(safety.at(corner).onRoad,true,'routed bus corners stay on the corrected road');}assert.equal(validatedElevation(point.position,point.position,0,0,true),0);}
 assert.equal(path.total,originalTotal);assert.equal(path.preferredLane,lane);assert.equal(path.lane,lane);}
 assert.ok(samples>200);assert.equal(JSON.stringify(coordinates),before);
});
