import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import{createHash}from'node:crypto';
import * as T from '../public/game/three.module.js';
import {VALCO_SUPERMARKET_MAIN as main} from '../public/game/valco-supermarket-main-data.js';
import {CIVIC_SITES,CIVIC_BUILDINGS,civicColliders,civicLocal} from '../public/game/independence-neighbourhood-data.js';
import {createCityLandmark} from '../public/game/city-landmarks.js';import{disposeScene}from'../public/game/render-utils.js';import{decodeLodGeometry}from'../public/game/lod-assets.js';
import{createBuildingPhysics}from'../public/game/building-physics.js';import{distanceMetres}from'../public/game/motion.js';import{areaInside}from'../public/game/mahama-neighbourhood-data.js';
const site=CIVIC_SITES.find(s=>s.zone==='west-south'),context=JSON.parse(fs.readFileSync('tests/fixtures/independence-neighbourhood-context.json'));
const centre=r=>r.slice(0,-1).reduce((p,q)=>p.map((v,k)=>v+q[k]/(r.length-1)),[0,0]);
function packed(){const f='public/game/assets/lods/'+site.id,header=JSON.parse(fs.readFileSync(f+'.json')),bytes=fs.readFileSync(f+'.bin'),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),group=new T.Group();for(const item of header.meshes)group.add(new T.Mesh(decodeLodGeometry(item.geometry,buffer),new T.MeshBasicMaterial({side:item.material.side})));return group;}
export function supermarketLegacyPoint(){return centre(main.supplement[0].rings[0]);}
test('runtime supplement retains original native records, bounded roof and pinned source provenance',()=>{
 const review=JSON.parse(fs.readFileSync('docs/realism/valco-supermarket-main-runtime-review.json'));
 for(const[file,sha]of Object.entries(review.inputs))assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),sha,file);
 assert.equal(createHash('sha256').update(fs.readFileSync(review.output)).digest('hex'),review.outputSha256);
 assert.deepEqual(main.fragmentIds,[1762890730,1762890722]);
 for(const id of main.fragmentIds){const b=CIVIC_BUILDINGS.find(b=>b.id===id),s=civicColliders(site).find(c=>c.id==='civic:'+id);assert.equal(b.sourceWallHeight,4.5);assert.deepEqual(b.rings,main.rawNativeRecords.find(n=>n.id===id).rings);assert.deepEqual(s.rings,main.nativeCollisionParts[id][0]);assert.equal(s.height,main.peakHeight);}
 for(const c of main.colliders){const all=civicColliders(site).filter(s=>s.id===c.id);assert.equal(all.length,1);const {bounds,...spec}=all[0];assert.deepEqual(spec,c);assert.ok(bounds.length===4&&bounds.every(Number.isFinite));assert.equal(c.noDoor,true);}
 assert.equal(main.publicAdmissionGranted,false);assert.equal(main.currentAppearanceAccepted,false);assert.equal(main.wholePropertyAccepted,false);
});
test('near and shipped roofs preserve the connected envelope, northern band and independent rear native solid',()=>{
 const groups=[createCityLandmark(site).group,packed()];
 try{for(const group of groups){group.updateMatrixWorld(true);
  for(const tri of main.roof.surfaceTriangles){const at=[0,2].map(k=>tri.reduce((n,p)=>n+p[k]/3,0)),expected=tri.reduce((n,p)=>n+p[1]/3,0),[x,z]=civicLocal(site,at);
   const hits=new T.Raycaster(new T.Vector3(x,expected+.03,z),new T.Vector3(0,-1,0),0,.06).intersectObject(group,true);assert.ok(hits.some(h=>Math.abs(h.point.y-expected)<.001),'roof triangle centroid');
  }
  for(const tri of main.roof.stepTriangles){
   const pts=tri.map(p=>{const[x,z]=civicLocal(site,[p[0],p[2]]);return new T.Vector3(x,p[1],z);}),mid=pts.reduce((a,p)=>a.add(p),new T.Vector3()).multiplyScalar(1/3),normal=new T.Vector3().crossVectors(pts[1].clone().sub(pts[0]),pts[2].clone().sub(pts[0])).normalize();
   const hits=new T.Raycaster(mid.clone().addScaledVector(normal,.03),normal.clone().negate(),0,.06).intersectObject(group,true);assert.ok(hits.some(h=>Math.abs(h.distance-.03)<.001),'closed internal roof step');
  }
  const at=centre(main.band.rings[0]),[x,z]=civicLocal(site,at),hit=new T.Raycaster(new T.Vector3(x,3.5,z),new T.Vector3(0,-1,0),0,1).intersectObject(group,true)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-main.band.height)<.001);
  const rear=CIVIC_BUILDINGS.find(b=>b.id===main.neutralRearSourceId),[rx,rz]=civicLocal(site,centre(rear.rings[0])),rearHit=new T.Raycaster(new T.Vector3(rx,5,rz),new T.Vector3(0,-1,0),0,1).intersectObject(group,true)[0];assert.ok(rearHit);assert.ok(Math.abs(rearHit.point.y-rear.wallHeight)<.001);
 }}finally{groups.forEach(disposeScene);}
});
test('new historical body is closed to walkers and vehicles; old ground saves escape within the authoritative recovery limit',()=>{
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true}),inside=supermarketLegacyPoint();
 assert.equal(areaInside(inside,main.bodyRings),true);p.refresh(inside,true);assert.equal(p.vehicleCollision(inside,0,'car'),true);assert.equal(p.collision(inside,.28,0)?.id,main.supplement[0].id);
 const open=p.findOpen(inside,.7);assert.ok(distanceMetres(inside,open)>0);assert.ok(distanceMetres(inside,open)<35);assert.equal(p.collision(open,.7,0),null);assert.equal(areaInside(open,main.bodyRings),false);
 const blocked=p.moveWalker(open,inside,0);assert.equal(blocked.blocked,true);assert.ok(distanceMetres(blocked.position,inside)>.28);assert.equal(p.collision(blocked.position,.28,0),null);
 for(const fin of main.fins){const at=centre(fin.rings[0]);p.refresh(at,true);assert.ok(p.collision(at,.01,0));}
});

test('unobscured historical north view has four separate glazed columns and two transoms per column',()=>{
 const source=JSON.parse(fs.readFileSync('docs/realism/valco-supermarket-frontage-source.json'));
 assert.equal(source.observations.north.glazedColumns,4);assert.equal(main.fins.length,3);
 for(const c of source.captures){assert.equal(c.captureMonth,'2018-11');assert.equal(c.publicationDate,null);assert.equal(c.uploadDate,null);assert.equal(createHash('sha256').update(fs.readFileSync(c.file)).digest('hex'),c.sha256);}
 assert.equal(source.observations.entrance.registeredGroundOutline,false);assert.match(source.observations.entrance.hold,/reconcile/i);
 const group=createCityLandmark(site).group;
 try{
  group.updateMatrixWorld(true);
  const [A,B]=main.northEdge.map(p=>civicLocal(site,p)),dx=B[0]-A[0],dz=B[1]-A[1],length=Math.hypot(dx,dz),ring=CIVIC_BUILDINGS.find(b=>b.id===main.sourceId).rings[0].map(p=>civicLocal(site,p));
  const sign=Math.sign(ring.slice(1).reduce((n,p,i)=>n+ring[i][0]*p[1]-p[0]*ring[i][1],0)),normal=new T.Vector3(dz/length*sign,0,-dx/length*sign);
  const D=main.finDimensions,edges=[D.windowBounds[0],...D.fractions,D.windowBounds[1]],glass=new T.Color('#526573').toArray(),paint=new T.Color(main.wallColour).toArray();
  const ray=(fraction,height)=>{
   const p=new T.Vector3(A[0]+dx*fraction,height,A[1]+dz*fraction).addScaledVector(normal,.08);
   const hit=new T.Raycaster(p,normal.clone().negate(),0,.09).intersectObject(group,true)[0];assert.ok(hit,'frontage ray '+fraction+' '+height);
   const a=hit.object.geometry.attributes.color;return [a.getX(hit.face.a),a.getY(hit.face.a),a.getZ(hit.face.a)];
  };
  for(let i=1;i<edges.length;i++){
   const f=(edges[i-1]+edges[i])/2;assert.ok(ray(f,.9).every((v,k)=>Math.abs(v-glass[k])<1e-5),'each glass column exists');
   for(const y of D.transoms)assert.ok(ray(f,y).every((v,k)=>Math.abs(v-paint[k])<1e-5),'each transom lies in front of glass');
  }
  const maps=[];group.traverse(o=>{if(o.material?.map?.name==='worldfolk-original-starlets-dated-lettering')maps.push(o.material.map);});
  assert.equal(maps.length,1);assert.equal(maps[0].image.width,256);assert.equal(maps[0].image.height,112);assert.equal(maps[0].userData.shared,true);assert.deepEqual(Array.from(maps[0].image.data.slice(32*256*4,32*256*4+4)),[161,41,39,255]);
 }finally{disposeScene(group);}
});

test('eastern four-column facade stays on the existing wall and its projecting fins block walkers and vehicles',()=>{
 const E=main.eastFrontage,prepared=JSON.parse(fs.readFileSync('.cache/city-valco-main/prepared.json'));
 assert.ok(prepared.eastFrontageReview.maxWallProjectionMetres<.4);
 assert.equal(prepared.eastFrontageReview.northControl.independentThirdRay,false);
 assert.equal(prepared.eastFrontageReview.southControl.independentThirdRay,true);
 assert.equal(prepared.eastFrontageReview.canopyGroundRegistrationAccepted,false);
 assert.equal(E.fins.length,3);assert.ok(E.normal[0]>.9);
 const groups=[createCityLandmark(site).group,packed()];
 try{for(const group of groups){group.updateMatrixWorld(true);
  const [A,B]=E.edge.map(p=>civicLocal(site,p)),dx=B[0]-A[0],dz=B[1]-A[1],len=Math.hypot(dx,dz),normal=new T.Vector3(-dz/len,0,dx/len),edges=[E.windowBounds[0],...E.finFractions,E.windowBounds[1]];
  for(let i=1;i<edges.length;i++){
   const u=(edges[i-1]+edges[i])/2,p=new T.Vector3(A[0]+dx*u,1.3,A[1]+dz*u).addScaledVector(normal,.08),hits=new T.Raycaster(p,normal.clone().negate(),0,.09).intersectObject(group,true);
   assert.ok(hits.some(h=>Math.abs(h.distance-.068)<.001),'each eastern opening has the actual shared-atlas plane');
   if(group===groups[0])assert.ok(hits.some(h=>h.object.material.map?.name==='worldfolk-original-starlets-office-window'&&h.uv&&h.uv.y>0&&h.uv.y<.75),'near original shared glazing material; far uses existing baked-colour policy');
  }
  for(const fin of E.fins){const c=centre(fin.rings[0]),[x,z]=civicLocal(site,c),hit=new T.Raycaster(new T.Vector3(x,3.5,z),new T.Vector3(0,-1,0),0,4).intersectObject(group,true);assert.ok(hit.some(h=>Math.abs(h.point.y-fin.height)<.001&&h.face.normal.y>.99),'closed outward-facing pilaster cap');
   const outward=new T.Vector3(E.normal[0],0,-E.normal[1]),front=new T.Vector3(x,1.5,z).addScaledVector(outward,.3),sideHit=new T.Raycaster(front,outward.clone().negate(),0,.5).intersectObject(group,true)[0];assert.ok(sideHit&&sideHit.face.normal.dot(outward)>.9,'outward soft pilaster front');}
 }}finally{groups.forEach(disposeScene);}
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const sx=111320*Math.cos(E.edge[0][1]*Math.PI/180),at=f=>E.edge[0].map((v,k)=>v+(E.edge[1][k]-v)*f+E.normal[k]*.8/(k?111320:sx));let previous=at(E.windowBounds[0]-.05);
 for(let i=1;i<=20;i++){const next=at(E.windowBounds[0]-.05+(E.windowBounds[1]-E.windowBounds[0]+.1)*i/20);physics.refresh(next,true);assert.equal(physics.collision(next,.28,0),null,'outside public approach remains clear');const moved=physics.moveWalker(previous,next,0);assert.equal(moved.blocked,false);previous=next;}
 for(const fin of E.fins){const p=centre(fin.rings[0]);physics.refresh(p,true);assert.ok(physics.collision(p,.01,0));assert.equal(physics.vehicleCollision(p,0,'car'),true);assert.ok(main.colliders.some(c=>c.id===fin.id));}
});
