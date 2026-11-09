import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../public/game/three.module.js';
import {prepareFinanceNorthCanopy} from '../scripts/realism/civic-finance-north-canopy.mjs';
import {CIVIC_FINANCE_NORTH_CANOPY as canopy,CIVIC_PREPARED_ROOFS} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {distanceMetres,offsetMetres} from '../public/game/motion.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const context=read('tests/fixtures/independence-neighbourhood-context.json'),survey=read('docs/realism/osu-civic-roadside-survey.json');
const building=CIVIC_BUILDINGS.find(b=>b.id===1215731844),site=CIVIC_SITES.find(s=>s.zone===building.zone);
const middle=ring=>ring.slice(0,-1).reduce((sum,p)=>sum.map((v,k)=>v+p[k]/(ring.length-1)),[0,0]);
const centre=middle(building.rings[0]);
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});

test('northern canopy keeps exact native identity, separate4m source/3m model and historical historical source/parent office',()=>{
  const native=context.buildings.find(b=>b.id===building.id);
  assert.deepEqual(building.rings,native.geometry.coordinates);assert.equal(building.name,'');
  assert.equal(building.sourceWallHeight,4);assert.equal(building.wallHeight,3);
  assert.equal(building.family,'finance-north-entry-canopy');
  assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(building.id)).length,1);
  assert.equal(CIVIC_PREPARED_ROOFS.filter(r=>r.sourceId===building.id).length,1);
  const ref=read('docs/realism/reference-images.json').references.find(r=>r.id===canopy.referenceId);
  assert.equal(ref.captured_month,'2016-01');for(const k of ['captured_on','published_on','uploaded_on'])assert.equal(ref[k],null);
  assert.equal(canopy.currentAppearanceVerified,false);assert.equal(canopy.publicAdmissionVerified,false);
  assert.ok(canopy.sourceGaps.some(s=>s.includes('parent office')));
});

test('canopy preparation is immutable and rejects an unrelated plate, changed source height or guessed face',()=>{
  const seed=structuredClone(survey.financeNorthCanopy),b=structuredClone(building),before=structuredClone({seed,b});
  assert.deepEqual(prepareFinanceNorthCanopy(seed,b),canopy);assert.deepEqual({seed,b},before);
  for(const change of [{sourceId:1215731864},{frontFace:0},{referenceId:'neighbour-photo'}])assert.throws(()=>prepareFinanceNorthCanopy({...seed,...change},b));
  assert.throws(()=>prepareFinanceNorthCanopy(seed,{...b,wallHeight:4.5}),/native rectangle/);
  assert.equal(canopy.posts.length,3);assert.equal(canopy.geometry.positions.length/3,60);
  assert.ok(canopy.geometry.positions.every(Number.isFinite));assert.equal(canopy.roofCollider.minHeight,2.85);assert.equal(canopy.roofCollider.height,3.1);
});

test('source query cannot restore an invisible solid room; roof and posts have finite collision and public road stays clear',()=>{
  const all=civicColliders(site),p=physics();assert.ok(!all.some(c=>c.id==='civic:'+building.id));
  p.refresh(centre,true);assert.equal(p.collision(centre,.2,0),null);assert.equal(p.collision(centre,.03,1.3)?.id,canopy.roofCollider.id);assert.equal(p.collision(centre,.03,3.2),null);
  for(const c of canopy.colliders){assert.equal(all.filter(v=>v.id===c.id).length,1);const {bounds,...actual}=all.find(v=>v.id===c.id);assert.deepEqual(actual,c);}
  for(const post of canopy.posts){const at=middle(post.rings[0]);p.refresh(at,true);assert.equal(p.collision(at,.01,0)?.id,post.id);assert.equal(p.collision(at,.01,3.2),null);}
  const route=[[-.1963889,5.5492436],[-.1964792,5.549256],[-.1966668,5.549269]];
  let position=route[0],height=floorHeight(position,0);
  for(const end of [...route.slice(1),...route.slice(0,-1).reverse()]){const start=position,n=Math.ceil(distanceMetres(start,end)/.2);for(let i=1;i<=n;i++){const q=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(position,true);const moved=p.moveWalker(position,q,height);assert.ok(distanceMetres(q,moved.position)<.025);assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;}}
});

test('actual near, authored-medium and packed models retain open air, canopy soffit/top and source-visible supports',()=>{
  const h=read('public/game/assets/lods/independence-west-south.json'),bytes=readFileSync(new URL('../public/game/assets/lods/independence-west-south.bin',import.meta.url));
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
  for(const spec of h.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
  try{for(const root of [near.group,medium.group,packed]){
    root.updateMatrixWorld(true);assert.ok(modelCost(root).draws<=18);
    const top=new T.Raycaster(vector(centre,3.3),new T.Vector3(0,-1,0),0,.6).intersectObject(root,true)[0];assert.ok(top);assert.ok(Math.abs(top.point.y-3.1)<.003);
    const under=new T.Raycaster(vector(centre,2.6),new T.Vector3(0,1,0),0,.4).intersectObject(root,true)[0];assert.ok(under);assert.ok(Math.abs(under.point.y-2.85)<.003,'actual soffit is not an invisible floor-to-roof box');
    const openPoint=offsetMetres(centre,canopy.frame.axis[0]*.9,canopy.frame.axis[1]*.9);
    const open=new T.Raycaster(vector(openPoint,1.7),new T.Vector3(canopy.frame.normal[0],0,-canopy.frame.normal[1]),0,3.7).intersectObject(root,true);assert.equal(open.length,0,'no generic wall closes the open canopy');
    for(const post of canopy.posts){const at=middle(post.rings[0]),from=offsetMetres(at,canopy.frame.normal[0]*.4,canopy.frame.normal[1]*.4),start=vector(from,1.6),target=vector(at,1.6);assert.ok(new T.Raycaster(start,target.sub(start).normalize(),0,.5).intersectObject(root,true)[0],'support survives actual batching and packing');}
  }}finally{for(const root of [near.group,medium.group,packed])disposeScene(root);}
});

test('the canopy attaches to the exact parent edge; visible ground-floor glazing stays on the separate office owner',()=>{
  const parent=CIVIC_BUILDINGS.find(b=>b.id===canopy.parentSourceId),parentSite=CIVIC_SITES.find(s=>s.zone===parent.zone);
  assert.deepEqual(building.rings[0].slice(3),[parent.rings[0][19],parent.rings[0][18]]);
  assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(parent.id)).length,1);
  const h=read('public/game/assets/lods/independence-finance.json'),bytes=readFileSync(new URL('../public/game/assets/lods/independence-finance.bin',import.meta.url));
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
  for(const spec of h.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({color:new T.Color().fromArray(spec.material.color),side:T.DoubleSide})));
  const near=createCivicNeighbourhood(parentSite),medium=createCivicNeighbourhood(parentSite,{detail:'medium'});
  try{
    const a=parent.rings[0][18],b=parent.rings[0][19],mid=a.map((v,k)=>(v+b[k])/2),q=offsetMetres(mid,canopy.frame.axis[0]*.3,canopy.frame.axis[1]*.3),from=offsetMetres(q,canopy.frame.normal[0]*.6,canopy.frame.normal[1]*.6);
    const v=p=>{const[x,z]=areaLocal(parentSite,p);return new T.Vector3(x,1.7,z);};
    const expected=new T.Color('#435256').toArray();
    for(const root of [near.group,medium.group,packed]){
      root.updateMatrixWorld(true);const start=v(from),target=v(q),hit=new T.Raycaster(start,target.sub(start).normalize(),0,.8).intersectObject(root,true)[0];
      assert.ok(hit,'parent lower glazing renders behind the canopy');const colours=hit.object.geometry.attributes.color;
      if(colours)for(const i of [hit.face.a,hit.face.b,hit.face.c])for(let k=0;k<3;k++)assert.ok(Math.abs(colours.array[i*3+k]-expected[k])<1e-5,'visible parent glass replaces the neutral lower wall');
      else for(const [k,value] of hit.object.material.color.toArray().entries())assert.ok(Math.abs(value-expected[k])<1e-5);
    }
  }finally{for(const root of [near.group,medium.group,packed])disposeScene(root);}
});
