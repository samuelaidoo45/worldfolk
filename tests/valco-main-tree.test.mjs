import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {VALCO_MAIN_TREE as tree} from '../public/game/valco-main-tree-data.js';
import {CIVIC_BUILDINGS} from '../public/game/independence-neighbourhood-map.js';
import {CIVIC_SITES,civicColliders,civicRoadClear} from '../public/game/independence-neighbourhood-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {offsetMetres,distanceMetres} from '../public/game/motion.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {floorHeight,validatedElevation,valcoMainTreeMoveClear} from '../public/game/precinct-navigation.js';
import {modelCost} from '../public/game/world-streaming.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>JSON.parse(fs.readFileSync(p)),site=CIVIC_SITES.find(s=>s.zone==='west-south');
const makePhysics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>read('tests/fixtures/independence-neighbourhood-context.json').buildings,isSourceLoaded:()=>true});
function packed(){const head=read('public/game/assets/lods/independence-west-south.json'),bytes=fs.readFileSync('public/game/assets/lods/independence-west-south.bin'),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),group=new T.Group();for(const mesh of head.meshes)group.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));return group;}
test('active tree remains an original historical estimate without promoting the rejected point fit or inventing a soil bed',()=>{
const review=read('docs/realism/valco-main-tree-review.json');for(const[file,hash]of Object.entries(review.inputs))assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,file);assert.equal(tree.runtimeActivated,true);assert.equal(tree.positionEstimated,true);assert.equal(tree.absoluteAccuracyMetres,null);assert.equal(tree.currentConditionAccepted,false);assert.equal(tree.privateAccessAdded,false);assert.equal(review.priorPointFitStillRejected,true);assert.equal(review.workHoldMaterialUnchanged,true);assert.ok(tree.sourceGaps.some(x=>x.includes('August 2024')));assert.equal(tree.height,14.7);
});
test('only unobserved roof-context openings are retired; native bodies, roofs and source identity remain',()=>{
const survey=read('docs/realism/osu-civic-roadside-survey.json');for(const id of [878693886,1215781786,1215781788,1215781790]){const b=CIVIC_BUILDINGS.find(b=>b.id===id),annotation=survey.roofOnlyBuildings.find(b=>b.sourceId===id);assert.equal(b.family,'mapped-context');assert.equal(b.facadesNeutral,true);assert.equal(b.preparedRoof,true);assert.match(b.appearanceEvidence,/hidden elevations unverified/);assert.match(annotation.facadeConstructionNote,/Neutral walls preserve native/);}
});
test('finite wood is shared once by the public scene and collision; branches do not become walls below their true height',()=>{
const colliders=civicColliders(site),p=makePhysics();p.refresh(tree.position,true);assert.ok(p.collision(tree.position,.05,0)?.id.includes(tree.id));for(const c of tree.colliders){assert.equal(colliders.filter(x=>x.id===c.id).length,1);assert.ok(c.height>c.minHeight&&c.height-c.minHeight<=.751);for(const b of CIVIC_BUILDINGS)if(c.minHeight<b.wallHeight)assert.deepEqual(pc.intersection(c.rings,b.rings),[]);}
const under=offsetMetres(tree.position,-1.8,0);p.refresh(under,true);assert.equal(p.collision(under,.1,0),null);assert.equal(floorHeight(under,0),0);assert.equal(p.collision(tree.position,.1,tree.height+.1),null);assert.ok(civicRoadClear(tree.position,.65));
});
test('real walker detours around the trunk and old blocked saves can leave without changing the shared floor',()=>{
const p=makePhysics(),at=(x,y)=>offsetMetres(tree.position,x,y),route=[at(-1.8,1.8),at(1.8,1.8),at(1.8,-1.8),at(-1.8,-1.8),at(-1.8,1.8)];let pos=route[0];for(const end of route.slice(1)){const start=pos;for(let i=1;i<=16;i++){const q=start.map((v,k)=>v+(end[k]-v)*i/16);p.refresh(pos,true);const moved=p.moveWalker(pos,q,0);assert.equal(moved.blocked,false);assert.equal(validatedElevation(pos,moved.position,0,moved.elevation),0);pos=moved.position;}}assert.ok(distanceMetres(pos,route[0])<1e-6);p.refresh(tree.position,true);const safe=p.findOpen(tree.position,.32);assert.equal(p.collision(safe,.32,0),null);assert.ok(distanceMetres(safe,tree.position)<2.401);
});
test('near and shipped tree wood match height and position, foliage bounds stay within the existing streamed site',()=>{
const roots=[createCivicNeighbourhood(site).group,packed()];try{for(const root of roots){root.updateMatrixWorld(true);assert.ok(modelCost(root).draws<=18);for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){const point=offsetMetres(tree.position,Math.cos(angle)*1,Math.sin(angle)*1),[x,z]=areaLocal(site,point),[X,Z]=areaLocal(site,tree.position);const direction=new T.Vector3(X-x,0,Z-z).normalize();const hit=new T.Raycaster(new T.Vector3(x,.4,z),direction,0,1.05).intersectObject(root,true)[0];assert.ok(hit&&hit.distance<.7,'visible trunk at physical base');}}
for(const spec of [tree.geometry,tree.groups.wood,tree.mediumGroups.leaf])for(let i=0;i<spec.positions.length;i+=3){const[x,z]=areaLocal(site,[spec.positions[i],spec.positions[i+2]]);assert.ok(Math.abs(x)<=site.width/2&&Math.abs(z)<=site.depth/2);assert.ok(spec.positions[i+1]>=0&&spec.positions[i+1]<=site.height);}
}finally{roots.forEach(disposeScene);}
});

test('shared movement rejects crossing the new trunk, permits old-save escape and never projects high wood to ground',()=>{
 const at=(x,y)=>offsetMetres(tree.position,x,y);assert.equal(validatedElevation(at(-2,0),at(2,0),0,0),null);assert.equal(validatedElevation(at(-2,2),at(2,2),0,0),0);assert.equal(validatedElevation(at(-2,0),tree.position,0,0,true),null);
 assert.equal(valcoMainTreeMoveClear(at(-2,0),at(2,0),15,15),true);assert.equal(valcoMainTreeMoveClear(at(-80,0),at(80,0),0,0),false);assert.equal(valcoMainTreeMoveClear(at(-80,30),at(80,30),0,0),true);
 const p=makePhysics();p.refresh(tree.position,true);const safe=p.findOpen(tree.position,.32);assert.equal(validatedElevation(tree.position,safe,0,0),0);assert.equal(valcoMainTreeMoveClear(tree.position,tree.position,0,0),false);
});
