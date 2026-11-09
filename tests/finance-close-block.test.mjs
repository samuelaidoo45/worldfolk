import {STATIC_LODS,decodeLodGeometry} from '../public/game/lod-assets.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../public/game/three.module.js';
import {CIVIC_FINANCE_CLOSE_SHELTER as shelter, CIVIC_FINANCE_CLOSE_SCREEN as screen} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS, CIVIC_SITES, civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal, areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres, distanceMetres} from '../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';

const context = JSON.parse(readFileSync(new URL('fixtures/independence-neighbourhood-context.json', import.meta.url)));
const site = CIVIC_SITES.find(s => s.zone === shelter.zone);
const shelterBuilding = CIVIC_BUILDINGS.find(b => b.id === shelter.sourceId);
const screenBuilding = CIVIC_BUILDINGS.find(b => b.id === screen.sourceId);
const point = (p, y) => {const [x,z] = areaLocal(site, p); return new T.Vector3(x,y,z);};
const center = rings => [0,1].map(k => rings[0].slice(0,-1).reduce((n,p) => n+p[k]/(rings[0].length-1),0));
const physics = () => createBuildingPhysics({project:()=>({x:0,y:0}), queryRenderedFeatures:()=>context.buildings, isSourceLoaded:()=>true});
const inRegion = (uv, r) => uv && uv.x >= r[0]-1e-5 && uv.x <= r[2]+1e-5 && uv.y >= r[1]-1e-5 && uv.y <= r[3]+1e-5;
function ray(root, from, to, beyond = .25) {
  return new T.Raycaster(from, to.clone().sub(from).normalize(), 0, from.distanceTo(to)+beyond).intersectObject(root,true)[0];
}
function screenPanel(index) {
  const positions = screen.geometry.positions.slice(index*12,index*12+12);
  return [0,1,2].map(k => Array.from({length:4},(_,j) => positions[j*3+k]).reduce((n,v)=>n+v/4,0));
}

test('Finance Close source-bound shelter and screened wing retain native plates, labels and original source heights', () => {
  assert.equal(shelter.sourceId,1764985638); assert.equal(screen.sourceId,1275502168);
  for (const [building,height] of [[shelterBuilding,2.7],[screenBuilding,10.8]]) {
    const source = context.buildings.find(f => f.id===building.id);
    assert.deepEqual(building.rings,source.geometry.coordinates);
    assert.equal(building.name,source.properties.name);
    assert.equal(source.properties.height,4.5); assert.equal(building.sourceWallHeight,4.5);
    assert.equal(building.wallHeight,height); assert.equal(building.currentAppearanceVerified,false);
    assert.equal(CITY_LANDMARKS.filter(s => (s.sourceIds||[s.sourceId]).includes(building.id)).length,1);
  }
  assert.equal(shelterBuilding.roof,'mono'); assert.equal(shelterBuilding.roofRise,.55);
  assert.equal(screen.hiddenFacadesNeutral,true); assert.equal(screen.lowerFacadeObscured,true);
  assert.equal(screen.roofAssemblyUnverified,true);
  assert.equal(shelter.currentAppearanceVerified,false); assert.equal(shelter.publicAdmissionVerified,false);
  assert.equal(screen.currentAppearanceVerified,false); assert.equal(screen.publicAdmissionVerified,false);
  assert.equal(screen.sourceBinding.panorama,'-PAy9puVDvcMeDPl2FEweA');
  assert.deepEqual(screen.sourceBinding.position,[-.1966668,5.549269]);
  assert.equal(screen.sourceBinding.notWesternOfficeId,1275502162);
  assert.notEqual(screen.sourceId,screen.sourceBinding.notWesternOfficeId);
});

test('actual physics keeps the shelter open below its roof, retains visible posts/fence and bounds the upper roof collider', () => {
  const colliders = civicColliders(site), roof = colliders.find(c => c.id===shelter.roofCollider.id);
  assert.ok(roof); assert.equal(roof.minHeight,2.7); assert.equal(roof.height,3.25);
  assert.deepEqual(roof.rings,shelterBuilding.rings);
  assert.ok(!colliders.some(c => c.id==='civic:'+shelter.sourceId), 'old opaque native-body collision is removed');
  for (const source of shelter.colliders) {
    const actual = colliders.find(c => c.id===source.id);
    assert.ok(actual); assert.equal(actual.minHeight,source.minHeight); assert.equal(actual.height,source.height);
    assert.deepEqual(actual.rings,source.rings);
  }
  const p = physics(), middle = center(shelterBuilding.rings);
  p.refresh(middle,true); assert.equal(p.collision(middle,.3,0),null,'normal standing avatar has shelter headroom');
  assert.equal(p.collision(middle,.03,1.2)?.id,roof.id,'elevated avatar meets the visible overhead envelope');
  assert.equal(p.collision(middle,.03,3.3),null,'roof collision does not extend beyond its top');
  for (const post of shelter.posts) {
    p.refresh(post.position,true);
    assert.equal(p.collision(post.position,.015,0)?.id,post.id,'every visible shaft has its own ground collision');
    assert.equal(p.collision(post.position,.015,3.3),null,'post/roof do not become infinite walls');
  }
  const plinth = shelter.parts.find(part=>part.kind==='boundary-plinth'), q = center(plinth.rings);
  p.refresh(q,true); assert.equal(p.collision(q,.015,0)?.id,plinth.id);
  assert.equal(p.collision(q,.015,2.1),null,'boundary has no invisible above-cap wall');
  const screenBody = colliders.find(c=>c.id==='civic:'+screen.sourceId);
  assert.equal(screenBody.minHeight,0); assert.equal(screenBody.height,10.9);
  assert.equal(p.collision(q,.015,2.1),null);
});

test('actual near and medium models retain the roof, connected supports, street boundary and open shelter side', () => {
  const middle = center(shelterBuilding.rings), north = new T.Vector3(shelter.normal[0],0,-shelter.normal[1]);
  const plinth = shelter.parts.find(part=>part.kind==='boundary-plinth'), plinthPoint = center(plinth.rings);
  for (const detail of ['near','medium']) {
    const model = createCivicNeighbourhood(site,{detail});
    try {
      model.group.updateMatrixWorld(true);
      const cost = modelCost(model.group); assert.ok(cost.vertices>0 && cost.draws>0);
      const envelope = new T.Box3().setFromObject(model.group);
      assert.ok(envelope.max.y<=site.height+.01,'new authored roof/supports fit the existing site height');
      const middlePoint = point(middle,1.7), south = north.clone().negate();
      assert.equal(new T.Raycaster(middlePoint,south,0,4).intersectObject(model.group,true)[0],undefined,
        'open rear side has no generic opaque facade at standing height');
      const top = new T.Raycaster(point(middle,5),new T.Vector3(0,-1,0),0,5).intersectObject(model.group,true)[0];
      assert.ok(top && top.point.y>=shelter.roofLow && top.point.y<=shelter.roofLow+shelter.roofRise);
      for (const post of shelter.posts) {
        const cap = new T.Raycaster(point(post.position,5),new T.Vector3(0,-1,0),0,5).intersectObject(model.group,true)[0];
        assert.ok(cap); assert.ok(Math.abs(cap.point.y-post.height)<.006,'support top meets the actual sloping roof');
        const shaft = ray(model.group,point(post.position,1.4).addScaledVector(north,.35),point(post.position,1.4),.1);
        assert.ok(shaft && shaft.point.distanceTo(point(post.position,1.4))<.1,'actual support shaft remains in '+detail);
      }
      const boundary = ray(model.group,point(plinthPoint,.5).addScaledVector(north,1),point(plinthPoint,.5));
      assert.ok(boundary); assert.ok(boundary.point.distanceTo(point(plinthPoint,.5))<.1,'actual pale street plinth remains');
    } finally {disposeScene(model.group);}
  }
});

test('source-facing rays bind upper screens to the selected eastern wing while lower and hidden faces stay neutral', () => {
  assert.deepEqual(screen.faces.map(f=>f.faceIndex),[0,1]);
  const sourcePosition = screen.sourceBinding.position;
  const screenFace = screen.faces.find(f=>f.role==='upper-west-screen');
  for (const detail of ['near','medium']) {
    const model = createCivicNeighbourhood(site,{detail});
    try {
      model.group.updateMatrixWorld(true);
      for (const index of [3,4,5]) {
        const p = screenPanel(index), target = point([p[0],p[2]],p[1]);
        const hit = ray(model.group,point(sourcePosition,1.8),target);
        assert.ok(hit); assert.ok(hit.point.distanceTo(target)<.003,'first source-facing hit belongs to native1275502168 upper screen');
        if (detail==='near') assert.ok(inRegion(hit.uv,style.closeScreen));
        else assert.ok(hit.uv && Math.abs(hit.uv.x-style.solid[0])<1e-5 && Math.abs(hit.uv.y-style.solid[1])<1e-5);
      }
      // The foreground shelter really occludes part of the lower screen. Do not
      // remove its roof or bless a facade seen through a body to pass this ray.
      const lowerPanel = screenPanel(0), lowerTarget = point([lowerPanel[0],lowerPanel[2]],lowerPanel[1]);
      const lowerHit = ray(model.group,point(sourcePosition,1.8),lowerTarget);
      assert.ok(lowerHit && lowerHit.point.distanceTo(lowerTarget)>1);
      assert.ok(lowerHit.point.y>=shelter.roofLow && lowerHit.point.y<=shelter.roofLow+shelter.roofRise);
      for (const faceIndex of [0,1,2]) {
        const ring = screenBuilding.rings[0], a = ring[faceIndex], b = ring[faceIndex+1], mid = a.map((v,k)=>(v+b[k])/2);
        const east = (b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180), north = (b[1]-a[1])*111320, length = Math.hypot(east,north);
        let normal = [-north/length,east/length];
        if (areaInside(offsetMetres(mid,...normal),screenBuilding.rings)) normal=normal.map(v=>-v);
        const y=faceIndex===2?8:1.4, from=offsetMetres(mid,normal[0]*.8,normal[1]*.8), target=point(mid,y);
        const hit=ray(model.group,point(from,y),target,.1);
        assert.ok(hit && hit.point.distanceTo(target)<.005,'unobserved/lower native face has neutral body, not generic windows');
        assert.ok(!inRegion(hit.uv,style.closeScreen));
      }
      assert.ok(screenFace.normal[0]<-.9,'observed upper screen remains on west face of the eastern wing');
      assert.ok(distanceMetres(sourcePosition,screenBuilding.rings[0][1])<20);
    } finally {disposeScene(model.group);}
  }
});


test('actual shipped medium asset preserves shelter headroom, roof/support contact and selected screen panels', () => {
  const entry=STATIC_LODS[site.id],base=new URL('../public/game/assets/lods/',import.meta.url);
  const header=JSON.parse(readFileSync(new URL(entry.json,base))),bin=readFileSync(new URL(entry.binary,base));
  const buffer=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),root=new T.Group();
  assert.deepEqual(header.sourceIds,site.sourceIds);
  for(const item of header.meshes)root.add(new T.Mesh(decodeLodGeometry(item.geometry,buffer),new T.MeshStandardMaterial({...item.material,color:new T.Color().fromArray(item.material.color),emissive:new T.Color().fromArray(item.material.emissive||[0,0,0])})));
  try{
    root.updateMatrixWorld(true);
    const middle=center(shelterBuilding.rings),north=new T.Vector3(shelter.normal[0],0,-shelter.normal[1]);
    assert.equal(new T.Raycaster(point(middle,1.7),north.clone().negate(),0,4).intersectObject(root,true)[0],undefined,'packed asset has no opaque rear wall');
    for(const post of shelter.posts){
      const hit=new T.Raycaster(point(post.position,5),new T.Vector3(0,-1,0),0,5).intersectObject(root,true)[0];
      assert.ok(hit&&Math.abs(hit.point.y-post.height)<.006,'shipped roof still meets its authored support');
    }
    for(const index of [3,4,5]){
      const p=screenPanel(index),target=point([p[0],p[2]],p[1]);
      const hit=ray(root,point(screen.sourceBinding.position,1.8),target);
      assert.ok(hit&&hit.point.distanceTo(target)<.006,'shipped source-facing screen not reduced into the wrong facade');
    }
  }finally{disposeScene(root);}
});
