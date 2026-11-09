import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareCloseScreenOffice} from '../scripts/realism/civic-close-screen-office.mjs';
import {CIVIC_BUILDINGS} from '../public/game/independence-neighbourhood-map.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {offsetMetres,projectOnSegment} from '../public/game/motion.js';
import {areaInside} from '../public/game/mahama-neighbourhood-data.js';

const native = CIVIC_BUILDINGS.find(b=>b.id===1275502168);
const building = {...native,wallHeight:10.8};
const seed = {id:'finance-close-screen-office',sourceId:building.id,zone:'west-south',referenceId:'finance-close-screen-office-2016'};
const panels = geometry => Array.from({length:geometry.positions.length/12},(_,i)=>({
  points:Array.from({length:4},(_,j)=>geometry.positions.slice(i*12+j*3,i*12+j*3+3)),
  uv:geometry.uv.slice(i*8,i*8+8),
}));

test('screened-office paint remains on its two observed native faces and leaves lower/hidden facades neutral',()=>{
  const before = JSON.stringify(building), office = prepareCloseScreenOffice(seed,building);
  assert.equal(JSON.stringify(building),before,'builder cannot mutate the native plate or source height');
  assert.deepEqual(office.faces.map(f=>f.faceIndex),[0,1]);
  assert.equal(office.currentAppearanceVerified,false);assert.equal(office.publicAdmissionVerified,false);
  assert.equal(office.hiddenFacadesNeutral,true);assert.equal(office.lowerFacadeObscured,true);
  assert.equal(office.roofAssemblyUnverified,true);assert.equal(office.colliders,undefined);
  assert.deepEqual(office.counts,{screenPanels:6,northLouvres:6,nearVertices:196,mediumVertices:76});
  for (const face of office.faces) {
    const a=building.rings[0][face.faceIndex],b=building.rings[0][face.faceIndex+1],mid=a.map((v,k)=>(v+b[k])/2);
    assert.equal(areaInside(offsetMetres(mid,face.normal[0]*.2,face.normal[1]*.2),building.rings),false,'paint is offset towards exterior');
    assert.equal(areaInside(offsetMetres(mid,-face.normal[0]*.2,-face.normal[1]*.2),building.rings),true);
  }
  for (const geometry of [office.geometry,office.mediumGeometry]) {
    assert.ok(geometry.positions.every(Number.isFinite));assert.ok(geometry.colors.every(Number.isFinite));
    assert.ok(geometry.uv.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
    assert.equal(geometry.positions.length,geometry.colors.length);
    assert.equal(geometry.positions.length/3*2,geometry.uv.length);
    assert.ok(geometry.indices.every(i=>Number.isInteger(i)&&i>=0&&i<geometry.positions.length/3));
    for (const {points} of panels(geometry)) for (const [lng,height,lat] of points) {
      const p=[lng,lat];assert.ok(height>=3.9&&height<10.8,'no invented lower windows or roof panels');
      const nearest=Math.min(...office.faces.map(f=>projectOnSegment(p,building.rings[0][f.faceIndex],building.rings[0][f.faceIndex+1]).distance));
      assert.ok(nearest>=.017&&nearest<=.03,'all points stay within the tiny observed native-face paint offsets');
      assert.equal(areaInside(p,building.rings),false);
    }
  }
});

test('near screen uses six bounded atlas panels while medium keeps the same rhythm without textured grids',()=>{
  const office=prepareCloseScreenOffice(seed,building),region=style.closeScreen||style.lowPerforation;
  const expected=[region[0],region[1],region[2],region[1],region[2],region[3],region[0],region[3]];
  const nearPanels=panels(office.geometry),mediumPanels=panels(office.mediumGeometry);
  assert.deepEqual(nearPanels.slice(0,6).map(p=>p.uv),Array.from({length:6},()=>expected));
  assert.ok(nearPanels.slice(6).every(p=>p.uv.every((v,i)=>v===style.solid[i%2])),'only observed screens sample the patterned region');
  assert.ok(mediumPanels.every(p=>p.uv.every((v,i)=>v===style.solid[i%2])),'distant facade does not stretch the screen texture into opaque billboards');
  assert.deepEqual(nearPanels.slice(0,6).map(p=>p.points),mediumPanels.slice(0,6).map(p=>p.points),'bay/row placement remains recognizable in the distant model');
  assert.ok(office.geometry.positions.length/3<=320);
});

test('native identity, invalid facade selections and unsafe screen extents fail before output is usable',()=>{
  assert.throws(()=>prepareCloseScreenOffice({...seed,sourceId:1275502162},building),/ID mismatch/);
  assert.throws(()=>prepareCloseScreenOffice({...seed,screenFaceIndex:99},building),/face index/);
  assert.throws(()=>prepareCloseScreenOffice({...seed,northFaceIndex:0},building),/different faces/);
  assert.throws(()=>prepareCloseScreenOffice({...seed,screenBays:0},building),/layout/);
  assert.throws(()=>prepareCloseScreenOffice({...seed,screenRows:[[4,7],[6,9]]},building),/overlap/);
  assert.throws(()=>prepareCloseScreenOffice({...seed,screenRows:[[4,6],[7,11]]},building),/outside/);
  assert.throws(()=>prepareCloseScreenOffice({...seed,northWindowFractions:[.01,.5,.9]},building),/outside/);
  assert.throws(()=>prepareCloseScreenOffice(seed,{...building,wallHeight:4.5}),/outside/);
});
