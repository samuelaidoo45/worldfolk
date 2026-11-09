import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/game/three.module.js';
import {CIVIC_BUILDINGS} from '../public/game/independence-neighbourhood-map.js';
import {prepareCivicNativeRoofContext,CIVIC_ROOF_CONTEXT_LIMITS} from '../scripts/realism/civic-native-roof-context.mjs';

const ids = [585974964,585974966,1017661994,1215731844,1215731864,1275496628,1275502164,1275502166];
const seed = sourceId => ({id:'roof-context-'+sourceId,sourceId,kind:'flat',colour:'#8b8d85',referenceId:'finance-close-rear-overhead',pitchUnresolved:true});
const copy = value => JSON.parse(JSON.stringify(value));
const origin = [-.1967,5.5492],sx = 111320*Math.cos(origin[1]*Math.PI/180);
const point = (x,y) => [origin[0]+x/sx,origin[1]+y/111320];
const rect = (x,y,w,d) => [[x,y],[x+w,y],[x+w,y+d],[x,y+d],[x,y]].map(p=>point(...p));
function model(roof) {
  const triangles=[...roof.surfaceTriangles,...roof.capTriangles],positions=[];
  for(const triangle of triangles)for(const p of triangle)positions.push((p[0]-origin[0])*sx,p[1],(origin[1]-p[2])*111320);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.computeVertexNormals();
  const result=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));result.updateMatrixWorld(true);return result;
}

test('bounded roof context preserves native contours, source/model heights and reference lineage without changing ownership',()=>{
  const before=copy(CIVIC_BUILDINGS),seeds=ids.map(seed),selected=prepareCivicNativeRoofContext(seeds,CIVIC_BUILDINGS);
  assert.deepEqual(CIVIC_BUILDINGS,before); assert.deepEqual(seeds,ids.map(seed));
  assert.deepEqual(selected.sourceIds,[...ids].sort((a,b)=>a-b));
  assert.equal(selected.currentAppearanceVerified,false);
  for(const roof of selected.roofs) {
    const source=CIVIC_BUILDINGS.find(b=>b.id===roof.sourceId);
    assert.deepEqual(roof.nativeRings,source.rings); assert.equal(roof.wallHeight,source.wallHeight);
    assert.equal(roof.sourceBodyHeightMetres,source.sourceWallHeight??source.wallHeight);
    assert.equal(roof.modelBodyHeightMetres,source.wallHeight); assert.equal(roof.collisionTopMetres,source.wallHeight+.1);
    assert.equal(roof.kind,'flat'); assert.equal(roof.roofRise,0); assert.equal(roof.pitchUnresolved,true);
    assert.equal(roof.contextOnly,true); assert.equal(roof.currentAppearanceVerified,false);
    assert.ok(roof.referenceIds.includes('finance-close-rear-overhead'));
    assert.equal(roof.colliders,undefined,'witness does not append a second logical body collider');
    assert.equal(roof.ownerId,undefined,'roof context does not invent another native owner');
    assert.ok(roof.surfaceTriangles.flat().every(p=>Math.abs(p[1]-roof.collisionTopMetres)<1e-9));
  }
  assert.equal(selected.roofs.find(r=>r.sourceId===1215731844).sourceBodyHeightMetres,4);
  assert.equal(selected.roofs.find(r=>r.sourceId===1215731864).sourceBodyHeightMetres,3);
  assert.ok(selected.counts.rawTriangleVertices<=CIVIC_ROOF_CONTEXT_LIMITS.rawTriangleVertices);
  assert.ok(selected.counts.rawTriangleVertices<879,'selected sparse roof data fits within the available increment before replacing generic roofs');
  const reversed=prepareCivicNativeRoofContext([...seeds].reverse(),[...CIVIC_BUILDINGS].reverse());
  assert.deepEqual(reversed,selected,'input record ordering cannot change compiled roof contexts');
  selected.roofs[0].nativeRings[0][0][0]+=1;
  assert.deepEqual(CIVIC_BUILDINGS,before,'returned metadata cannot mutate original source geometry');
});

test('actual sparse flat roof retains a native courtyard hole, visible edge caps and the same finite physical top',()=>{
  const building={id:9000000,rings:[rect(0,0,20,10),rect(7,3,6,4)],wallHeight:4.5,roofRise:0,roof:'flat',roofColor:'#898d84'};
  const before=copy(building),{roofs:[roof]}=prepareCivicNativeRoofContext([seed(building.id)],[building]);
  assert.deepEqual(building,before); assert.equal(roof.nativeRings.length,2);
  assert.ok(roof.capTriangles.length>0,'flat top closes down0.1m to its retained body eave, including hole returns');
  const mesh=model(roof);
  try {
    const downward=(x,z)=>new T.Raycaster(new T.Vector3(x,6,-z),new T.Vector3(0,-1,0),0,7).intersectObject(mesh)[0];
    assert.equal(downward(10,5),undefined,'courtyard opening is not covered by a bounding rectangle');
    assert.equal(downward(22,5),undefined,'roof never grows past the native eave');
    const hit=downward(3,5); assert.ok(hit); assert.ok(Math.abs(hit.point.y-4.6)<1e-6);
    const outer=new T.Raycaster(new T.Vector3(-1,4.55,-5),new T.Vector3(1,0,0),0,2).intersectObject(mesh)[0];
    assert.ok(outer&&Math.abs(outer.point.x)<.001,'visible outer edge is closed to the native wall top');
    const inner=new T.Raycaster(new T.Vector3(10,4.55,-5),new T.Vector3(-1,0,0),0,4).intersectObject(mesh)[0];
    assert.ok(inner&&Math.abs(inner.point.x-7)<.001,'courtyard eave side is closed rather than floating');
    assert.equal(roof.collisionTopMetres,4.6);
  } finally {mesh.geometry.dispose();mesh.material.dispose();}
});

test('existing model height and previous references remain separate from original source metadata',()=>{
  const existing={id:8000000,rings:[rect(0,0,10,5)],wallHeight:10.8,sourceWallHeight:4.5,roof:'flat',roofRise:0,
    preparedRoof:true,referenceIds:['older-upper-facade']};
  const {roofs:[roof]}=prepareCivicNativeRoofContext([seed(existing.id)],[existing]);
  assert.equal(roof.sourceBodyHeightMetres,4.5); assert.equal(roof.modelBodyHeightMetres,10.8);
  assert.equal(roof.wallHeight,10.8); assert.equal(roof.collisionTopMetres,10.9);
  assert.deepEqual(roof.referenceIds,['finance-close-rear-overhead','older-upper-facade']);
});

test('duplicate, unknown and invented roof/height/identity/admission assignments fail rather than certify a batch',()=>{
  const building=CIVIC_BUILDINGS.find(b=>b.id===ids[0]),valid=seed(building.id);
  assert.throws(()=>prepareCivicNativeRoofContext([valid,copy(valid)],CIVIC_BUILDINGS),/duplicate/);
  assert.throws(()=>prepareCivicNativeRoofContext([{...valid,sourceId:999999999999}],CIVIC_BUILDINGS),/unknown native/);
  for(const patch of [{kind:'hip'},{kind:'gable'},{pitchUnresolved:false},{colour:'red'},
    {wallHeight:12},{name:'New Tenant'},{tenant:'Institution'},{currentAppearanceVerified:true},{publicAdmissionVerified:true}]) {
    assert.throws(()=>prepareCivicNativeRoofContext([{...valid,...patch}],CIVIC_BUILDINGS),/Civic roof context/);
  }
  assert.throws(()=>prepareCivicNativeRoofContext([valid],[...CIVIC_BUILDINGS,copy(building)]),/duplicate/);
  assert.throws(()=>prepareCivicNativeRoofContext([valid],[{...building,roof:'hip',preparedRoof:true}]),/existing authored pitched roof/);
  assert.throws(()=>prepareCivicNativeRoofContext([valid],[{...building,rings:[building.rings[0].slice(0,-1)]}]),/not closed/);
  const many=Array.from({length:17},(_,i)=>({...copy(building),id:10000+i}));
  assert.throws(()=>prepareCivicNativeRoofContext(many.map(b=>seed(b.id)),many),/1–16/);
  const ellipse=Array.from({length:100},(_,i)=>point(40*Math.cos(i*Math.PI/50),20*Math.sin(i*Math.PI/50)));ellipse.push(ellipse[0]);
  const complicated={...copy(building),id:10000,rings:[ellipse]};
  assert.throws(()=>prepareCivicNativeRoofContext([seed(complicated.id)],[complicated]),/768-vertex batch allowance/);
});
