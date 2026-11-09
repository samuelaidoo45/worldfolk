import test from 'node:test';
import assert from 'node:assert/strict';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareFinanceCloseGround} from '../scripts/realism/civic-close-ground.mjs';
import {areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {precinctLocal} from '../public/game/precinct-navigation.js';
import {surfaceHeight} from '../public/game/spanner-data.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';

const origin = [-.1967,5.5492], sx = 111320*Math.cos(origin[1]*Math.PI/180);
const geo = (x,y) => [origin[0]+x/sx,origin[1]+y/111320];
const rect = (x0,y0,x1,y1) => [[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]].map(p=>geo(...p))];
const copy = value => JSON.parse(JSON.stringify(value));
const shelter = {id:'test-shelter', sourceId:1764985638, frontEdge:[geo(20,20),geo(30,20)],
  roofCollider:{id:'test-shelter:roof',rings:rect(20,20,30,25),minHeight:2.7,height:3.25},
  colliders:[{id:'test-shelter:boundary',rings:rect(9.5,0,10.5,3),minHeight:0,height:2}]};
const piece = (id,role,rings,height=.12) => ({id,role,rings,height,kind:role==='bare-apron'||role==='channel-floor'?'earth':'paving',colour:'#aaa79b'});
const seed = pieces => ({id:'finance-close-ground-test',zone:'west-south',referenceId:'finance-close-ground-2016',pieces,maxVertices:700});

test('optional original weathering changes only near top UVs and leaves floor geometry and distant colour stable',()=>{
  const input=seed([piece('cover','loose-cover',rect(0,0,1.2,.8),.12)]);
  const plain=prepareFinanceCloseGround(input,shelter,[],[]);
  const worn=prepareFinanceCloseGround({...input,weathering:true},shelter,[],[]);
  assert.equal(worn.actualGeometryVertices,plain.actualGeometryVertices);
  assert.deepEqual(worn.surfaces,plain.surfaces);
  const walk=worn.walks[0],original=plain.walks[0];
  assert.deepEqual(walk.geometry.positions,original.geometry.positions);
  assert.deepEqual(walk.geometry.indices,original.geometry.indices);
  assert.deepEqual(walk.geometry.colors,original.geometry.colors);
  assert.deepEqual(walk.navigation,original.navigation);
  assert.deepEqual(walk.mediumGeometry.positions,walk.geometry.positions);
  assert.deepEqual(walk.mediumGeometry.indices,walk.geometry.indices);
  for(let i=0;i<walk.geometry.positions.length/3;i++){
    const uv=walk.geometry.uv.slice(i*2,i*2+2);
    if(i<walk.geometry.topVertexCount)assert.ok(uv[0]>=style.closeGround[0]-1e-10&&uv[0]<=style.closeGround[2]+1e-10&&uv[1]>=style.closeGround[1]-1e-10&&uv[1]<=style.closeGround[3]+1e-10);
    else assert.deepEqual(uv,style.solid,'painted side walls do not inherit the ground grain');
    assert.deepEqual(walk.mediumGeometry.uv.slice(i*2,i*2+2),style.solid);
  }
});

test('ground clipping preserves native and selected holes while independently excluding roads, old floors, shelter and other solids', () => {
  const nativeWithHole = [rect(0,0,5,5)[0],rect(1,1,4,4)[0]];
  const road = rect(5,8,12,8.5), earlier = [{id:'older-apron',rings:rect(6,0,7,3)}];
  const retainedSolids = [{id:'retained-pole',rings:rect(8,0,9,3)}];
  const input = seed([
    piece('courtyard-ground','bare-apron',rect(.5,.5,4.5,4.5),.018),
    piece('selected-hole','bare-apron',[rect(5.5,4,11,9)[0],rect(7,5,9,7)[0]],.018),
    piece('later-overlap','channel-floor',rect(2,2,11,4.8),.015),
    piece('under-native-roof','bare-apron',rect(21,21,22,22),.018),
  ]);
  const before = copy({input,shelter,nativeWithHole,road,earlier,retainedSolids});
  const result = prepareFinanceCloseGround(input,shelter,[nativeWithHole,road],earlier,retainedSolids);
  assert.deepEqual({input,shelter,nativeWithHole,road,earlier,retainedSolids},before,'offline builder cannot rewrite selected or native geometry');
  const exclusions = [nativeWithHole,road,earlier[0].rings,shelter.roofCollider.rings,shelter.colliders[0].rings,retainedSolids[0].rings];
  for (const surface of result.surfaces) {
    for (const mask of exclusions) assert.deepEqual(pc.intersection(surface.rings,mask),[],surface.id);
    for (const other of result.surfaces.filter(s=>s!==surface)) assert.deepEqual(pc.intersection(surface.rings,other.rings),[],surface.id+' cannot cover '+other.id);
  }
  assert.ok(result.surfaces.some(s=>s.id.includes('courtyard-ground')&&areaInside(geo(2,2),s.rings)), 'native courtyard hole remains usable ground');
  assert.ok(result.surfaces.some(s=>s.id.includes('selected-hole')&&s.rings.length===2), 'selected void survives native clipping');
  assert.ok(result.surfaces.every(s=>!areaInside(geo(8,5.5),s.rings)), 'selected void remains outside the prepared floor');
  assert.ok(result.surfaces.every(s=>!areaInside(geo(21.5,21.5),s.rings)), 'whole shelter native plate remains excluded even when caller omits it');
  assert.ok(result.heldParts.some(p=>p.reason==='piece-clipped-against-native-shelter'));
});

test('a conflicting loose cover is held whole and never moved or clipped into a smaller remnant', () => {
  const cover = piece('source-cover','loose-cover',rect(0,0,1,.8),.12);
  const road = rect(.8,-.5,2,1), input = seed([cover]);
  const result = prepareFinanceCloseGround(input,shelter,[road],[]);
  assert.deepEqual(result.surfaces,[]); assert.deepEqual(result.walks,[]);
  assert.equal(result.heldParts.length,1); assert.deepEqual(result.heldParts[0].rings,cover.rings);
  assert.equal(result.heldParts[0].role,'loose-cover');
  assert.equal(result.heldParts[0].reason,'whole-piece-conflicts-with-native-building-or-road');
  assert.equal(result.componentAreas[0].retainedAreaM2,0);
  assert.ok(result.componentAreas[0].heldAreaM2>.79);
  // Even an explicit false flag cannot turn a source loose cover into scraps.
  const falseFlag = {...cover,whole:false};
  assert.deepEqual(prepareFinanceCloseGround(seed([falseFlag]),shelter,[road],[]).surfaces,[]);
});

test('separated covers retain their gap and visible nonnegative relief without a single spanning floor or duplicate custom plate', () => {
  const result = prepareFinanceCloseGround(seed([
    piece('cover-west','loose-cover',rect(0,0,1.2,.8),.12),
    piece('cover-east','loose-cover',rect(2,0,3.2,.8),.1),
    piece('lip','drain-lip',rect(0,-.2,3.2,-.1),.12),
    piece('exposed-strip','channel-floor',rect(0,-.5,3.2,-.2),.015),
  ]),shelter,[],[]);
  assert.equal(result.surfaces.length,4); assert.equal(result.walks.length,4);
  assert.ok(result.surfaces.every(s=>!areaInside(geo(1.6,.4),s.rings)), 'the higher cover gap remains ordinary ground, not a rectangle union');
  assert.ok(result.surfaces.some(s=>areaInside(geo(.6,.4),s.rings)&&s.floorHeight===.12));
  assert.ok(result.surfaces.some(s=>areaInside(geo(2.6,.4),s.rings)&&s.floorHeight===.1));
  assert.equal(result.actualInvertBelowRoadVerified,false); assert.equal(result.drainNetworkVerified,false);
  assert.equal(result.currentAppearanceVerified,false); assert.equal(result.publicAdmissionVerified,false);
  assert.equal(result.dimensionsEstimated,true); assert.ok(Math.abs(result.estimatedVisibleReliefM-.105)<1e-10);
  assert.deepEqual(result.geometry,{positions:[],indices:[],colors:[],uv:[]});
  assert.deepEqual(result.mediumGeometry,result.geometry,'shared prepared walks render once at both distances');
  for (const walk of result.walks) {
    const surface = result.surfaces.find(s=>s.id===walk.id);
    assert.deepEqual(walk.rings,surface.rings); assert.equal(walk.frame.height,surface.floorHeight);
    assert.equal(walk.frame.replacesGround,true); assert.equal(walk.navigation.surfaces[0].y,surface.floorHeight);
    assert.equal(walk.pavingPattern,'plain'); assert.equal(walk.referenceId,'finance-close-ground-2016');
    assert.ok(walk.geometry.positions.filter((_,i)=>i%3===1).every(y=>y>=0&&y<=walk.frame.height));
    for(let i=0;i<walk.geometry.uv.length;i+=2) assert.deepEqual(walk.geometry.uv.slice(i,i+2),style.solid);
    const g = new T.BufferGeometry(), positions=[];
    for(let i=0;i<walk.geometry.positions.length;i+=3) {
      const p=walk.geometry.positions.slice(i,i+3); positions.push((p[0]-origin[0])*sx,p[1],(origin[1]-p[2])*111320);
    }
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3)); g.setIndex(walk.geometry.indices);
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})); mesh.updateMatrixWorld(true);
    try {
      const ids=walk.geometry.indices.slice(0,3), point=[0,2].map(k=>ids.reduce((n,i)=>n+walk.geometry.positions[i*3+k]/3,0));
      const [x,z]=precinctLocal(walk.frame,point), navigation=walk.navigation.surfaces[0];
      assert.ok(Math.abs(surfaceHeight(navigation,x,z)-walk.frame.height)<1e-8);
      const start=new T.Vector3((point[0]-origin[0])*sx,.5,(origin[1]-point[1])*111320);
      const hit=new T.Raycaster(start,new T.Vector3(0,-1,0),0,1).intersectObject(mesh)[0];
      assert.ok(hit); assert.ok(Math.abs(hit.point.y-walk.frame.height)<1e-6,'actual mesh top agrees with shared floor data');
    } finally {g.dispose();mesh.material.dispose();}
  }
  assert.equal(result.actualGeometryVertices,result.walks.reduce((sum,w)=>sum+w.geometry.positions.length/3,0));
  assert.ok(result.actualGeometryVertices<=700);
});

test('invalid heights, IDs, shapes and excessive actual geometry fail before output can be integrated', () => {
  const valid = piece('cover','loose-cover',rect(0,0,1,.8),.12);
  for(const height of [0,-.1,NaN,Infinity,.3]) assert.throws(()=>prepareFinanceCloseGround(seed([{...valid,height}]),shelter,[],[]),/positive reachable platform/);
  assert.throws(()=>prepareFinanceCloseGround(seed([valid,copy(valid)]),shelter,[],[]),/duplicate piece/);
  assert.throws(()=>prepareFinanceCloseGround(seed([{...valid,role:'underground-drain'}]),shelter,[],[]),/unsupported/);
  assert.throws(()=>prepareFinanceCloseGround(seed([{...valid,rings:[valid.rings[0].slice(0,-1)]}]),shelter,[],[]),/not closed/);
  assert.throws(()=>prepareFinanceCloseGround({...seed([valid]),maxVertices:701},shelter,[],[]),/700-vertex allowance/);
  assert.throws(()=>prepareFinanceCloseGround({...seed([valid]),maxVertices:19},shelter,[],[]),/actual prepared walk geometry/);
});
