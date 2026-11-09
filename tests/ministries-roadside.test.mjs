import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import pc from 'polygon-clipping';import * as T from '../public/game/three.module.js';
import {MINISTRIES_COURTYARD as site,MINISTRIES_ROADSIDE as seed,ministriesRoadsidePoint as at,ministriesRoadsideRing,ministriesRoadsideCollider} from '../public/game/ministries-courtyard-data.js';
import {createMinistriesCourtyard} from '../public/game/ministries-courtyard.js';import {ministriesChainlinkTexture} from '../public/game/ministries-roadside.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';import {offsetMetres,distanceMetres} from '../public/game/motion.js';import {roadWidth} from '../public/game/street-safety.js';import {createBuildingPhysics} from '../public/game/building-physics.js';import {precinctFloors} from '../public/game/precinct-navigation.js';import {decodeLodGeometry} from '../public/game/lod-assets.js';import {disposeScene} from '../public/game/render-utils.js';
const report=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json'));
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
function corridors(row){const out=[];for(const f of row.fragments){const g=f.geometry;for(const line of g.type==='LineString'?[g.coordinates]:g.coordinates)for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);if(!L)continue;const width=(roadWidth(f.sourceProperties.class)+.6)/2,n=[-dy/L*width,dx/L*width];out.push([offsetMetres(a,...n),offsetMetres(b,...n),offsetMetres(b,...n.map(v=>-v)),offsetMetres(a,...n.map(v=>-v)),offsetMetres(a,...n)]);}}return out;}

test('selected chainlink retains its historical/native scope and clears every neighbouring road/path and building',()=>{
 assert.equal(seed.sourceId,site.sourceId);assert.equal(seed.referenceId,site.referenceIds[0]);assert.equal(seed.placementEstimated,true);assert.equal(seed.currentAppearanceAccepted,false);assert.equal(seed.completePerimeterAccepted,false);assert.equal(seed.publicAdmissionGranted,false);
 const ring=ministriesRoadsideRing();
 for(const r of report.records)if(r.layer==='building')for(const f of r.fragments)assert.deepEqual(pc.intersection([ring],f.geometry.coordinates),[],r.key);else for(const road of corridors(r))assert.deepEqual(pc.intersection([ring],[road]),[],r.key);
 for(const p of ring){const[x,z]=areaLocal(site,p);assert.ok(Math.abs(x)<site.width/2&&Math.abs(z)<site.depth/2,'streaming envelope includes fence without moving native anchor');}
});

test('selected finite fence blocks crossing, leaves the public-side path continuous and introduces no fence-top floor',()=>{
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});const p=at(0);physics.refresh(p,true);
 const collision=ministriesRoadsideCollider();assert.equal(collision.minHeight,0);assert.equal(collision.height,seed.height);assert.equal(collision.noDoor,true);
 assert.equal(physics.collision(p,.04,0)?.id,collision.id);assert.equal(physics.collision(p,.04,seed.height+.1),null);
 assert.equal(physics.moveWalker(at(0,23),at(0,21),0).blocked,true);
 let position=at(-5,23);for(let u=-4.75;u<=5;u+=.25){const target=at(u,23),m=physics.moveWalker(position,target,0);assert.equal(m.blocked,false);assert.ok(distanceMetres(m.position,target)<.001);position=m.position;}
 assert.deepEqual(precinctFloors(p),[0]);
 const texture=ministriesChainlinkTexture();assert.equal(texture,ministriesChainlinkTexture());assert.equal(texture.image.width,128);assert.equal(texture.image.height,64);assert.equal(texture.userData.shared,true);
 let opaque=0,clear=0;for(let i=3;i<texture.image.data.length;i+=4){if(texture.image.data[i]===0)clear++;else opaque++;}assert.ok(clear>opaque&&opaque>500,'permeable original diamond pattern, not an opaque wall');
});

test('the complete conflicting pavement estimate remains held and unrendered instead of being shifted or thin-clipped into the road',()=>{
 const hold=JSON.parse(fs.readFileSync('docs/realism/ministries-roadside.seed.json')).pavement;
 assert.equal(hold.status,'held-native-road-margin-conflict');assert.equal(hold.constructed,false);
 const road=report.records.find(r=>r.key==='road:'+hold.conflictingRoadId);assert.ok(road);
 assert.ok(corridors(road).some(ring=>pc.intersection([hold.ring],[ring]).length),'the retained original estimate actually conflicts');
 const {group}=createMinistriesCourtyard();group.updateMatrixWorld(true);
 try{for(const p of hold.ring.slice(0,-1)){assert.equal(new T.Raycaster(vector(p,.2),new T.Vector3(0,-1,0),0,.3).intersectObject(group,true).length,0);assert.deepEqual(precinctFloors(p),[0]);}}finally{disposeScene(group);}
});

test('near fence is transparent-patterned and the actual distant asset omits it instead of turning it into an opaque plane',()=>{
 const near=createMinistriesCourtyard().group,medium=createMinistriesCourtyard(undefined,{detail:'medium'}).group;
 try{assert.ok(near.children.some(m=>m.name===seed.id&&m.material.alphaTest===.5));assert.equal(medium.userData.distantThinFenceOmitted,true);assert.equal(medium.children.some(m=>m.name===seed.id),false);}finally{disposeScene(near);disposeScene(medium);}
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json')),e=manifest.static[site.id];assert.equal(e.nearVertices,112);assert.equal(e.nearDraws,3);assert.equal(e.vertices,108);assert.equal(e.draws,2);
 const h=JSON.parse(fs.readFileSync('public/game/assets/lods/'+e.json)),bytes=fs.readFileSync('public/game/assets/lods/'+e.binary),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
 for(const spec of h.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({...spec.material,side:T.DoubleSide})));packed.updateMatrixWorld(true);
 try{const from=vector(at(0,24),1),to=vector(at(0,20),1),direction=to.clone().sub(from).normalize();assert.equal(new T.Raycaster(from,direction,0,4).intersectObject(packed,true).length,0);}finally{disposeScene(packed);}
});
