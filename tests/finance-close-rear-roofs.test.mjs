import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {CIVIC_FINANCE_REAR_ROOF_CONTEXT as batch, CIVIC_PREPARED_ROOFS} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS, CIVIC_SITES, civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaInside, areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {projectOnSegment} from '../public/game/motion.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';

const read = path => JSON.parse(readFileSync(new URL('../'+path,import.meta.url)));
const context = read('tests/fixtures/independence-neighbourhood-context.json');
const survey = read('docs/realism/osu-civic-roadside-survey.json');
const references = read('docs/realism/reference-images.json').references;
const expectedIds = [585974964,585974966,1017661994,1275496628,1275502160,1275502164,1275502166];
const site = CIVIC_SITES.find(s=>s.zone==='west-south');
const longitudeScale = 111320*Math.cos(site.position[1]*Math.PI/180);
const point = (p,y) => {const [x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const physics = () => createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});

// Witness points are triangulated independently from the pinned source polygon,
// not copied from the roof helper's metadata/triangles under test.
function interiorWitnesses(source) {
  const shape = new T.Shape(source.geometry.coordinates[0].slice(0,-1).map(p=>{
    const [x,z]=areaLocal(site,p);return new T.Vector2(x,-z);
  }));
  for(const ring of source.geometry.coordinates.slice(1)) shape.holes.push(new T.Path(ring.slice(0,-1).map(p=>{
    const [x,z]=areaLocal(site,p);return new T.Vector2(x,-z);
  })));
  const geometry = new T.ShapeGeometry(shape),p=geometry.attributes.position,indices=geometry.index.array,result=[];
  try {
    for(let i=0;i<indices.length;i+=3) {
      const triangle=[indices[i],indices[i+1],indices[i+2]],x=triangle.reduce((n,j)=>n+p.getX(j)/3,0),north=triangle.reduce((n,j)=>n+p.getY(j)/3,0);
      const geo=[site.position[0]+x/longitudeScale,site.position[1]+north/111320];
      if(areaInside(geo,source.geometry.coordinates)) result.push(geo);
    }
  } finally {geometry.dispose();}
  assert.ok(result.length,'source native polygon has usable interior witnesses');
  return result.slice(0,3);
}
function hasReflexCorner(ring) {
  const ps=ring.slice(0,-1),area=ring.slice(1).reduce((sum,p,i)=>sum+ring[i][0]*p[1]-p[0]*ring[i][1],0),orientation=Math.sign(area);
  return ps.some((p,i)=>{
    const a=ps[(i+ps.length-1)%ps.length],b=ps[(i+1)%ps.length];
    return ((p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]))*orientation<-1e-16;
  });
}
function notchWitness(source) {
  const rings=source.geometry.coordinates,ps=rings[0],west=Math.min(...ps.map(p=>p[0])),east=Math.max(...ps.map(p=>p[0]));
  const south=Math.min(...ps.map(p=>p[1])),north=Math.max(...ps.map(p=>p[1])),candidates=[];
  for(let x=1;x<32;x++)for(let y=1;y<32;y++) {
    const p=[west+(east-west)*x/32,south+(north-south)*y/32];
    if(areaInside(p,rings)||context.buildings.some(b=>b.id!==source.id&&areaInside(p,b.geometry.coordinates)))continue;
    const clearance=Math.min(...rings.flatMap(r=>r.slice(1).map((b,i)=>projectOnSegment(p,r[i],b).distance)));
    if(clearance>.3)candidates.push({position:p,clearance});
  }
  candidates.sort((a,b)=>b.clearance-a.clearance);
  assert.ok(candidates.length,'concave native footprint retains an independent open-notch witness');
  return candidates[0].position;
}
const witnesses = batch.sourceIds.map(id=>{
  const source=context.buildings.find(b=>b.id===id);
  return {source,inside:interiorWitnesses(source),notch:hasReflexCorner(source.geometry.coordinates[0])?notchWitness(source):null};
});
const expectedModelHeight = id => [585974964,585974966].includes(id)?15.2:4.5;
const physicalTop = (roof,p) => roof.bodySections
  ? roof.bodySections.find(s=>areaInside(p,s.rings))?.topHeight
  : roof.collisionTopMetres;

function assertActualRoofs(root) {
  root.updateMatrixWorld(true);
  for(const {source,inside,notch} of witnesses) {
    const roof=batch.roofs.find(r=>r.sourceId===source.id),expectedColour=new T.Color(roof.roofColor).toArray();
    for(const p of inside) {
      const hit=new T.Raycaster(point(p,25),new T.Vector3(0,-1,0),0,25).intersectObject(root,true)[0];
      assert.ok(hit,'native'+source.id+' has a real roof surface');
      assert.ok(Math.abs(hit.point.y-physicalTop(roof,p))<.003,'actual local model-height+.1m top agrees with its finite physical envelope');
      const colours=hit.object.geometry.attributes.color;
      assert.ok(colours,'roof keeps its individually bound context colour rather than generic corrugation');
      for(const index of [hit.face.a,hit.face.b,hit.face.c])for(let k=0;k<3;k++) {
        assert.ok(Math.abs(colours.array[index*3+k]-expectedColour[k])<1e-6,'source-bound roof colour survives material batching/packing');
      }
    }
    if(notch) {
      const hit=new T.Raycaster(point(notch,25),new T.Vector3(0,-1,0),0,20.55).intersectObject(root,true)[0];
      assert.equal(hit,undefined,'native'+source.id+' missing L/notch is not filled by a rectangular roof cap');
    }
    for(const hole of source.geometry.coordinates.slice(1)) {
      const p=[0,1].map(k=>hole.slice(0,-1).reduce((n,q)=>n+q[k]/(hole.length-1),0));
      const hit=new T.Raycaster(point(p,4.8),new T.Vector3(0,-1,0),0,.35).intersectObject(root,true)[0];
      assert.equal(hit,undefined,'actual native courtyard opening remains uncovered');
    }
  }
}

test('selected rear roof contexts retain seven native contours, names and default heights without accepting their appearance',()=>{
  assert.deepEqual(batch.sourceIds,expectedIds);
  assert.deepEqual(survey.financeCloseRearRoofContext.roofs.map(s=>s.sourceId).sort((a,b)=>a-b),expectedIds);
  assert.equal(batch.currentAppearanceVerified,false);
  assert.equal(batch.counts.rawTriangleVertices,(batch.counts.surfaceTriangles+batch.counts.capTriangles)*3);
  assert.ok(batch.counts.rawTriangleVertices<=768,'bounded offline context batch, not a raised connected-scene gate');
  for(const roof of batch.roofs) {
    const b=CIVIC_BUILDINGS.find(b=>b.id===roof.sourceId),source=context.buildings.find(b=>b.id===roof.sourceId);
    assert.deepEqual(roof.nativeRings,source.geometry.coordinates);assert.deepEqual(b.rings,source.geometry.coordinates);
    assert.equal(b.name,source.properties.name); assert.equal(source.properties.height,4.5);
    assert.equal(b.sourceWallHeight??b.wallHeight,4.5,'photo model updates do not overwrite the original default');
    assert.equal(b.wallHeight,expectedModelHeight(source.id));
    assert.equal(roof.sourceBodyHeightMetres,4.5);assert.equal(roof.modelBodyHeightMetres,expectedModelHeight(source.id));
    assert.equal(roof.wallHeight,expectedModelHeight(source.id));
    if(roof.bodySections)assert.equal(source.id,585974966,'only explicitly authored spur has stepped local heights');
    else assert.ok(Math.abs(roof.collisionTopMetres-(expectedModelHeight(source.id)+.1))<1e-9);
    assert.equal(roof.sourceGeometrySha256,createHash('sha256').update(JSON.stringify(source.geometry.coordinates)).digest('hex'));
    assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(source.id)).length,1);
    assert.equal(CIVIC_PREPARED_ROOFS.filter(r=>r.sourceId===source.id).length,1);
    assert.equal(roof.currentAppearanceVerified,false);
    if(![585974964,585974966].includes(source.id)) {assert.equal(roof.pitchUnresolved,true);assert.equal(roof.contextOnly,true);}
    assert.equal(b.currentAppearanceVerified,false);assert.equal(b.facadesNeutral,true);assert.equal(b.heightBoundedCollision,true);
    const originalSeed=survey.financeCloseRearRoofContext.roofs.find(s=>s.sourceId===source.id);
    assert.ok(roof.referenceIds.includes(originalSeed.referenceId),'later facade/height evidence retains the original roof-context lineage');
    const ref=references.find(r=>r.id===originalSeed.referenceId);assert.ok(ref);
    if(ref.id==='finance-dated-aerial-roofs-2025')assert.equal(ref.captured_on,'2025-04-11','dated source capture is distinct from review/publication');
    else assert.equal(ref.captured_on,null,'review/upload dates do not certify unknown aerial capture date');
    assert.equal(ref.published_on,null);assert.equal(ref.uploaded_on,null);assert.ok(ref.credit&&ref.license&&ref.source_url);
  }
  for(const id of [1215731844,1215731864,1275502168])assert.ok(!batch.sourceIds.includes(id),'held or separately authored record not silently added to this batch');
});

test('near and authored medium roofs preserve native concavities, bound source colours and one finite body collision each',t=>{
  const p=physics(),shapes=civicColliders(site);
  for(const {source,inside} of witnesses) {
    const roof=batch.roofs.find(r=>r.sourceId===source.id),sections=roof.bodySections||[{rings:source.geometry.coordinates,topHeight:roof.collisionTopMetres}];
    const bodies=shapes.filter(c=>c.id==='civic:'+source.id||c.id.startsWith('civic:'+source.id+':section:'));
    assert.equal(bodies.length,sections.length,'one finite collider per authored native section, one logical owner');
    for(const [i,section]of sections.entries()) {
      assert.equal(bodies[i].height,section.topHeight);assert.equal(bodies[i].minHeight,0);assert.deepEqual(bodies[i].rings,section.rings);
    }
    for(const witness of inside) {
      const top=physicalTop(roof,witness),body=bodies.find(c=>areaInside(witness,c.rings));assert.ok(body);
      p.refresh(witness,true);assert.equal(p.collision(witness,.02,0)?.id,body.id);
      assert.equal(p.collision(witness,.02,top-.05)?.id,body.id,'body/cap remains solid below its local visible top');
      assert.equal(p.collision(witness,.02,top+.05),null,'local low roof does not inherit an unbounded/high-spur collider');
    }
  }
  for(const detail of ['near','medium']) {
    const model=createCivicNeighbourhood(site,{detail});
    try {
      const cost=modelCost(model.group);assert.ok(cost.vertices>0);assert.ok(cost.draws<=18,'existing per-package draw gate');
      t.diagnostic(JSON.stringify({detail,westSouthVertices:cost.vertices,westSouthDraws:cost.draws,
        connected500000Gate:'retained in the existing full-precinct test; not inferred from one package'}));
      const bounds=new T.Box3().setFromObject(model.group);
      assert.ok(bounds.max.y<=site.height+.01,'native roof context does not outgrow the culling height');
      assertActualRoofs(model.group);
    } finally {disposeScene(model.group);}
  }
  assert.equal(witnesses.filter(w=>w.notch).length,5,'five concave native plates have independently selected open-notch probes');
  assert.equal(batch.counts.nativeHoles,0,'this real selection has no courtyard holes; reusable-helper hole coverage is a separate fixture');
});

test('shipped packed rear roofs preserve the seven native tops, individual colours and open notches',()=>{
  const base=new URL('../public/game/assets/lods/',import.meta.url),header=JSON.parse(readFileSync(new URL('independence-west-south.json',base)));
  const raw=readFileSync(new URL(header.binary,base)),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),root=new T.Group();
  for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide,
    vertexColors:!!spec.material.vertexColors,color:new T.Color().fromArray(spec.material.color)})));
  try {assertActualRoofs(root);}
  finally {disposeScene(root);}
});
