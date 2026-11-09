import test from 'node:test';
import assert from 'node:assert/strict';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareFinanceWesternEnvironment as prepare} from '../scripts/realism/civic-west-environment.mjs';
import {offsetMetres} from '../public/game/motion.js';
import {areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {precinctLocal} from '../public/game/precinct-navigation.js';
import {surfaceHeight} from '../public/game/spanner-data.js';
import {prepareFinanceWesternCandidate} from '../scripts/realism/prepare-finance-west-environment.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const origin=[-.1977,5.5488],geo=(x,y)=>offsetMetres(origin,x,y);
const rect=(x0,y0,x1,y1)=>[[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]].map(p=>geo(...p))];
const seed=()=>({id:'test-west-environment',zone:'west-south',referenceId:'test-west-source',a:geo(0,0),b:geo(12,0),normal:[0,1],
  whiteWall:{width:.18,height:1.35,colour:'#c8c8ba'},chain:{outset:3.1,postWidth:.1,height:1.4,spacing:3,colour:'#898e8d'},
  ground:[{id:'verge',inner:.2,outer:2.8,kind:'planting',height:.025,colour:'#5d653e'},
    {id:'soil',inner:2.8,outer:3.5,kind:'earth',height:.018,colour:'#776b50'},
    {id:'path',inner:3.5,outer:6.65,kind:'paving',height:.12,colour:'#8a877b',pavingPattern:'block'},
    {id:'kerb',inner:6.65,outer:7.15,kind:'paving',height:.12,colour:'#b2b0a5',pavingPattern:'plain'}]});
const copy=x=>JSON.parse(JSON.stringify(x));
const overlap=(a,b)=>pc.intersection(a,b);

test('separate physical wall and chain-link retain actual shafts and thin rails in medium, with no opaque mesh card',()=>{
  const input=seed(),before=copy(input),r=prepare(input,[],[]);
  assert.deepEqual(input,before);
  assert.equal(r.counts.wallBays,4);assert.equal(r.counts.chainBays,4);assert.equal(r.counts.chainPosts,5);
  for(const part of r.parts){
    const c=r.colliders.find(x=>x.id===part.id);assert.ok(c);assert.deepEqual(c.rings,part.rings);assert.equal(c.height,part.height);assert.equal(c.minHeight,0);assert.equal(c.noDoor,true);
    if(part.kind==='white-wall')assert.ok(part.rings[0].every(p=>Math.abs((p[1]-origin[1])*111320)<.091));
    if(part.kind==='chain-link')assert.ok(part.rings[0].every(p=>Math.abs((p[1]-origin[1])*111320-3.1)<.013));
  }
  assert.equal(r.geometry.positions.length/3-r.mediumGeometry.positions.length/3,r.alphaRanges.reduce((n,x)=>n+x.vertexEnd-x.vertexStart,0));
  assert.ok(r.mediumGeometry.uv.every((n,i)=>n===style.solid[i%2]));
  for(const range of r.alphaRanges)assert.ok(range.vertexEnd>range.vertexStart);
  assert.equal(r.publicAdmissionVerified,false);assert.equal(r.currentAppearanceVerified,false);assert.equal(r.dimensionsEstimated,true);
  assert.ok(r.counts.totalNearVertices<=2200);
});

test('a native crossing holds whole conflicting wall bays and endpoint posts without moving the selected frame',()=>{
  const input=seed(),block={id:'native-crossing',rings:rect(4,-1,5,4)},before=copy({input,block}),r=prepare(input,[block],[]);
  assert.deepEqual({input,block},before);
  assert.ok(r.heldParts.some(x=>x.kind==='white-wall'&&x.reason.startsWith('whole-boundary-bay')));
  assert.ok(r.heldParts.some(x=>x.kind==='chain-link'&&x.reason.startsWith('whole-boundary-bay')));
  for(const c of r.colliders)assert.deepEqual(overlap(c.rings,block.rings),[]);
  assert.ok(!r.parts.some(x=>x.id.endsWith('white-wall-1')),'intersecting bay is held, not shortened into scraps');
});

test('native holes survive ground clipping; roads, old surfaces and new wall/posts are excluded exactly once',()=>{
  const input=seed(),native={id:'native-with-courtyard',rings:[rect(1,4,4,6)[0],rect(2,4.5,3,5.5)[0]]},
    road={id:'road',rings:rect(8,6.2,15,8)},old={id:'old-floor',rings:rect(5,4,6,6)},before=copy({input,native,road,old});
  const r=prepare(input,[native,road],[old]);assert.deepEqual({input,native,road,old},before);
  const exclusions=[native.rings,road.rings,old.rings,...r.colliders.map(x=>x.rings)];
  for(const s of r.surfaces){
    for(const cut of exclusions)assert.deepEqual(overlap(s.rings,cut),[],s.id);
    for(const other of r.surfaces.filter(x=>x!==s))assert.deepEqual(overlap(s.rings,other.rings),[]);
  }
  assert.ok(r.surfaces.some(x=>areaInside(geo(2.5,5),x.rings)),'native courtyard remains a real floor hole rather than being filled by the mask');
  assert.ok(r.heldParts.some(x=>x.exclusionId==='road'));
  assert.ok(r.heldParts.some(x=>x.exclusionId==='old-floor'));
  assert.ok(r.heldParts.some(x=>x.reason==='ground-clipped-against-new-boundary'));
});

test('rendered ground tops and shared navigation retain identical heights and clipped rings at near and medium',()=>{
  const r=prepare(seed(),[{id:'hole',rings:rect(1,4,2,5)}],[]);
  for(const walk of r.walks){
    const s=r.surfaces.find(x=>x.id===walk.id);assert.deepEqual(walk.rings,s.rings);assert.equal(walk.frame.height,s.floorHeight);assert.equal(walk.frame.replacesGround,true);
    assert.deepEqual(walk.mediumGeometry.positions,walk.geometry.positions);assert.deepEqual(walk.mediumGeometry.indices,walk.geometry.indices);
    const positions=[];
    for(let i=0;i<walk.geometry.positions.length;i+=3){const [lon,y,lat]=walk.geometry.positions.slice(i,i+3);positions.push((lon-origin[0])*111320*Math.cos(origin[1]*Math.PI/180),y,(origin[1]-lat)*111320);}
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(walk.geometry.indices);
    const material=new T.MeshBasicMaterial({side:T.DoubleSide}),mesh=new T.Mesh(geometry,material);mesh.updateMatrixWorld(true);
    try{
      const ids=walk.geometry.indices.slice(0,3),p=[0,2].map(k=>ids.reduce((n,i)=>n+walk.geometry.positions[i*3+k]/3,0));
      const [x,z]=precinctLocal(walk.frame,p);assert.ok(Math.abs(surfaceHeight(walk.navigation.surfaces[0],x,z)-s.floorHeight)<1e-8);
      const start=new T.Vector3((p[0]-origin[0])*111320*Math.cos(origin[1]*Math.PI/180),1,(origin[1]-p[1])*111320);
      const hit=new T.Raycaster(start,new T.Vector3(0,-1,0),0,2).intersectObject(mesh)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-s.floorHeight)<1e-6);
    }finally{geometry.dispose();material.dispose();}
  }
  assert.equal(r.counts.groundVertices,r.walks.reduce((n,w)=>n+w.geometry.positions.length/3,0));
});

test('fully occluded components stay held and do not acquire invisible boundaries or walkable floors',()=>{
  const r=prepare(seed(),[{id:'entire-selected-area',rings:rect(-1,-1,13,9)}],[]);
  assert.equal(r.geometry.positions.length,0);assert.equal(r.mediumGeometry.positions.length,0);assert.deepEqual(r.surfaces,[]);assert.deepEqual(r.walks,[]);assert.deepEqual(r.colliders,[]);assert.equal(r.retainedGroundAreaM2,0);
  assert.ok(r.heldParts.length>0);
});

test('invalid geometry, nonperpendicular frames and inaccessible ground heights fail before output',()=>{
  for(const change of [{normal:[1,0]},{normal:[0,2]},{b:geo(200,0)},{a:[NaN,5.5]},{ground:[]}])assert.throws(()=>prepare({...seed(),...change},[],[]));
  for(const height of [0,-.1,.25,NaN,Infinity]){const s=seed();s.ground[0].height=height;assert.throws(()=>prepare(s,[],[]),/height/);}
  const duplicate=seed();duplicate.ground.push(copy(duplicate.ground[0]));assert.throws(()=>prepare(duplicate,[],[]),/duplicate/);
  assert.throws(()=>prepare(seed(),[{id:'open-ring',rings:[rect(1,1,2,2)[0].slice(0,-1)]}],[]),/not closed/);
  const excessive=seed();excessive.b=geo(45,0);assert.throws(()=>prepare(excessive,[],[]),/vertex allowance/);
});

test('the historical roadside can be re-prepared against the full native inventory without excluding its own installed components',async()=>{
  const candidate=await prepareFinanceWesternCandidate(),r=candidate.prepared;
  assert.equal(candidate.status,'prepared-not-runtime-enabled');
  assert.equal(candidate.reference.capturedMonth,'2024-09');assert.equal(candidate.reference.publishedOn,null);assert.equal(candidate.reference.uploadedOn,null);assert.equal(candidate.reference.sourceCurrent,false);
  assert.equal(candidate.exclusions.nativeBuildings,158,'do not substitute the renderer subset for the native inventory');
  assert.ok(candidate.exclusions.roadSegments>700);assert.ok(candidate.exclusions.retainedSolids>300);
  assert.equal(candidate.checks.nativeRoadOldSurfaceAndSolidIntersections,0);assert.equal(candidate.checks.preparedFloorIntersections,0);
  assert.ok(Math.abs(r.length-25.572565)<.001);assert.equal(r.counts.wallBays,9);assert.equal(r.counts.chainPosts,10);
  assert.ok(r.counts.totalNearVertices<=2200);assert.ok(r.retainedGroundAreaM2>170&&r.retainedGroundAreaM2<180);
  assert.ok(Object.values(candidate.acceptance).every(x=>x===false));
  assert.ok(candidate.held.some(x=>x.includes('second tank')));
  for(const [file,digest]of Object.entries(candidate.sourceSha256))assert.equal(createHash('sha256').update(await readFile(new URL('../'+file,import.meta.url))).digest('hex'),digest);
  const live=await import('../public/game/civic-roadside-map.js');
  assert.deepEqual(r.surfaces,live.CIVIC_FINANCE_WEST_ENVIRONMENT.surfaces,'re-preparation excludes its own floors, not unrelated older surfaces');
  assert.deepEqual(r.colliders,live.CIVIC_FINANCE_WEST_ENVIRONMENT.colliders);
});
