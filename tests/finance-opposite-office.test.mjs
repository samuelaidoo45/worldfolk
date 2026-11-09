import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../public/game/three.module.js';
import {CIVIC_FINANCE_OPPOSITE as office,CIVIC_PREPARED_ROOFS} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {civicRoadsideColliders} from '../public/game/civic-roadside-data.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
const source=JSON.parse(readFileSync(new URL('./fixtures/independence-neighbourhood-context.json',import.meta.url)));
const b=CIVIC_BUILDINGS.find(b=>b.id===office.sourceId),site=CIVIC_SITES.find(s=>s.zone==='west-south');

test('opposite office replaces exactly its native low block without claiming a new tenant or hidden facades',()=>{
  const native=source.buildings.find(f=>f.id===585974960);
  assert.equal(office.sourceId,585974960);assert.deepEqual(b.rings,native.geometry.coordinates);
  assert.equal(b.name,native.properties.name);assert.equal(b.sourceWallHeight,4.5);
  assert.ok(b.wallHeight>10&&b.wallHeight<15);assert.equal(b.currentAppearanceVerified,false);
  assert.equal(CITY_LANDMARKS.filter(s=>s.sourceIds?.includes(b.id)).length,1);
  assert.deepEqual(office.faces.map(f=>f.faceIndex),[3,0]);assert.ok(office.lowerFrontageObscured);
  const roof=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===b.id);
  assert.deepEqual(roof.nativeRings,b.rings);assert.equal(roof.kind,'hip');
  assert.ok(Math.max(...roof.surfaceTriangles.flat().map(p=>p[1]))>15);
  const collider=civicColliders(site).find(c=>c.id==='civic:'+b.id);
  assert.ok(Math.abs(collider.height-(b.wallHeight+b.roofRise+.1))<1e-9);
  assert.equal(collider.noDoor,true);assert.equal(collider.minHeight,0);
});

test('raised cooling cases have visible bounds and height-banded collision, leaving ground clear',()=>{
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>source.buildings,isSourceLoaded:()=>true});
  assert.equal(office.units.length,9);
  const colliders=civicRoadsideColliders('west-south');
  for(const unit of office.units){
    const actual=colliders.find(c=>c.id===unit.id);assert.deepEqual(actual.rings,unit.rings);
    physics.refresh(unit.position,true);
    assert.equal(physics.collision(unit.position,.015,0),null,'no invisible ground-level cooling box');
    assert.equal(physics.collision(unit.position,.015,unit.minHeight+.1)?.id,unit.id);
    assert.equal(physics.collision(unit.position,.015,unit.height+.2),null,'clear above the actual case');
  }
  for(const detail of ['near','medium']){
    const m=createCivicNeighbourhood(site,{detail});
    try{
      m.group.updateMatrixWorld(true);
      for(const unit of office.units){
        const [x,z]=areaLocal(site,unit.position),hits=new T.Raycaster(new T.Vector3(x,unit.height+.1,z),new T.Vector3(0,-1,0),0,.15).intersectObject(m.group,true);
        assert.ok(hits.some(h=>Math.abs(h.point.y-unit.height)<.003),detail+' raised case has its physical top');
      }
      if(detail==='near'){
        const [cx,cz]=areaLocal(site,[-.19702,5.5492952]),center=[0,1].map(k=>b.rings[0].slice(0,-1).reduce((n,p)=>n+p[k],0)/4),[tx,tz]=areaLocal(site,center),from=new T.Vector3(cx,1.8,cz),target=new T.Vector3(tx,17,tz),direction=target.clone().sub(from);
        const visibleRoof=new T.Raycaster(from,direction.clone().normalize(),0,direction.length()*1.01).intersectObject(m.group,true);
        assert.ok(visibleRoof.some(h=>h.object.material.userData.civicPreparedRoof&&h.point.y>13),'hip is visible from the bound street view,not hidden behind an apparently flat eave');
      }
      assert.ok(modelCost(m.group).draws<=18,'existing package draw gate');
      let tex;m.group.traverse(o=>{if(o.material?.userData.civicStreetSolarPaint)tex=o.material.map;});
      if(detail==='near'){
        assert.equal(tex.image.width,1024);assert.equal(tex.image.height,256);assert.equal(tex.repeat.y,.5);
        const at=(x,y)=>[...tex.image.data.slice((y*style.width+x)*4,(y*style.width+x)*4+4)];
        assert.deepEqual(at(Math.floor(.9*style.width),115),[255,255,255,255]);
        assert.notDeepEqual(at(800,50),at(800,20),'upper glazing distinct from hidden lower face');
        assert.equal(tex.generateMipmaps,false);
      }
    }finally{disposeScene(m.group);}
  }
});

test('packed distant office retains raised cooling tops and native hip silhouette',()=>{
  const base=new URL('../public/game/assets/lods/',import.meta.url),header=JSON.parse(readFileSync(new URL('independence-west-south.json',base))),bytes=readFileSync(new URL(header.binary,base)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),root=new T.Group();
  for(const spec of header.meshes){const g=decodeLodGeometry(spec.geometry,buffer);root.add(new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})));}
  try{
    root.updateMatrixWorld(true);
    for(const unit of office.units){const [x,z]=areaLocal(site,unit.position),hits=new T.Raycaster(new T.Vector3(x,unit.height+.1,z),new T.Vector3(0,-1,0),0,.15).intersectObject(root,true);assert.ok(hits.some(h=>Math.abs(h.point.y-unit.height)<.003),'packed case top survives');}
    const center=[0,1].map(k=>b.rings[0].slice(0,-1).reduce((n,p)=>n+p[k],0)/4),[x,z]=areaLocal(site,center),hits=new T.Raycaster(new T.Vector3(x,20,z),new T.Vector3(0,-1,0),0,10).intersectObject(root,true);
    assert.ok(hits.some(h=>h.point.y>15),'packed model has the hip instead of the old4.5m block');
  }finally{disposeScene(root);}
});
