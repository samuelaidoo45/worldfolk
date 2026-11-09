import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {LANDS_FRONTAGE as site,LANDS_BOUNDARY as seed,landsBoundaryFrame,landsBoundarySolids,LANDS_PUBLIC_WALK as walk,LANDS_WALK_FRAME,landsWalkRing} from '../public/game/lands-frontage-data.js';
import {landsFenceTexture} from '../public/game/lands-boundary.js';
import {createLandsFrontage} from '../public/game/lands-frontage.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres,distanceMetres,projectOnSegment} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {precinctFloors,precinctPoint,validatedElevation} from '../public/game/precinct-navigation.js';
import {disposeScene} from '../public/game/render-utils.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
const report=JSON.parse(fs.readFileSync('docs/realism/areas/osu-civic-frontage-survey.json'));
const frame=landsBoundaryFrame(),at=(u,out=seed.outwardOffset)=>frame.at(u,out);
const vector=(point,y)=>{const[x,z]=areaLocal(site,point);return new T.Vector3(x,y,z);};

test('the visible pale portal follows the southern native projection, not the plain northern plate or an arbitrary offset',()=>{
 const {group}=createLandsFrontage(),geometry=group.children[0].geometry;
 const positions=geometry.attributes.position,colours=geometry.attributes.color,cream=new T.Color('#ede9dc');let matched=0;
 try{for(const i of geometry.index?.array||Array.from({length:positions.count},(_,i)=>i)){
  if(Math.abs(colours.getX(i)-cream.r)>1e-5||Math.abs(colours.getY(i)-cream.g)>1e-5||Math.abs(colours.getZ(i)-cream.b)>1e-5)continue;
  const p=offsetMetres(site.position,positions.getX(i),-positions.getZ(i));
  assert.ok(projectOnSegment(p,site.rings[0][3],site.rings[0][4]).distance<.04,'only a3cmfacade skin can leave the actual portal segment');matched++;
 }assert.equal(matched,18);}finally{disposeScene(group);}
});

test('selected historical fence retains uncertainty, partial scope and source binding, and avoids all native roads/buildings',()=>{
 assert.equal(seed.sourceId,site.sourceId);assert.equal(seed.referenceId,site.frontageReferenceId);
 assert.equal(seed.placementEstimated,true);assert.equal(seed.dimensionsEstimated,true);
 assert.equal(seed.currentAppearanceAccepted,false);assert.equal(seed.completePerimeterAccepted,false);assert.equal(seed.publicAdmissionGranted,false);
 const solids=landsBoundarySolids();assert.equal(solids.length,7);
 for(const solid of solids){
  assert.ok(solid.height<=2.2&&solid.height>2);assert.equal(solid.noDoor,true);
  for(const r of report.records)for(const f of r.fragments){
   const g=f.geometry;
   if(r.layer==='building')assert.deepEqual(pc.intersection(solid.rings,g.type==='Polygon'?[g.coordinates]:g.coordinates),[],r.key);
   else for(const line of g.type==='LineString'?[g.coordinates]:g.coordinates)for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);if(!L)continue;
    const width=(roadWidth(f.sourceProperties.class)+.6)/2,n=[-dy/L*width,dx/L*width];
    const ring=[offsetMetres(a,...n),offsetMetres(b,...n),offsetMetres(b,...n.map(v=>-v)),offsetMetres(a,...n.map(v=>-v)),offsetMetres(a,...n)];
    assert.deepEqual(pc.intersection(solid.rings,[ring]),[],r.key+' public road/path margin');
   }
  }
 }
});

test('selected fence blocks ground traversal, clears above its finite height and leaves the roadside approach continuous',()=>{
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});
 const u=(seed.span[0]+seed.span[1])/2,p=at(u);physics.refresh(p,true);
 assert.ok(physics.collision(p,.04,0)?.id.startsWith(site.id+':selected-fence'));
 assert.equal(physics.collision(p,.04,2.3),null);
 assert.equal(physics.moveWalker(at(u,seed.outwardOffset+1),at(u,seed.outwardOffset-1),0).blocked,true);
 let position=at(seed.span[0]+.5,seed.outwardOffset+1.2);
 for(let t=seed.span[0]+1;t<seed.span[1]-.5;t+=.3){const target=at(t,seed.outwardOffset+1.2),move=physics.moveWalker(position,target,0);assert.ok(distanceMetres(move.position,target)<.02);position=move.position;}
 assert.deepEqual(precinctFloors(p),[0],'no new walkable fence top, ground cover or doorway');
});

test('near and authored medium post tops/plinth align with the same geographic collider rings; original fence pixels are bounded/shared',()=>{
 const map=landsFenceTexture();assert.equal(map,landsFenceTexture());assert.equal(map.image.width,64);assert.equal(map.userData.shared,true);
 assert.ok(map.image.data.some((v,i)=>i%4===3&&v===0));
 for(const detail of['near','medium']){
  const {group}=createLandsFrontage(site,{detail});group.updateMatrixWorld(true);
  try{for(let j=0;j<seed.posts;j++){
   const u=seed.span[0]+j*(seed.span[1]-seed.span[0])/(seed.posts-1),p=at(u);
   const hits=new T.Raycaster(vector(p,seed.postHeight+.08),new T.Vector3(0,-1,0),0,.12).intersectObject(group,true);assert.ok(hits.length,'post '+j+' '+detail);assert.ok(Math.abs(hits[0].point.y-seed.postHeight)<.001);
  }}finally{disposeScene(group);}
 }
});

test('actual packed asset keeps every selected post top and plinth; absence of texture does not create a solid full-height fence wall',()=>{
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json')),entry=manifest.static[site.id];
 const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)),bytes=fs.readFileSync('public/game/assets/lods/'+entry.binary),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),group=new T.Group();
 for(const item of header.meshes)group.add(new T.Mesh(decodeLodGeometry(item.geometry,buffer),new T.MeshStandardMaterial({...item.material,side:T.DoubleSide})));group.updateMatrixWorld(true);
 try{
  for(let j=0;j<seed.posts;j++){
   const u=seed.span[0]+j*(seed.span[1]-seed.span[0])/(seed.posts-1);
   assert.ok(new T.Raycaster(vector(at(u),seed.postHeight+.08),new T.Vector3(0,-1,0),0,.12).intersectObject(group,true).length,'packed post '+j);
  }
  const p=at(13,seed.outwardOffset+2),normal=new T.Vector3(-frame.normal[0],0,frame.normal[1]);
  assert.equal(new T.Raycaster(vector(p,1.2),normal,0,3).intersectObject(group,true).length,0,'space between distant pickets stays visually open');
  assert.ok(new T.Raycaster(vector(p,.25),normal,0,3).intersectObject(group,true).length,'low masonry plinth stays closed');
 }finally{disposeScene(group);}
});


test('selected public walk has source-scoped estimated extents and clears the full native road/building envelope',()=>{
 const ring=landsWalkRing();assert.equal(ring.length,5);
 assert.equal(walk.sourceId,site.sourceId);assert.equal(walk.referenceId,site.frontageReferenceId);
 assert.equal(walk.placementEstimated,true);assert.equal(walk.currentAppearanceAccepted,false);
 assert.equal(walk.completeSidewalkAccepted,false);assert.equal(walk.publicAdmissionGranted,false);
 assert.ok(walk.span[0]>=seed.span[0]&&walk.span[1]<=seed.span[1]);
 assert.ok(walk.outwardOffset-walk.width/2>seed.outwardOffset+seed.postWidth/2);
 for(const r of report.records)for(const f of r.fragments){
  const g=f.geometry;
  if(r.layer==='building')assert.deepEqual(pc.intersection([ring],g.type==='Polygon'?[g.coordinates]:g.coordinates),[],r.key);
  else for(const line of g.type==='LineString'?[g.coordinates]:g.coordinates)for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);if(!L)continue;
   const width=(roadWidth(f.sourceProperties.class)+.6)/2,n=[-dy/L*width,dx/L*width];
   const road=[offsetMetres(a,...n),offsetMetres(b,...n),offsetMetres(b,...n.map(v=>-v)),offsetMetres(a,...n.map(v=>-v)),offsetMetres(a,...n)];
   assert.deepEqual(pc.intersection([ring],[road]),[],r.key+' road/path margin');
  }
 }
 const corners=[[-LANDS_WALK_FRAME.width/2,LANDS_WALK_FRAME.depth/2],[LANDS_WALK_FRAME.width/2,LANDS_WALK_FRAME.depth/2],[LANDS_WALK_FRAME.width/2,-LANDS_WALK_FRAME.depth/2],[-LANDS_WALK_FRAME.width/2,-LANDS_WALK_FRAME.depth/2]];
 corners.forEach(([x,z],i)=>assert.ok(distanceMetres(precinctPoint(LANDS_WALK_FRAME,x,z),ring[i])<.001));
});

test('public walk supports approach, walking, stationary rest, exit and old ground-height checkpoints without entering the compound',()=>{
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>[],isSourceLoaded:()=>true});
 const centre=at(23,walk.outwardOffset);physics.refresh(centre,true);
 let position=at(walk.span[0]-.5,walk.outwardOffset),elevation=0;
 for(let u=walk.span[0]+.125;u<=walk.span[1]+.5;u+=.25){
  const target=at(u,walk.outwardOffset),move=physics.moveWalker(position,target,elevation);
  assert.equal(move.blocked,false);assert.ok(distanceMetres(move.position,target)<.001);
  const expected=u<=walk.span[1]?walk.height:0;assert.ok(Math.abs(move.elevation-expected)<.001);
  assert.equal(validatedElevation(position,move.position,elevation,move.elevation),move.elevation);
  position=move.position;elevation=move.elevation;
 }
 const stopped=physics.moveWalker(centre,centre,walk.height);assert.equal(stopped.elevation,walk.height);
 assert.equal(validatedElevation(centre,centre,0,walk.height),walk.height,'old zero-height checkpoint can adopt reachable surface');
 assert.equal(validatedElevation(centre,centre,walk.height,3),null);
 assert.equal(physics.moveWalker(centre,at(23,seed.outwardOffset-1),walk.height).blocked,true,'solid boundary still excludes compound');
 assert.deepEqual(precinctFloors(at(23,walk.outwardOffset+walk.width)),[0],'no soil/tree/drain fill beyond selected patch');
});

test('near, authored medium and shipped walk surfaces agree with shared navigation without new draws or textures',()=>{
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json')),entry=manifest.static[site.id];
 const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)),bytes=fs.readFileSync('public/game/assets/lods/'+entry.binary),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
 for(const item of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(item.geometry,buffer),new T.MeshStandardMaterial({...item.material,side:T.DoubleSide})));
 for(const group of[createLandsFrontage(site).group,createLandsFrontage(site,{detail:'medium'}).group,packed]){
  group.updateMatrixWorld(true);
  try{for(const u of[walk.span[0]+.2,23,walk.span[1]-.2]){
   const p=at(u,walk.outwardOffset),hits=new T.Raycaster(vector(p,.15),new T.Vector3(0,-1,0),0,.2).intersectObject(group,true);
   assert.ok(hits.length,'rendered selected walk must exist');assert.ok(Math.abs(hits[0].point.y-walk.height)<.001);
   assert.ok(precinctFloors(p).includes(walk.height));
  }}finally{disposeScene(group);}
 }
 assert.equal(entry.draws,2);assert.ok(entry.nearVertices<=600);
});
