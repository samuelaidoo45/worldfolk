import {VALCO_SUPERMARKET_MAIN} from '../public/game/valco-supermarket-main-data.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {createMahamaNeighbourhood} from '../public/game/mahama-neighbourhood.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders,civicRoadClear,CIVIC_ACTIVITIES} from '../public/game/independence-neighbourhood-data.js';
import {STARLETS_JUNCTION} from '../public/game/starlets-junction-data.js';
import {CIVIC_ROADSIDE_HASHES,CIVIC_ROADSIDE_SURFACES,CIVIC_ROADSIDE_TREE,CIVIC_PARKING_SHADES,CIVIC_SOUTH_FRONTAGE} from '../public/game/civic-roadside-map.js';
import {civicRoadsideColliders,CIVIC_ROADSIDE_WALK,CIVIC_ROADSIDE_ACTIVITIES} from '../public/game/civic-roadside-data.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {distanceMetres,projectOnSegment,offsetMetres} from '../public/game/motion.js';
import {CITY_LANDMARKS,createCityLandmark} from '../public/game/city-landmarks.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url)),hash=b=>createHash('sha256').update(b).digest('hex');
const context=JSON.parse(read('tests/fixtures/independence-neighbourhood-context.json'));
const survey=JSON.parse(read('docs/realism/osu-civic-roadside-survey.json'));
test('street survey keeps native contours and labels separate from conflicting dated observations',()=>{
  for(const annotation of survey.buildings){
    const b=CIVIC_BUILDINGS.find(b=>b.id===annotation.sourceId),source=context.buildings.find(b=>b.id===annotation.sourceId);
    assert.deepEqual(b.rings,source.geometry.coordinates);assert.equal(b.name,source.properties.name);
    assert.equal(b.currentAppearanceVerified,false);assert.equal(b.identityStatus,annotation.identityStatus);
    assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(b.id)).length,1);
    if(b.family==='finance-close-open-shelter'){
      const cs=civicColliders(CIVIC_SITES.find(s=>s.zone===b.zone));
      assert.ok(!cs.some(c=>c.id==='civic:'+b.id),'open shelter must not regain an opaque body');
      assert.ok(cs.some(c=>c.id==='finance-close-shelter:roof'&&c.minHeight===b.wallHeight&&c.height===b.wallHeight+b.roofRise));
    }else if(b.family==='finance-north-entry-canopy'){
      const cs=civicColliders(CIVIC_SITES.find(s=>s.zone===b.zone));
      assert.ok(!cs.some(c=>c.id==='civic:'+b.id),'source canopy stays open below the fascia');
      assert.ok(cs.some(c=>c.id==='finance-north-canopy-roof'&&c.minHeight===2.85&&c.height===3.1));
    }else if(VALCO_SUPERMARKET_MAIN.fragmentIds.includes(b.id)){
      // These raw records now share one authored roof; a tiny fragment's own
      // unprepared roof metadata cannot define the connected roof's height.
      assert.equal(civicColliders(CIVIC_SITES.find(s=>s.zone===b.zone)).find(c=>c.id==='civic:'+b.id).height,VALCO_SUPERMARKET_MAIN.peakHeight);
    }else if(b.family!=='civic-parking-shade')assert.equal(civicColliders(CIVIC_SITES.find(s=>s.zone===b.zone)).find(c=>c.id==='civic:'+b.id).height,b.wallHeight+b.roofRise+((b.preparedHip||b.preparedRoof)&&['hip','flat'].includes(b.roof)?.1:0));
  }
});
test('prepared frontage ground never covers a native building and input hashes are current',()=>{
  for(const [p,digest] of Object.entries(CIVIC_ROADSIDE_HASHES))assert.equal(hash(read(p)),digest,p);
  assert.ok(CIVIC_ROADSIDE_SURFACES.length>=22);
  for(const surface of CIVIC_ROADSIDE_SURFACES)for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(surface.rings,b.rings),[],'native plate '+b.id);
});
test('actual walker reaches the photo stop, returns along the pavement and hits the visible tree trunk',()=>{
  const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
  let position=CIVIC_ROADSIDE_WALK[0];
  for(const end of [...CIVIC_ROADSIDE_WALK.slice(1),...CIVIC_ROADSIDE_WALK.slice(0,-1).reverse()]){
    const start=position,n=Math.ceil(distanceMetres(start,end)/.5);
    for(let i=1;i<=n;i++){
      const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(position,true);
      assert.ok(civicRoadClear(to,.3));const moved=p.moveWalker(position,to,0);
      assert.ok(distanceMetres(moved.position,to)<.03,'connected public footpath');position=moved.position;
    }
  }
  const turret=civicRoadsideColliders('west-north').find(c=>c.id==='civic-roadside-stair-turret'),native=CIVIC_BUILDINGS.find(b=>b.id===413669984),projecting=turret.rings[0].find(q=>!areaInside(q,native.rings));
  assert.ok(projecting,'rounded stair projects from the native end wall');p.refresh(projecting,true);assert.equal(p.collision(projecting,.12,3)?.id,'civic-roadside-stair-turret');
  const activity=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='civic-roadside-frontage-photo');assert.equal(activity.kind,'photo');p.refresh(activity.position,true);assert.equal(p.collision(activity.position,.32,activity.elevation),null);
  const tree=civicRoadsideColliders('west-north').find(c=>c.id==='civic-roadside-tree'),ring=tree.rings[0],center=[0,1].map(k=>ring.slice(0,-1).reduce((s,p)=>s+p[k],0)/4);p.refresh(center,true);assert.ok(p.collision(center,.28,0));assert.equal(civicRoadsideColliders('west-north'),civicRoadsideColliders('west-north'));
});
test('civic ledger accounts for ordinary plates and road features without invented acceptance',()=>{
  const ledger=JSON.parse(read('docs/realism/osu-civic-component-ledger.json'));
  for(const [p,digest] of Object.entries(ledger.sourceHashes))assert.equal(hash(read(p)),digest,p);
  assert.equal(ledger.buildings.length,158);assert.equal(ledger.roads.length,151);
  assert.deepEqual(new Set(ledger.buildings.map(b=>b.sourceId)),new Set(context.buildings.map(b=>b.id)));
  assert.equal(ledger.counts.nativeContextOnly,102);assert.equal(ledger.counts.authoredEstimatePartial,56);assert.equal(ledger.counts.completionPercent,null);
  assert.ok(ledger.buildings.every(b=>!b.currentAppearanceAccepted&&b.dailyLifeReview==='open'));
});
test('street changes remain within the unchanged precinct resource limits without callbacks',()=>{
  const site=CIVIC_SITES.find(s=>s.zone==='west-north'),m=createCityLandmark(site),cost=modelCost(m.group);
  assert.ok(cost.vertices<13000);assert.ok(cost.draws<=18);assert.equal(m.update,undefined);
  m.group.traverse(o=>{if(o.isMesh)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));});disposeScene(m.group);
  const medium=createCivicNeighbourhood(site,{detail:'medium'}),[x,z]=areaLocal(site,CIVIC_ROADSIDE_TREE.position);medium.group.updateMatrixWorld(true);
  const canopy=new T.Raycaster(new T.Vector3(x,20,z),new T.Vector3(0,-1,0),0,13).intersectObject(medium.group,true);
  assert.ok(canopy.length,'grounded shade tree identity remains in the authored distant model');disposeScene(medium.group);
});

test('parking shade is open below its roof and closed fence keeps the public photo route outside',()=>{
  const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
  for(const shade of CIVIC_PARKING_SHADES){
    const r=shade.rings[0],a=[0,1].map(k=>(r[0][k]+r[3][k])/2),b=[0,1].map(k=>(r[1][k]+r[2][k])/2);let current=a;
    for(let i=1;i<=40;i++){const to=a.map((v,k)=>v+(b[k]-v)*i/40);p.refresh(current,true);const moved=p.moveWalker(current,to,0);assert.ok(distanceMetres(to,moved.position)<.03);current=moved.position;}
    const center=a.map((v,k)=>(v+b[k])/2);p.refresh(center,true);assert.equal(p.collision(center,.28,0),null);assert.equal(p.collision(center,.28,2)?.id,'civic-shade-roof:'+shade.sourceId);
    p.refresh(shade.posts[0],true);assert.match(p.collision(shade.posts[0],.1,0)?.id||'',/^civic-shade-post:/);
    assert.ok(!civicColliders(CIVIC_SITES.find(s=>s.zone==='west-north')).some(c=>c.id==='civic:'+shade.sourceId),'no hidden solid native box');
  }
  p.refresh(CIVIC_SOUTH_FRONTAGE.photo,true);assert.equal(p.collision(CIVIC_SOUTH_FRONTAGE.photo,.32,0),null);assert.ok(civicRoadClear(CIVIC_SOUTH_FRONTAGE.photo,.32));
  const westernPost=STARLETS_JUNCTION.southFence.a;
  p.refresh(westernPost,true);assert.ok(p.collision(westernPost,.2,0)?.noDoor,'the fitted boundary remains closed');
  assert.ok(CIVIC_ACTIVITIES.some(a=>a.id==='civic-south-office-photo'));
});
test('rotated native gables retain the measured long direction and have closed end walls',()=>{
  const b=CIVIC_BUILDINGS.find(b=>b.id===413670094),site={id:'gable-review',name:'gable review',zone:b.zone,position:b.rings[0][0]},model=createMahamaNeighbourhood(site,{masses:[b],baseGround:false,roofSubdivisions:1});
  const r=b.rings[0].slice(0,-1).map(p=>areaLocal(site,p)),edge=r.map((p,i)=>[p,r[(i+1)%r.length]]).sort((a,b)=>Math.hypot(b[1][0]-b[0][0],b[1][1]-b[0][1])-Math.hypot(a[1][0]-a[0][0],a[1][1]-a[0][1]))[0];
  const direction=new T.Vector3(edge[1][0]-edge[0][0],0,edge[1][1]-edge[0][1]).normalize(),center=new T.Vector3(r.reduce((s,p)=>s+p[0],0)/r.length,b.wallHeight+.10+b.roofRise*.5,r.reduce((s,p)=>s+p[1],0)/r.length);
  model.group.updateMatrixWorld(true);
  for(const side of[-1,1]){const axis=direction.clone().multiplyScalar(side),start=center.clone().addScaledVector(axis,-100),expected=100+Math.min(...r.map(p=>new T.Vector3(p[0],center.y,p[1]).sub(center).dot(axis))),hits=new T.Raycaster(start,axis,0,150).intersectObject(model.group,true);assert.ok(hits.length,'gable end closes the attic');assert.ok(Math.abs(hits[0].distance-expected)<.25,'cap follows the native end plane');}
  disposeScene(model.group);
});

test('Interior native veranda steps and closed body agree with shared pedestrian/server floors',async()=>{
 const {CIVIC_INTERIOR_FRONTAGE:F,civicInteriorPoint:point}=await import('../public/game/civic-roadside-data.js');
 const {floorHeight,precinctNavigation}=await import('../public/game/precinct-navigation.js');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const source=context.buildings.find(b=>b.id===F.sourceId),b=CIVIC_BUILDINGS.find(b=>b.id===F.sourceId);
 assert.deepEqual(b.rings,source.geometry.coordinates);assert.equal(b.currentAppearanceVerified,false);
 assert.deepEqual(pc.difference(F.bodyRings,b.rings),[],'solid body stays inside native envelope');
 assert.equal(precinctNavigation(F.frame),F.navigation);
 let current=point(0,-3),height=0;const visited=[];
 const walk=to=>{p.refresh(current,true);const m=p.moveWalker(current,to,height);assert.ok(distanceMetres(m.position,to)<.03,'open center staircase and veranda');current=m.position;height=m.elevation;assert.equal(floorHeight(current,height),height);visited.push(height);};
 for(let z=-3;z<1.05;z+=.06)walk(point(0,z));
 assert.equal(height,F.porchHeight);assert.ok(visited.includes(.18));
 for(let z=1.0;z>=-3;z-=.06)walk(point(0,z));assert.equal(height,0,'can return to public ground');
 const inside=point(0,F.recess+.2);p.refresh(inside,true);assert.equal(p.collision(inside,.12,F.porchHeight)?.id,'civic:'+F.sourceId,'inner doorway stays closed');
 const porch=point(0,.8);p.refresh(porch,true);assert.equal(p.collision(porch,.28,F.porchHeight),null,'no hidden original native box in the veranda');
 assert.equal(p.collision(porch,.28,F.wallHeight-.1)?.id,'civic-interior-roof','roof blocks at roof height');
 const post=point(F.columns[0].x,F.columns[0].z);p.refresh(post,true);assert.match(p.collision(post,.1,F.porchHeight+F.railHeight+.1)?.id||'',/^civic-interior-column:/);
 const rail=F.navigation.solids[0],q=point(rail.x,rail.z);p.refresh(q,true);assert.equal(p.collision(q,.1,F.porchHeight)?.id,'precinct-surface');
 p.refresh(F.photo,true);assert.equal(p.collision(F.photo,.32,0),null);assert.ok(civicRoadClear(F.photo,.32));
 assert.ok(CIVIC_ACTIVITIES.some(a=>a.id==='interior-ministry-facade-photo'));
});

test('prepared native hip roofs cover exact contours and close raised notch edges without filling holes',async()=>{
 const {CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js');
 const {prepareNativeHipRoof}=await import('../scripts/realism/native-hip-roof.mjs');
 const point=(x,y)=>[-.195+x/110800,5.552+y/111320];
 const synthetic={id:'hole-hip',rings:[[[0,0],[40,0],[40,18],[0,18],[0,0]].map(p=>point(...p)),[[16,5],[24,5],[24,11],[16,11],[16,5]].map(p=>point(...p))],wallHeight:4.5,roofRise:1.2,roofColor:'#959b82'};
 const roofs=[...CIVIC_PREPARED_ROOFS,prepareNativeHipRoof(synthetic)];
 assert.equal(CIVIC_PREPARED_ROOFS.length,40);
 const area=multi=>multi.reduce((sum,rings)=>sum+rings.reduce((total,r,i)=>{const origin=r[0],a=Math.abs(r.slice(1).reduce((n,p,j)=>n+(r[j][0]-origin[0])*(p[1]-origin[1])-(p[0]-origin[0])*(r[j][1]-origin[1]),0)/2)*110800*111320;return total+(i?-a:a);},0),0);
 for(const roof of roofs){
  const b=roof.sourceId===synthetic.id?synthetic:CIVIC_BUILDINGS.find(b=>b.id===roof.sourceId);
  assert.deepEqual(roof.nativeRings,b.rings);assert.equal(roof.sourceGeometrySha256,hash(JSON.stringify(b.rings)));
  const faces=roof.surfaceTriangles.map(t=>[t.map(p=>[p[0],p[2]])]).map(([r])=>[[...r,r[0]]]);
  const combined=pc.union(...faces);assert.ok(area(pc.difference([b.rings],combined))<.03,'no missing native roof area');assert.ok(area(pc.difference(combined,[b.rings]))<.03,'no roof outside source contour/hole');
  const ys=roof.surfaceTriangles.flat().map(p=>p[1]);assert.ok(Math.max(...ys)<=b.wallHeight+.1+b.roofRise+1e-5);assert.ok(Math.max(...ys)>b.wallHeight+b.roofRise*.95);
  assert.ok(roof.capTriangles.length,'raised cut edges are closed down to the wall');
  for(const t of roof.surfaceTriangles){const [a,b,c]=t;assert.ok(t.flat().every(Number.isFinite));const winding=(b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]);assert.ok(winding>=-1e-18,'roof face points upward');}
 }
});

test('rear trees and clipped surface layers preserve clear routes and distant canopy identity',async()=>{
 const {CIVIC_REAR_TREES}=await import('../public/game/civic-roadside-data.js');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true}),site=CIVIC_SITES.find(s=>s.zone==='east-north');
 assert.equal(CIVIC_REAR_TREES.length,4);
 for(const tree of CIVIC_REAR_TREES){
  assert.ok(civicRoadClear(tree.position,tree.trunkRadius));assert.ok(!CIVIC_BUILDINGS.some(b=>areaInside(tree.position,b.rings)));
  p.refresh(tree.position,true);assert.equal(p.collision(tree.position,.1,0)?.id,'civic-rear-tree:'+tree.id);
  assert.ok(civicColliders(site).find(c=>c.id==='civic-rear-tree:'+tree.id).height===tree.height*.75);
 }
 const added=CIVIC_ROADSIDE_SURFACES.filter(s=>s.id.startsWith('interior-rear-')||s.id.startsWith('civic-northeast-')||s.id.startsWith('civic-north-garden-'));
 assert.ok(added.some(s=>s.kind==='grass')&&added.some(s=>s.kind==='paving')&&added.some(s=>s.kind==='earth'));
 for(const a of added)for(const b of CIVIC_ROADSIDE_SURFACES)if(a!==b)assert.deepEqual(pc.intersection(a.rings,b.rings),[],'no coplanar overlap at '+a.id+'/'+b.id);
 const medium=createCivicNeighbourhood(site,{detail:'medium'});medium.group.updateMatrixWorld(true);
 for(const tree of CIVIC_REAR_TREES){const[x,z]=areaLocal(site,tree.position),hits=new T.Raycaster(new T.Vector3(x,tree.height+2,z),new T.Vector3(0,-1,0),0,tree.height+2).intersectObject(medium.group,true);assert.ok(hits.length&&hits[0].point.y>tree.height*.6,'distant canopy retained');}
 assert.ok(new T.Box3().setFromObject(medium.group).max.y<=site.height+.2,'descriptor bounds include canopy height');disposeScene(medium.group);
});

test('northern native roof planes reach the same visible heights in near and distant construction',async()=>{
 const {CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js');
 const ids=[413669908,413670028,413670036,413670094,1759472894];
 const site=CIVIC_SITES.find(s=>s.zone==='west-north');
 for(const detail of ['near','medium']){
  const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);
  try{for(const id of ids){
   const b=CIVIC_BUILDINGS.find(b=>b.id===id),roof=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===id);
   assert.deepEqual(b.rings,context.buildings.find(b=>b.id===id).geometry.coordinates,'native plate stays in place');
   assert.equal(roof.kind,b.roof);assert.equal(b.currentAppearanceVerified,false);
   // Interior points of every prepared roof face prove actual model wiring,
   // including the narrow notched hip; the raw layout alone is insufficient.
   for(const triangle of roof.surfaceTriangles){
    const center=[0,1,2].map(k=>triangle.reduce((sum,p)=>sum+p[k],0)/3);
    const [x,z]=areaLocal(site,[center[0],center[2]]);
    const hit=new T.Raycaster(new T.Vector3(x,30,z),new T.Vector3(0,-1,0),0,30).intersectObject(model.group,true)[0];
    assert.ok(hit,'roof visible at native face '+id+'/'+detail);
    assert.ok(Math.abs(hit.point.y-center[1])<.004,'near/distant roof follows prepared ridge plane '+id+'/'+detail);
    const expected=new T.Color(roof.roofColor),colours=hit.object.geometry.attributes.color;
    assert.ok(colours,'recorded roof colour survives the shared batch');
    for(const index of [hit.face.a,hit.face.b,hit.face.c])for(const [component,key] of [['X','r'],['Y','g'],['Z','b']])
     assert.ok(Math.abs(colours['get'+component](index)-expected[key])<1e-6,'no generic-palette colour substitution');
   }
  }}finally{disposeScene(model.group);}
 }
});

test('prepared hip tops agree with native collision and package height envelopes',async()=>{
 const {CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js');
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 for(const roof of CIVIC_PREPARED_ROOFS){
  const b=CIVIC_BUILDINGS.find(b=>b.id===roof.sourceId),site=CIVIC_SITES.find(s=>s.zone===b.zone);
  const solid=civicColliders(site).find(c=>c.id===(b.family==='finance-north-entry-canopy'?'finance-north-canopy-roof':b.family==='finance-close-open-shelter'?'finance-close-shelter:roof':'civic:'+b.id)),top=Math.max(...roof.surfaceTriangles.flat().map(p=>p[1]));
  assert.ok(top<=solid.height+.00001,'rendered hip cannot exceed its solid roof '+b.id);
  assert.ok(top<=site.height+.00001,'descriptor includes the prepared roof '+b.id);
  const high=roof.surfaceTriangles.find(t=>t.every(p=>p[1]>b.wallHeight+.03));
  if(!high)continue;
  const point=[0,2].map(k=>high.reduce((sum,p)=>sum+p[k],0)/3);
  physics.refresh(point,true);
  assert.equal(physics.collision(point,.01,top-.03)?.id,solid.id,'solid below roof (outside shared .02m top-contact tolerance)');
 }
});

test('bound water tower is open below its tank, has matching supports and retains a bounded distant silhouette',async()=>{
 const {CIVIC_WATER_TOWER:t,CIVIC_WEST_COMPOUND}=await import('../public/game/civic-roadside-map.js');
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const site=CIVIC_SITES.find(s=>s.zone===t.zone),near=t.geometry.positions.length/3,medium=t.mediumGeometry.positions.length/3;
 assert.ok(medium<near);assert.ok(t.height<=site.height);assert.equal(t.colliders.length,38);
 physics.refresh(t.position,true);
 assert.equal(physics.collision(t.position,.2,0),null,'no invisible ground box underneath the elevated tank');
 assert.equal(physics.collision(t.position,.2,4),null,'support-frame middle remains open');
 const earth=CIVIC_ROADSIDE_SURFACES.filter(s=>s.id.startsWith(t.id+'-earth-'));
 assert.ok(earth.length&&earth.every(s=>s.kind==='earth'),'support feet sit on the referenced bare apron');
 for(const s of earth)for(const other of CIVIC_ROADSIDE_SURFACES)if(s!==other)assert.deepEqual(pc.intersection(s.rings,other.rings),[],'bare apron partitions planting and paving');
 for(const c of t.colliders.filter(c=>c.id.includes(':leg-'))){const r=c.rings[0],center=[0,1].map(k=>r.slice(0,-1).reduce((sum,p)=>sum+p[k],0)/(r.length-1));assert.ok(earth.some(s=>areaInside(center,s.rings)),'each grounded post is on bare earth');}

 assert.equal(physics.collision(t.position,.1,t.deckTop+.3)?.id,t.id+':tank');
 for(const c of t.colliders){
  for(const building of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(c.rings,building.rings),[],'native record remains intact');
  for(const w of CIVIC_WEST_COMPOUND.entrance.colliders)if(c.minHeight<w.height&&c.height>w.minHeight)assert.deepEqual(pc.intersection(c.rings,w.rings),[],'posts clear the existing booth and canopy');
  if(!c.id.includes(':leg-'))continue;
  const r=c.rings[0],center=[0,1].map(k=>r.slice(0,-1).reduce((sum,p)=>sum+p[k],0)/(r.length-1));
  physics.refresh(center,true);assert.equal(physics.collision(center,.01,1)?.id,c.id,'visible support is solid');
 }
 for(const detail of ['near','medium']){
  const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);
  try{const [x,z]=areaLocal(site,t.position),top=new T.Raycaster(new T.Vector3(x+.04,t.height+1,z+.03),new T.Vector3(0,-1,0),0,2).intersectObject(model.group,true)[0];
   assert.ok(top&&Math.abs(top.point.y-t.height)<.003,'tank rests at the declared top in '+detail);
   assert.equal(new T.Raycaster(new T.Vector3(x,.2,z),new T.Vector3(0,1,0),0,3).intersectObject(model.group,true).length,0,'open visible frame interior in '+detail);
   const bounds=new T.Box3().setFromObject(model.group);assert.ok(bounds.max.y<=site.height+.2,'streaming descriptor contains the tank');
  }finally{disposeScene(model.group);}
 }
});

test('screened stair retains two distinct tiers and the photographed pale dividing band',async()=>{
 const {CIVIC_WATER_TOWER:t,CIVIC_ROADSIDE_TURRET:stair}=await import('../public/game/civic-roadside-map.js');
 const site=CIVIC_SITES.find(s=>s.zone===t.zone),model=createCivicNeighbourhood(site);model.group.updateMatrixWorld(true);
 const outside=offsetMetres(stair.position,t.normal[0]*5,t.normal[1]*5),[x,z]=areaLocal(site,outside),[X,Z]=areaLocal(site,stair.position),direction=new T.Vector3(X-x,0,Z-z).normalize();
 try{for(const y of [4.7,8.1,6.4]){
  const hit=new T.Raycaster(new T.Vector3(x,y,z),direction,0,5).intersectObject(model.group,true)[0];assert.ok(hit);
  assert.equal(hit.object.material.map?.name==='worldfolk-civic-breeze-screen',y!==6.4,'the middle tier is pale structure, not one continuous screen');
 }}finally{disposeScene(model.group);}
});

test('native-clipped court paint stays on paving, clears the service lane and retains usable ground',async()=>{
 const {CIVIC_NORTH_COURT:court}=await import('../public/game/civic-roadside-map.js');
 const {CIVIC_ROADS}=await import('../public/game/independence-neighbourhood-map.js');
 const {roadWidth}=await import('../public/game/street-safety.js');
 const paving=CIVIC_ROADSIDE_SURFACES.filter(s=>court.surfaceIds.includes(s.id));
 assert.equal(paving.length,2);assert.ok(court.sourceAreaM2>1200&&court.retainedAreaM2>700&&court.retainedAreaM2<710);
 assert.ok(paving.every(s=>s.materialKind==='asphalt'),'court must not inherit the pale concrete paving material');
 assert.equal(court.bays.length,8);assert.equal(court.held.length,7);assert.equal(court.publicAdmissionVerified,false);
 for(const s of paving)for(const other of CIVIC_ROADSIDE_SURFACES)if(s!==other)assert.deepEqual(pc.intersection(s.rings,other.rings),[],'no overlapping court ground');
 for(const paint of court.paintRings){
  assert.deepEqual(pc.difference(paint,...paving.map(s=>s.rings)),[],'paint fits retained paving');
  for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(paint,b.rings),[],'no paint on native wall/roof');
  for(const p of paint.flat())for(const road of CIVIC_ROADS)for(let i=1;i<road.coordinates.length;i++)
   assert.ok(projectOnSegment(p,road.coordinates[i-1],road.coordinates[i]).distance>=roadWidth(road.class)/2+.19,'service lane remains unpainted');
 }
 const pixel=([x,y])=>[-.196774+(x-500)*.000402/600,5.551873-(y-700)*.000133/200];
 const a=pixel([530,660]),b=pixel([1050,840]),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 let position=a;
 for(let i=1;i<=160;i++){const target=a.map((v,k)=>v+(b[k]-v)*i/160);physics.refresh(position,true);const moved=physics.moveWalker(position,target,0);assert.ok(distanceMetres(moved.position,target)<.03,'court aisle and retained service lane remain usable');position=moved.position;}
 const site=CIVIC_SITES.find(s=>s.zone==='west-north'),model=createCivicNeighbourhood(site);model.group.updateMatrixWorld(true);
 try{const face=court.geometry.indices.slice(0,3).map(i=>court.geometry.positions.slice(i*3,i*3+3)),middle=[0,1,2].map(k=>face.reduce((sum,p)=>sum+p[k],0)/3),[x,z]=areaLocal(site,[middle[0],middle[2]]);
  const hit=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0),0,1).intersectObject(model.group,true)[0];
  assert.ok(Math.abs(hit.point.y-.043)<.001,'actual model contains the paint above the court');
 }finally{disposeScene(model.group);}
});

test('northern curved walk is connected and clear while unbound office photos assign no tenant',()=>{
 const walk=survey.rearBlock.pathSeeds.find(s=>s.id==='civic-northeast-walk');
 const surfaces=CIVIC_ROADSIDE_SURFACES.filter(s=>s.id.startsWith(walk.id));
 assert.equal(surfaces.length,1,'one continuous path polygon after native exclusions');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 let coveredDistance=0;
 for(let i=1;i<walk.coordinates.length;i++){
  const a=walk.coordinates[i-1],b=walk.coordinates[i],length=distanceMetres(a,b),count=Math.ceil(length/.2);
  for(let j=1;j<=count;j++){
   const q=a.map((v,k)=>v+(b[k]-v)*j/count),previous=a.map((v,k)=>v+(b[k]-v)*(j-1)/count);
   const onPath=surfaces.some(s=>areaInside(q,s.rings)||s.rings.some(r=>r.slice(1).some((end,k)=>projectOnSegment(q,r[k],end).distance<.001)));
   assert.ok(onPath,'every traced centre sample stays on the drawn path or its exact endpoint boundary');
   p.refresh(previous,true);const moved=p.moveWalker(previous,q,0);
   assert.ok(distanceMetres(moved.position,q)<.03,'rendered path has no hidden native box or new tree obstruction');coveredDistance+=length/count;
  }
 }
 assert.ok(coveredDistance>45,'a full curved garden walk, not a disconnected path fragment');
 for(const id of [413670074,1759472896]){
  const b=CIVIC_BUILDINGS.find(b=>b.id===id);assert.equal(b.family,'mapped-context');assert.equal(b.name,'');
  assert.ok(!b.referenceIds?.includes('npc-gallery-screened-wing-2021-unbound'),'unlocated gallery image must not become facade/tenant evidence');
 }
 assert.equal(survey.rearBlock.northGardenReview.captureDate,null);
});

test('raised street pavements share rendered heights, pedestrian steps and server elevation validation',async()=>{
 const {CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-data.js');
 const {precinctPoint,floorHeight,validatedElevation,precinctNavigation}=await import('../public/game/precinct-navigation.js');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const site=CIVIC_SITES.find(s=>s.zone==='west-north'),m=createCivicNeighbourhood(site);m.group.updateMatrixWorld(true);
 try{for(const w of CIVIC_RAISED_WALKS.filter(w=>w.zone==='west-north'&&w.pavingPattern!=='plain')){
  assert.equal(precinctNavigation(w.frame),w.navigation);assert.deepEqual(w.rings,CIVIC_ROADSIDE_SURFACES.find(s=>s.id===w.id).rings);
  const surface=w.navigation.surfaces[0],low=surface.x-surface.w/2,high=surface.x+surface.w/2;
  let position=precinctPoint(w.frame,low-1,0),elevation=0;
  const walk=x=>{const target=precinctPoint(w.frame,x,0);p.refresh(position,true);const moved=p.moveWalker(position,target,elevation);assert.ok(distanceMetres(moved.position,target)<.03);assert.equal(validatedElevation(position,target,elevation,moved.elevation),moved.elevation);position=moved.position;elevation=moved.elevation;};
  for(let x=low-1;x<high-.55;x+=.1)walk(x);
  assert.equal(elevation,w.frame.height,'can walk the raised run without extending through its clipped building edge');
  for(let x=high-.55;x>low-1;x-=.1)walk(x);
  assert.equal(elevation,0,'can return to street ground');
  assert.equal(floorHeight(precinctPoint(w.frame,high+1,0),0),0,'no ghost floor past clipped end');
  const center=w.frame.position;assert.equal(floorHeight(center,0),w.frame.height);p.refresh(center,true);
  assert.equal(p.collision(center,.1,w.frame.height),null);assert.equal(p.vehicleCollision(center,w.frame.rotation,'car'),true,'ground-level vehicles see the raised kerb');assert.equal(validatedElevation(center,center,w.frame.height,0),null,'cannot save a player underneath the paving');
  const[x,z]=areaLocal(site,center),hit=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0),0,1).intersectObject(m.group,true)[0];assert.ok(Math.abs(hit.point.y-w.frame.height)<.002,'visible top agrees with shared floor');
 }}finally{disposeScene(m.group);}
 const junction=[-.1963257,5.5512804];p.refresh(junction,true);assert.equal(p.vehicleCollision(junction,30,'car'),false,'native road mouth remains clear');
});

test('solar posts and their elevated parts have matching bounded collision and survive the medium model',async()=>{
 const {CIVIC_SOLAR_STREETLIGHTS}=await import('../public/game/civic-roadside-data.js');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true}),site=CIVIC_SITES.find(s=>s.zone==='west-north');
 assert.equal(CIVIC_SOLAR_STREETLIGHTS.length,2);
 for(const lamp of CIVIC_SOLAR_STREETLIGHTS){
  assert.ok(civicRoadClear(lamp.position,.1));p.refresh(lamp.position,true);assert.equal(p.collision(lamp.position,.02,0)?.id,'civic-solar:'+lamp.id+':pole');
  const panel=lamp.colliders.find(c=>c.id.endsWith(':panel-top')),r=panel.rings[0],q=r[0].map((v,k)=>v*.8+r[1][k]*.2);p.refresh(q,true);
  assert.equal(p.collision(q,.01,0),null,'open below panel, no hidden ground box');assert.ok(p.collision(q,.01,panel.minHeight));
  assert.ok(lamp.geometry.positions.every(Number.isFinite));assert.ok(lamp.geometry.indices.every(i=>i<lamp.geometry.positions.length/3));
 }
 const medium=createCivicNeighbourhood(site,{detail:'medium'});medium.group.updateMatrixWorld(true);
 try{for(const lamp of CIVIC_SOLAR_STREETLIGHTS){const[x,z]=areaLocal(site,lamp.position),hit=new T.Raycaster(new T.Vector3(x,9,z),new T.Vector3(0,-1,0),0,3).intersectObject(medium.group,true);assert.ok(hit.some(h=>h.point.y>7),'distant PV cap retained');}}finally{disposeScene(medium.group);}
});

test('civic street and frontage indexing preserves every expanded Float32 attribute bit',async()=>{
 const {indexCivicStreetGeometry}=await import('../public/game/civic-street-elements.js');
 for(const zone of ['west-north','west-south','east-north']){
 const model=createCivicNeighbourhood(CIVIC_SITES.find(s=>s.zone===zone));
 try{const meshes=[];model.group.traverse(o=>{if(o.material?.userData.civicStreetPaving||o.material?.userData.civicStreetSolarPaint||o.material?.userData.civicFrontagePrepared)meshes.push(o)});assert.ok(meshes.length);
  for(const mesh of meshes){const indexed=mesh.geometry,expanded=indexed.toNonIndexed(),before=Object.fromEntries(Object.entries(expanded.attributes).map(([k,a])=>[k,hash(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength))]));mesh.geometry=expanded;indexed.dispose();indexCivicStreetGeometry(model.group);const after=mesh.geometry.toNonIndexed();try{for(const [key,a]of Object.entries(after.attributes))assert.equal(hash(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength)),before[key],key+' exact triangle attribute stream');assert.ok(mesh.geometry.attributes.position.count<after.attributes.position.count);}finally{after.dispose();}}
 }finally{disposeScene(model.group);}
 }
});

test('shared street draw retains painted walls, paving and solar colours without uncoloured fallback faces',()=>{
 const model=createCivicNeighbourhood(CIVIC_SITES.find(s=>s.zone==='west-north'));
 try{let mesh;model.group.traverse(o=>{if(o.material?.userData.civicStreetSolarPaint)mesh=o});assert.ok(mesh);
  assert.deepEqual(mesh.material.color.toArray(),[1,1,1]);const c=mesh.geometry.attributes.color,palette=['#d8d5c7','#aaa79b','#9ba19a','#d5d5c7','#284759','#737c79','#424d4b','#ffffff','#50745f','#b7a465','#d7d1b9','#262b28','#303a3b','#3c4647','#675344','#182323','#273e53','#5b718b','#996b70','#637f85','#d0c8b4','#efeee4','#536061','#ebeae2','#a8443d'].map(hex=>new T.Color(hex).toArray()),found=new Set();
  for(let i=0;i<c.count;i++){const index=palette.findIndex(p=>Math.abs(p[0]-c.getX(i))<1e-6&&Math.abs(p[1]-c.getY(i))<1e-6&&Math.abs(p[2]-c.getZ(i))<1e-6);assert.ok(index>=0,'every shared face keeps an explicit original/component colour');found.add(index);}
  assert.equal(found.size,palette.length);const tex=mesh.material.map,offset=(Math.floor(.9*tex.image.height)*tex.image.width+Math.floor(.9*tex.image.width))*4;
  assert.deepEqual([...tex.image.data.slice(offset,offset+4)],[255,255,255,255],'old paint samples an unchanged white multiplier');assert.equal(tex.generateMipmaps,false,'atlas mip averages must not tint plain walls');
 }finally{disposeScene(model.group);}
});

test('corner earth respects all native plates and existing paving while the conflicting apron stays held',async()=>{
 const {CIVIC_CORNER_REVIEW:r}=await import('../public/game/civic-roadside-map.js');
 const surfaces=CIVIC_ROADSIDE_SURFACES.filter(s=>s.id.startsWith('starlets-corner-earth-'));
 assert.equal(surfaces.length,2);assert.ok(surfaces.every(s=>s.kind==='earth'));
 assert.ok(r.pavingTraceAreaM2>50);assert.ok(r.pavingRetainedAreaM2<.2);assert.equal(r.pavingRendered,false);
 assert.ok(!CIVIC_ROADSIDE_SURFACES.some(s=>s.id.startsWith('starlets-corner-paving')),'no forced road slab or tiny isolated remnant');
 for(const s of surfaces)for(const other of CIVIC_ROADSIDE_SURFACES)if(other!==s)assert.deepEqual(pc.intersection(s.rings,other.rings),[],'bare verge does not cover the raised/flat paving');
 assert.ok(CIVIC_ROADSIDE_SURFACES.some(s=>s.kind==='earth'&&areaInside(CIVIC_ROADSIDE_TREE.position,s.rings)),'existing trunk stays on the retained bare verge');
 for(const s of surfaces)for(const q of s.rings[0])assert.ok(civicRoadClear(q,.1),'native road edge remains clear');
 assert.equal(survey.cornerReview.aerialCaptureDate,null);assert.equal(survey.cornerReview.streetCaptureDate,'2024-08');
});

test('historical notice has a clear reading approach, shared pole/board collision and a blue distant face',async()=>{
 const {CIVIC_ACCESS_BOARDS}=await import('../public/game/civic-roadside-data.js');
 const {floorHeight,validatedElevation}=await import('../public/game/precinct-navigation.js');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true}),site=CIVIC_SITES.find(s=>s.zone==='west-north');
 const board=CIVIC_ACCESS_BOARDS[0],read=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='civic-access-read:'+board.id);
 assert.deepEqual(board.lines,['NO COMMERCIAL','VEHICLE','NO PARKING','BEYOND THIS POINT']);assert.equal(board.routeRestrictionApplied,false);
 assert.equal(read.kind,'watch');assert.equal(floorHeight(read.position,0),read.elevation);
 let position=CIVIC_ROADSIDE_WALK[0],height=floorHeight(position,0);
 for(const end of [read.position,CIVIC_ROADSIDE_WALK[0]]){const start=position,n=Math.ceil(distanceMetres(start,end)/.1);for(let i=1;i<=n;i++){
  const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(position,true);const moved=p.moveWalker(position,to,height);
  assert.ok(distanceMetres(moved.position,to)<.03,'approach and return remain open');assert.equal(validatedElevation(position,to,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;
 }}
 p.refresh(board.position,true);assert.equal(p.collision(board.position,.01,0)?.id,'civic-access:'+board.id+':pole');
 const angle=board.heading*Math.PI/180,off=offsetMetres(board.position,.5*Math.cos(angle)+.05*Math.sin(angle),-.5*Math.sin(angle)+.05*Math.cos(angle));p.refresh(off,true);
 assert.equal(p.collision(off,.01,0),null,'walkable beneath the elevated edge');assert.equal(p.collision(off,.01,board.centerHeight)?.id,'civic-access:'+board.id+':board');
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);
  try{const front=offsetMetres(board.position,3*Math.sin(angle),3*Math.cos(angle)),[x,z]=areaLocal(site,front),[tx,tz]=areaLocal(site,board.position),direction=new T.Vector3(tx-x,0,tz-z).normalize();
   const hit=new T.Raycaster(new T.Vector3(x,board.centerHeight,z),direction,0,3.1).intersectObject(model.group,true)[0];
   assert.ok(hit&&Math.abs(hit.distance-2.93)<.005,'visible face agrees with its elevated collision envelope and sits ahead of the post');
   if(detail==='medium'){const c=hit.object.geometry.attributes.color,index=hit.face.a,blue=new T.Color('#224884');assert.ok(Math.abs(c.getZ(index)-blue.b)<1e-6,'texture-free distant board stays blue');}
   else {const tex=hit.object.material.map;assert.ok(tex&&tex.image.data);assert.ok(hit.uv.x>.12&&hit.uv.x<.38&&hit.uv.y<.47,'front samples the notice, not plain paint/PV/pavers');
    const viewerSides=[-1,1].map(side=>{const q=offsetMetres(front,-side*.4*Math.cos(angle),side*.4*Math.sin(angle)),[x,z]=areaLocal(site,q);return new T.Raycaster(new T.Vector3(x,board.centerHeight,z),direction,0,3.1).intersectObject(model.group,true)[0].uv.x;});
    assert.ok(viewerSides[0]<viewerSides[1],'text reads left-to-right from the signed approach, not mirrored by the geographic frame');
   }
  }finally{disposeScene(model.group);}
 }
});

test('western return pavement supports a connected corner walk and never becomes a bounding-box floor',async()=>{
 const {CIVIC_WEST_COMPOUND:F,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-data.js');
 const {floorHeight,validatedElevation,precinctPoint}=await import('../public/game/precinct-navigation.js');
 const w=CIVIC_RAISED_WALKS.find(w=>w.id===F.path.connectTo),route=[CIVIC_ROADSIDE_WALK[0],...F.path.coordinates.slice().reverse()];
 assert.ok(w.rings[0].length>10,'connected corner contour, not an uncut rectangular seed');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 let current=route[0],elevation=floorHeight(current,0),travelled=0;
 for(const end of [...route.slice(1),...route.slice(0,-1).reverse()]){const start=current,n=Math.ceil(distanceMetres(start,end)/.1);for(let i=1;i<=n;i++){
  const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(current,true);const moved=p.moveWalker(current,to,elevation);
  assert.ok(distanceMetres(to,moved.position)<.03,'actual pedestrian follows the public return path');assert.ok(civicRoadClear(to,.3),'public walking line stays clear of driving lanes');assert.equal(moved.elevation,.14);assert.equal(validatedElevation(current,to,elevation,moved.elevation),.14);
  travelled+=distanceMetres(current,to);current=moved.position;elevation=moved.elevation;
 }}assert.ok(travelled>30,'out and back across the complete traced turn');
 for(let i=1;i<F.path.coordinates.length-1;i++){const a=F.path.coordinates[i-1],q=F.path.coordinates[i],b=F.path.coordinates[i+1],normal=(a,b)=>{const x=(b[0]-a[0])*110800,z=(b[1]-a[1])*111320,L=Math.hypot(x,z);return[-z/L,x/L];},n1=normal(a,q),n2=normal(q,b),n=[n1[0]+n2[0],n1[1]+n2[1]],L=Math.hypot(...n);
  for(const side of[-1,1]){const probe=offsetMetres(q,side*.3*n[0]/L,side*.3*n[1]/L);if(civicRoadClear(probe,.25)&&!CIVIC_BUILDINGS.some(b=>areaInside(probe,b.rings)))assert.equal(floorHeight(probe,0),.14,'corner joins support side steps outside the retained native road-margin mask');}
 }
 let outsideFound=false;const s=w.navigation.surfaces[0];
 for(let x=s.x-s.w/2;x<s.x+s.w/2&&!outsideFound;x+=1)for(let z=s.z-s.d/2;z<s.z+s.d/2&&!outsideFound;z+=1){const q=precinctPoint(w.frame,x,z);if(!areaInside(q,w.rings)&&floorHeight(q,0)===0)outsideFound=true;}
 assert.ok(outsideFound,'missing concave corner remains ordinary ground');
 const model=createCivicNeighbourhood(CIVIC_SITES.find(s=>s.zone==='west-north'));model.group.updateMatrixWorld(true);
 try{for(const q of F.path.coordinates){const[x,z]=areaLocal(CIVIC_SITES.find(s=>s.zone==='west-north'),q),hit=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0),0,1).intersectObject(model.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-.14)<.002,'visible top matches the shared corner floor');}}
 finally{disposeScene(model.group);}
});

test('prepared paving tiles preserve concave and holed surface coverage within the shared atlas',async()=>{
 const {prepareCivicPavement}=await import('../scripts/realism/civic-frontage-geometry.mjs');
 const {CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-map.js');
 const point=(x,z)=>offsetMetres([-.196,5.551],x,-z),synthetic={id:'corner-hole',rings:[[[0,0],[12,0],[12,8],[6,8],[6,12],[0,12],[0,0]].map(p=>point(...p)),[[2,2],[4,2],[4,4],[2,4],[2,2]].map(p=>point(...p))]};
 const hole=prepareCivicPavement(synthetic,{a:point(0,0),b:point(12,0)},.14,'synthetic-regression');
 const area=multi=>multi.reduce((n,rs)=>n+rs.reduce((n,r,i)=>{const a=r[0];return n+(i?-1:1)*Math.abs(r.slice(1).reduce((n,p,j)=>n+(r[j][0]-a[0])*(p[1]-a[1])-(p[0]-a[0])*(r[j][1]-a[1]),0)/2)*110800*111320;},0),0);
 for(const w of [...CIVIC_RAISED_WALKS,hole]){
  const g=w.geometry,faces=[];for(let i=0;i<g.indices.length;i+=3){const ids=g.indices.slice(i,i+3);if(ids.every(i=>i<g.topVertexCount)){const ring=ids.map(i=>[g.positions[i*3],g.positions[i*3+2]]);faces.push([[...ring,ring[0]]]);}}
  // Boolean sweep predicates are unstable for tiny near-collinear triangles
  // expressed as geographic degrees. Compare the exact same geometry in a
  // local metre frame; preserve the existing physical-area tolerances/holes.
  const origin=w.rings[0][0],sx=111320*Math.cos(origin[1]*Math.PI/180),local=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*111320];
  const metricFaces=faces.map(rs=>rs.map(r=>r.map(local))),metricRings=w.rings.map(r=>r.map(local));
  const metricArea=multi=>multi.reduce((n,rs)=>n+rs.reduce((n,r,i)=>{const a=r[0];return n+(i?-1:1)*Math.abs(r.slice(1).reduce((n,p,j)=>n+(r[j][0]-a[0])*(p[1]-a[1])-(p[0]-a[0])*(r[j][1]-a[1]),0)/2);},0),0);
  const cover=pc.union(...metricFaces);if(w===hole)assert.ok(metricArea(pc.intersection(cover,[synthetic.rings[1].map(local)]))<1e-5,'hole stays open within Float32 boundary tolerance');assert.ok(metricArea(pc.difference(cover,[metricRings]))<.03,'no top outside the exact rings');assert.ok(metricArea(pc.difference([metricRings],cover))<.03,'no missing tile or filled hole');
  if(w.pavingPattern==='plain'){
   if(w.weatheringEstimated){for(let i=0;i<g.topVertexCount;i++)assert.ok(g.uv[i*2]>=style.closeGround[0]-1e-6&&g.uv[i*2]<=style.closeGround[2]+1e-6&&g.uv[i*2+1]>=style.closeGround[1]-1e-6&&g.uv[i*2+1]<=style.closeGround[3]+1e-6,'weathered plain tops stay within the original grain cell');}
   else for(let i=0;i<g.topVertexCount;i++)assert.deepEqual(g.uv.slice(i*2,i*2+2),[.9,.9],'plain concrete never samples block-paving joints');
   continue;
  }
  if(w.pavingPattern==='planting'){const {plantingGround:r}=await import('../public/game/civic-street-style.js').then(m=>m.CIVIC_STREET_STYLE);for(let i=0;i<g.topVertexCount;i++)assert.ok(g.uv[i*2]>=r[0]-1e-6&&g.uv[i*2]<=r[2]+1e-6&&g.uv[i*2+1]>=r[1]-1e-6&&g.uv[i*2+1]<=r[3]+1e-6);continue;}
  for(let i=0;i<g.topVertexCount;i++){assert.ok(g.uv[i*2]>=-1e-6&&g.uv[i*2]<=style.pavingScale[0]*48+1e-6);assert.ok(g.uv[i*2+1]>=.5-1e-6&&g.uv[i*2+1]<=1+1e-6,'wide corner never samples notice/PV/plain-paint cells');}
 }
});

test('western planting stems and red rail have shared obstacles clear of the new public pavement',async()=>{
 const {CIVIC_WEST_COMPOUND:F,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-data.js');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.deepEqual(F.plants.map(p=>p.kind),['banana','palm']);
 for(const plant of F.plants){for(const g of Object.values(plant.groups)){assert.ok(g.positions.every(Number.isFinite));assert.ok(g.indices.every(i=>i<g.positions.length/3));}
  if(plant.kind==='palm'){const p=plant.groups.leaf.positions;assert.ok(p.some((v,i)=>i%3===1&&Math.abs(v-plant.colliders[0].height)<1e-6),'fronds attach at the solid trunk crown instead of floating above it');}
  for(const c of plant.colliders){const r=c.rings[0],q=[0,1].map(k=>r.slice(0,-1).reduce((n,p)=>n+p[k],0)/(r.length-1));assert.ok(civicRoadClear(q,.15));assert.ok(!CIVIC_RAISED_WALKS.some(w=>areaInside(q,w.rings)));p.refresh(q,true);assert.equal(p.collision(q,.01,0)?.id,c.id);}
 }
 const q=F.rail.a.map((v,k)=>(v+F.rail.b[k])/2);p.refresh(q,true);assert.equal(p.collision(q,.01,0)?.id,F.rail.id);assert.ok(civicRoadClear(q,.15));
});

test('annex ridge follows its native long axis and only bound faces receive observed facade details',async()=>{
 const {CIVIC_WEST_COMPOUND:F,CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js');
 const b=CIVIC_BUILDINGS.find(b=>b.id===F.annex.sourceId),roof=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===b.id),site=CIVIC_SITES.find(s=>s.zone==='west-north');
 assert.equal(roof.kind,'gable');assert.equal(roof.planes,2);assert.deepEqual(roof.nativeRings,b.rings);
 assert.ok(Math.abs(Math.max(...roof.surfaceTriangles.flat().map(p=>p[1]))-civicColliders(site).find(c=>c.id==='civic:'+b.id).height)<1e-5,'visible ridge and solid native collider share the same top');
 const high=roof.surfaceTriangles.flat().filter(p=>p[1]>b.wallHeight+b.roofRise-.001),unique=[...new Map(high.map(p=>[p[0]+','+p[2],p])).values()];assert.equal(unique.length,2,'one long ridge, with both native end planes closed');
 const a=areaLocal(site,[unique[0][0],unique[0][2]]),B=areaLocal(site,[unique[1][0],unique[1][2]]),edge=b.rings[0].slice(1).map((q,i)=>[b.rings[0][i],q]).sort((a,b)=>distanceMetres(...b)-distanceMetres(...a))[0].map(p=>areaLocal(site,p));
 const u=[B[0]-a[0],B[1]-a[1]],v=[edge[1][0]-edge[0][0],edge[1][1]-edge[0][1]];assert.ok(Math.abs((u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)))>.99999);
 const model=createCivicNeighbourhood(site);model.group.updateMatrixWorld(true);
 try{for(const [index,fraction,expected]of[[F.annex.roadFaceIndex,.5,'screen'],[F.annex.endFaceIndex,F.annex.endDoorFraction,'metal'],[3,.5,'plain']]){
  const r=b.rings[0],a=r[index],end=r[index+1],q=a.map((v,k)=>v+(end[k]-v)*fraction),dx=(end[0]-a[0])*110800,dy=(end[1]-a[1])*111320,L=Math.hypot(dx,dy);let n=[-dy/L,dx/L];if(areaInside(offsetMetres(q,...n),b.rings))n=n.map(v=>-v);
  const [x,z]=areaLocal(site,offsetMetres(q,n[0],n[1])),[tx,tz]=areaLocal(site,q),hit=new T.Raycaster(new T.Vector3(x,1.3,z),new T.Vector3(tx-x,0,tz-z).normalize(),0,1.05).intersectObject(model.group,true)[0];assert.ok(hit);
  if(expected==='screen')assert.equal(hit.object.material.map?.name,'worldfolk-civic-breeze-screen');
  if(expected==='metal')assert.deepEqual(hit.object.material.color.toArray(),new T.Color('#424d4b').toArray());
  if(expected==='plain')assert.notEqual(hit.object.material.map?.name,'worldfolk-civic-breeze-screen','unseen rear is not given an invented screened facade');
 }}finally{disposeScene(model.group);}
});

test('dated entrance booth has a real window recess and elevated canopy without blocking the public return',async()=>{
 const {CIVIC_WEST_COMPOUND:F,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-data.js');
 const e=F.entrance,a=e.heading*Math.PI/180,at=(x,z)=>offsetMetres(e.position,x*Math.cos(a)+z*Math.sin(a),-x*Math.sin(a)+z*Math.cos(a));
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true}),site=CIVIC_SITES.find(s=>s.zone==='west-north');
 assert.equal(e.publicAdmission,false);assert.equal(e.dimensionsEstimated,true);assert.equal(e.captureDate,'2024-08');
 const apron=CIVIC_ROADSIDE_SURFACES.filter(s=>s.id.startsWith('west-booth-bare-apron-'));assert.equal(apron.length,1);assert.ok(apron.every(s=>s.kind==='earth'));assert.ok(apron.some(s=>areaInside(at(0,1.25),s.rings)),'visible booth approach is bare ground, not a grass blanket');for(const s of apron)for(const other of CIVIC_ROADSIDE_SURFACES)if(other!==s)assert.deepEqual(pc.intersection(s.rings,other.rings),[],'apron partitions the planting/paving');
 assert.equal(e.historicSign,'NATIONAL LOTTERY AUTHORITY');assert.ok(e.colliders.every(c=>c.noDoor));
 for(const c of e.colliders){for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(c.rings,b.rings),[],'no duplicate native plate');for(const w of CIVIC_RAISED_WALKS)assert.deepEqual(pc.intersection(c.rings,w.rings),[],'public pavement remains outside the booth');}
 p.refresh(e.position,true);assert.equal(p.collision(e.position,.01,0)?.id,e.id+':rear');
 const overhang=at(e.width/2+.12,0);p.refresh(overhang,true);assert.equal(p.collision(overhang,.01,0),null,'can walk under projecting canopy outside body');assert.equal(p.collision(overhang,.01,e.bodyHeight+.03)?.id,e.id+':canopy');
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);
  try{const front=at(.4,3),target=at(.4,0),[x,z]=areaLocal(site,front),[tx,tz]=areaLocal(site,target),direction=new T.Vector3(tx-x,0,tz-z).normalize();
   const hit=new T.Raycaster(new T.Vector3(x,1.3,z),direction,0,3.1).intersectObject(model.group,true)[0];assert.ok(hit);assert.ok(Math.abs(hit.distance-(3-e.depth/2+e.windowRecess-.015))<.005,'dark window is recessed behind the front jambs');
   const c=hit.object.geometry.attributes.color,expected=new T.Color('#424d4b');assert.ok(Math.abs(c.getX(hit.face.a)-expected.r)<1e-6);
   const [cx,cz]=areaLocal(site,overhang),top=new T.Raycaster(new T.Vector3(cx,3,cz),new T.Vector3(0,-1,0),0,1.1).intersectObject(model.group,true)[0];assert.ok(Math.abs(top.point.y-(e.bodyHeight+e.canopyThickness))<.002,'same visible/collision canopy top');
   const side=at(3,0),[sx,sz]=areaLocal(site,side),[ex,ez]=areaLocal(site,e.position),sideHit=new T.Raycaster(new T.Vector3(sx,1.2,sz),new T.Vector3(ex-sx,0,ez-sz).normalize(),0,3).intersectObject(model.group,true)[0];
   assert.ok(sideHit&&Math.abs(sideHit.distance-(3-e.width/2-.012))<.005,'closed side shutter faces the western source viewpoint, not its hidden opposite');
   if(detail==='near'){const hits=[-.4,.4].map(side=>{const q=at(side,3),[x,z]=areaLocal(site,q);return new T.Raycaster(new T.Vector3(x,e.bodyHeight+e.canopyThickness/2,z),direction,0,3.1).intersectObject(model.group,true)[0];});
    assert.ok(hits.every(h=>h.uv.x>192/style.width&&h.uv.x<384/style.width&&h.uv.y<16/128),'fascia uses its own original lettering region');assert.ok(hits[0].uv.x>hits[1].uv.x,'geographic reflection does not mirror the dated lettering');
   }
  }finally{disposeScene(model.group);}
 }
});

test('near green fence has shared plinth and close-bar collision, preserving its uncertain farther extent',async()=>{
 const {CIVIC_WEST_COMPOUND:F,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-data.js');
 const f=F.fence,p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.ok(f.length>52&&f.length<54);assert.equal(f.remainingExtentVerified,false);
 for(const c of f.colliders){for(const w of CIVIC_RAISED_WALKS)assert.deepEqual(pc.intersection(c.rings,w.rings),[]);for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(c.rings,b.rings),[]);assert.ok(c.rings.flat().every(q=>civicRoadClear(q,.1)));}
 const q=f.a.map((v,k)=>v+(f.b[k]-v)*.37);p.refresh(q,true);assert.ok(p.collision(q,.1,0)?.id.startsWith(f.id));assert.equal(p.collision(q,.1,.8)?.id,f.id+':bars');
 assert.ok(f.barSpacing<.3,'closely spaced bars justify one narrow human collision envelope');
 assert.ok(f.geometry.positions.every(Number.isFinite));assert.ok(f.geometry.indices.every(i=>i<f.geometry.positions.length/3));
});

test('western concrete street walk joins the existing corner, supports shared elevation and reaches a persistent viewing stop',async()=>{
 const {CIVIC_WEST_STREET:S,CIVIC_WEST_COMPOUND:F,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-data.js');
 const {floorHeight,validatedElevation}=await import('../public/game/precinct-navigation.js');
 const w=CIVIC_RAISED_WALKS.find(w=>w.id===S.walk.id+'-0');assert.ok(w);assert.equal(w.pavingPattern,'plain');assert.equal(CIVIC_RAISED_WALKS.filter(w=>w.zone==='west-north').length,3);
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true}),route=[CIVIC_ROADSIDE_WALK[0],...F.path.coordinates.slice().reverse(),...S.walk.coordinates.slice(1)];let position=route[0],elevation=floorHeight(position,0),distance=0;
 for(const end of [...route.slice(1),...route.slice(0,-1).reverse()]){const start=position,n=Math.ceil(distanceMetres(start,end)/.15);for(let i=1;i<=n;i++){
  const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(position,true);const moved=p.moveWalker(position,to,elevation);assert.ok(distanceMetres(moved.position,to)<.03,'connected corner/concrete walk remains passable');assert.equal(moved.elevation,.14);assert.equal(validatedElevation(position,to,elevation,moved.elevation),.14);assert.ok(civicRoadClear(to,.3),'walker stays outside driving lanes');distance+=distanceMetres(position,to);position=moved.position;elevation=moved.elevation;
 }}assert.ok(distance>140,'full extended out-and-back route');
 const activity=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='civic-west-street-watch');assert.equal(activity.kind,'watch');assert.equal(floorHeight(activity.position,0),activity.elevation);p.refresh(activity.position,true);assert.equal(p.collision(activity.position,.32,.14),null);
});

test('western street trees share clear solid stems, bare ground and smaller distant crowns',async()=>{
 const {CIVIC_WEST_STREET:S,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-data.js');
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true}),site=CIVIC_SITES.find(s=>s.zone==='west-north');
 assert.equal(S.currentConditionAccepted,false);assert.deepEqual(S.plants.map(p=>p.kind),['broadleaf','broadleaf','broadleaf','palm','palm']);
 for(const plant of S.plants){assert.ok(CIVIC_ROADSIDE_SURFACES.some(s=>s.kind==='earth'&&areaInside(plant.position,s.rings)),'source tree bed remains bare rather than lawn');for(const c of plant.colliders){for(const w of CIVIC_RAISED_WALKS)assert.deepEqual(pc.intersection(c.rings,w.rings),[]);p.refresh(plant.position,true);assert.equal(p.collision(plant.position,.01,0)?.id,c.id);assert.ok(civicRoadClear(plant.position,plant.trunkRadius+.15));}
  if(plant.kind==='broadleaf')assert.ok(plant.mediumGroups.leaf.positions.length<plant.groups.leaf.positions.length,'distant crown retains identity with fewer faces');
  else assert.equal(plant.colliders[0].height,plant.trunkHeight,'tall palm fronds attach at their actual trunk crown');
 }
 for(const detail of ['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);try{for(const plant of S.plants){const[x,z]=areaLocal(site,plant.position),hit=new T.Raycaster(new T.Vector3(x,15,z),new T.Vector3(0,-1,0),0,15).intersectObject(m.group,true);assert.ok(hit.some(h=>h.point.y>plant.colliders[0].height),'crown remains above each grounded stem');}}finally{disposeScene(m.group);}}
});


test('adjoining west office ensemble keeps all four native records and the open courtyard',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js');
 assert.deepEqual(F.sourceIds,[23967999,1762890724,1762890726,1762890730]);
 const main=CIVIC_BUILDINGS.find(b=>b.id===F.sourceId);assert.equal(main.wallHeight,13.6);assert.equal(main.rings.length,2);
 assert.equal(main.name,'Ministry of Communications','retained native label is not overwritten by current tenant guesses');assert.equal(main.currentAppearanceVerified,false);
 const site=CIVIC_SITES.find(s=>s.zone===F.zone),hole=main.rings[1],center=[0,1].map(k=>hole.slice(0,-1).reduce((sum,p)=>sum+p[k],0)/(hole.length-1));
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);try{const[x,z]=areaLocal(site,center);assert.equal(new T.Raycaster(new T.Vector3(x,20,z),new T.Vector3(0,-1,0),0,19.8).intersectObject(model.group,true).length,0,'courtyard stays open in '+detail);const bounds=new T.Box3().setFromObject(model.group);assert.ok(bounds.max.y<=site.height+.2);assert.equal(model.update,undefined);}finally{disposeScene(model.group);}}
});

test('western office cooling units and closed fence use matching visible solid envelopes',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js');
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const site=CIVIC_SITES.find(s=>s.zone===F.zone),model=createCivicNeighbourhood(site);model.group.updateMatrixWorld(true);
 try{for(const u of F.units){physics.refresh(u.position,true);assert.equal(physics.collision(u.position,.01,u.base+.1)?.id,u.id);if(u.base>2)assert.equal(physics.collision(u.position,.01,u.base-2),null,'vertical gap between cooling tiers remains open');else assert.equal(physics.collision(u.position,.01,0)?.id,u.id,'low wall unit blocks a standing player at head height');const[x,z]=areaLocal(site,u.position),top=new T.Raycaster(new T.Vector3(x,u.base+u.height+.2,z),new T.Vector3(0,-1,0),0,.4).intersectObject(model.group,true)[0];assert.ok(top&&Math.abs(top.point.y-u.base-u.height)<.004,'rendered unit matches collider');}
 for(const post of F.posts){physics.refresh(post.position,true);assert.ok(physics.collision(post.position,.01,0));assert.ok(civicRoadClear(post.position,.2));const[x,z]=areaLocal(site,post.position),hit=new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0),0,3).intersectObject(model.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-post.height)<.003);}
 assert.equal(civicRoadsideColliders(F.zone),civicRoadsideColliders(F.zone),'reuses prepared collision data');
 }finally{disposeScene(model.group);}
});

test('western office public paving and bare verge preserve connected walking and clear native lanes',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js'),pieces=CIVIC_ROADSIDE_SURFACES.filter(s=>s.id.startsWith(F.id));
 assert.ok(pieces.some(s=>s.kind==='paving'));assert.ok(pieces.some(s=>s.kind==='earth'));
 for(const s of pieces)for(const other of CIVIC_ROADSIDE_SURFACES)if(s!==other)assert.deepEqual(pc.intersection(s.rings,other.rings),[]);
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 let position=F.ground.a;
 for(const end of [F.ground.b,F.ground.a]){const start=position,n=Math.ceil(distanceMetres(start,end)/.3);for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);assert.ok(civicRoadClear(to,.3));const moved=physics.moveWalker(position,to,0);assert.ok(distanceMetres(moved.position,to)<.03,'actual walker traverses the public frontage');position=moved.position;}}
 const activity=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='starlets-west-office-photo');physics.refresh(activity.position,true);assert.equal(physics.collision(activity.position,.32,0),null);
});


test('office bare verge is on the fence side of the retained public paving, without inventing a surveyed lawn or kerb',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js');
 const review=JSON.parse(read('docs/realism/starlets-public-ground-review.json'));
 assert.notEqual(review.followup.secondSource.pano,'KEj2StYl1HV8PtWikUke0g');assert.equal(review.followup.secondSource.captureMonth,'2024-08');assert.equal(review.followup.currentAppearanceAccepted,false);assert.equal(review.followup.groundExtentAccepted,false);assert.equal(review.followup.pavingRetained,true);
 const main=CIVIC_BUILDINGS.find(b=>b.id===F.sourceId),origin=main.rings[0][F.frontEdgeIndex];
 const outward=p=>{const[x,z]=areaLocal({position:origin},p);return x*F.normal[0]-z*F.normal[1]};
 const pieces=CIVIC_ROADSIDE_SURFACES.filter(s=>s.id.startsWith(F.id));assert.equal(pieces.length,2);
 const earth=pieces.find(s=>s.kind==='earth'),paving=pieces.find(s=>s.kind==='paving');assert.ok(earth&&paving);
 const band=s=>s.rings[0].map(outward),earthBand=band(earth),pavingBand=band(paving);
 assert.ok(Math.min(...earthBand)>F.fence.frontOutset+F.fence.postWidth/2+.25,'bare strip is outside the existing fence, with no access change');
 assert.ok(Math.max(...earthBand)<Math.min(...pavingBand),'fence → bare verge → paving → road order follows the closer source');
 assert.equal(F.verge.surfaceExtentEstimated,true);assert.equal(F.ground.surfaceExtentEstimated,true);assert.equal(F.currentAppearanceVerified,false);
 for(const other of CIVIC_ROADSIDE_SURFACES)if(other!==earth)assert.deepEqual(pc.intersection(earth.rings,other.rings),[]);
 for(const p of earth.rings[0])assert.ok(civicRoadClear(p,0),'no road narrowing or earth over native lanes');
});

test('walker crosses the corrected office verge, returns to the photo stop and retains shared ground and existing fence collision',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js');
 const {precinctFloors,validatedElevation}=await import('../public/game/precinct-navigation.js');
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const middle=s=>s.a.map((v,k)=>(v+s.b[k])/2),activity=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='starlets-west-office-photo');let position=middle(F.ground),height=0;
 for(const end of [middle(F.verge),F.verge.a,F.verge.b,middle(F.ground),activity.position]){const start=position,n=Math.ceil(distanceMetres(start,end)/.2);for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const moved=physics.moveWalker(position,to,height);assert.ok(distanceMetres(moved.position,to)<.025,'public walking remains connected');assert.ok([0,.035].includes(moved.elevation));assert.equal(validatedElevation(position,moved.position,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;}}
 assert.deepEqual(precinctFloors(position),[.035]);assert.equal(validatedElevation(position,position,.035,.035),.035,'existing photo stop keeps its shared shallow level');const oldEarth=offsetMetres(middle(F.ground),F.normal[0]*1.44,F.normal[1]*1.44);assert.deepEqual(precinctFloors(oldEarth),[0],'removed outer earth strip leaves no ghost floor');assert.equal(validatedElevation(oldEarth,oldEarth,.035,0),0,'old position can settle to its existing underlying grade');assert.equal(validatedElevation(position,position,0,1),null,'the surface creates no invented raised floor');
 physics.refresh(F.posts[4].position,true);assert.ok(physics.collision(F.posts[4].position,.2,0),'private fence remains closed');
 const site=CIVIC_SITES.find(s=>s.zone===F.zone),point=middle(F.verge);
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);try{const[x,z]=areaLocal(site,point),hit=new T.Raycaster(new T.Vector3(x,.2,z),new T.Vector3(0,-1,0),0,.3).intersectObject(model.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-.035)<.001,'both detail levels match the retained shared 0.035m surface level');}finally{disposeScene(model.group);}}
});

test('native mono and flat roof planes retain holes and close the visible cap envelope',async()=>{
 const {prepareNativeMonoRoof,prepareNativeFlatRoof}=await import('../scripts/realism/native-hip-roof.mjs'),point=(x,y)=>[-.196+x/110800,5.55+y/111320];
 const source={id:'valco-hole-roof',rings:[[[0,0],[20,0],[20,8],[0,8],[0,0]].map(p=>point(...p)),[[7,2],[12,2],[12,5],[7,5],[7,2]].map(p=>point(...p))],wallHeight:3,roofRise:.5,roofColor:'#909389'};
 for(const roof of [prepareNativeMonoRoof(source),prepareNativeMonoRoof({...source,roofSlopeSign:-1}),prepareNativeFlatRoof({...source,roofRise:0})]){
  assert.equal(roof.planes,1);assert.deepEqual(roof.nativeRings,source.rings);assert.ok(roof.capTriangles.length);
  for(const tri of roof.surfaceTriangles){const p=[0,2].map(k=>tri.reduce((n,v)=>n+v[k],0)/3);assert.ok(areaInside(p,source.rings),'no roof cap over the native hole');assert.ok(tri.every(p=>p[1]>=3&&p[1]<=3.5001));}
 }
 const up=prepareNativeMonoRoof(source),down=prepareNativeMonoRoof({...source,roofSlopeSign:-1});
 const a=up.surfaceTriangles.flat().find(p=>Math.abs(p[2]-source.rings[0][0][1])<1e-8),b=down.surfaceTriangles.flat().find(p=>Math.abs(p[2]-source.rings[0][0][1])<1e-8);assert.ok(Math.abs(a[1]-b[1])>.45,'slope orientation is explicit rather than silently mirrored');
});

test('Valco wing roof planes and shared heights agree in actual near and medium construction',async()=>{
 const {CIVIC_VALCO_COMPOUND:F,CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===F.zone);
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);try{for(const id of F.sourceIds){const b=CIVIC_BUILDINGS.find(b=>b.id===id),roof=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===id);assert.deepEqual(b.rings,context.buildings.find(f=>f.id===id).geometry.coordinates);assert.equal(b.currentAppearanceVerified,false);const top=Math.max(...roof.surfaceTriangles.flat().map(p=>p[1]));assert.ok(Math.abs(civicColliders(site).find(c=>c.id==='civic:'+id).height-top)<.002);for(const tri of roof.surfaceTriangles){const c=[0,1,2].map(k=>tri.reduce((n,p)=>n+p[k],0)/3),[x,z]=areaLocal(site,[c[0],c[2]]),hit=new T.Raycaster(new T.Vector3(x,c[1]+.08,z),new T.Vector3(0,-1,0),0,.15).intersectObject(model.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-c[1])<.004,'rendered native roof plane '+id+'/'+detail);}}
 }finally{disposeScene(model.group);}}
});

test('Valco shade tree is grounded on bare earth with a solid trunk and permeable distant crown',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===F.zone),plant=F.plants[0],physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.ok(CIVIC_ROADSIDE_SURFACES.some(s=>s.kind==='earth'&&areaInside(plant.position,s.rings)));assert.ok(civicRoadClear(plant.position,plant.trunkRadius));physics.refresh(plant.position,true);assert.equal(physics.collision(plant.position,.01,0)?.id,plant.colliders[0].id);
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);try{const[x,z]=areaLocal(site,plant.position),hit=new T.Raycaster(new T.Vector3(x,15,z),new T.Vector3(0,-1,0),0,15).intersectObject(model.group,true)[0];assert.ok(hit&&hit.point.y>plant.height*.7&&hit.point.y<site.height+.1);assert.ok(new T.Box3().setFromObject(model.group).max.y<=site.height+.2);}finally{disposeScene(model.group);}}
});

test('Valco IN and OUT gates keep separate open passages and matching pier solids',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js');
 const gates=[F.boundary,F.exitBoundary],site=CIVIC_SITES.find(s=>s.zone===F.zone);
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.deepEqual(gates.map(gate=>gate.role),['in','out']);
 assert.ok(distanceMetres(gates[0].position,gates[1].position)>17);
 const model=createCivicNeighbourhood(site);
 model.group.updateMatrixWorld(true);
 try{
  for(const gate of gates){
   const angle=gate.heading*Math.PI/180;
   const at=d=>offsetMetres(gate.position,Math.sin(angle)*d,Math.cos(angle)*d);
   for(const c of gate.colliders)for(const building of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(c.rings,building.rings),[]);
   let position=at(-1);
   for(const end of [at(4),at(-1)]){
    const start=position,steps=Math.ceil(distanceMetres(start,end)/.2);
    for(let i=1;i<=steps;i++){
     const to=start.map((v,k)=>v+(end[k]-v)*i/steps);
     physics.refresh(position,true);
     const moved=physics.moveWalker(position,to,0);
     assert.ok(distanceMetres(moved.position,to)<.03);
     position=moved.position;
    }
   }
   for(const post of gate.gatePosts){
    physics.refresh(post.position,true);
    assert.equal(physics.collision(post.position,.02,post.height-.13)?.id,post.id);
    for(const corner of post.rings[0].slice(0,-1)){
     const q=corner.map((v,k)=>post.position[k]+(v-post.position[k])*.88),[x,z]=areaLocal(site,q);
     const hit=new T.Raycaster(new T.Vector3(x,2.1,z),new T.Vector3(0,-1,0),0,.6).intersectObject(model.group,true)[0];
     assert.ok(hit&&Math.abs(hit.point.y-post.height)<.004);
    }
   }
  }
 }finally{disposeScene(model.group);}
});

test('Valco PWD booth and closed foot gate share geometry with roadside collision',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js');
 const site=CIVIC_SITES.find(s=>s.zone===F.zone);
 const {gateBooth,pedestrianLeaf}=F,{solid}=gateBooth;
 const mid=(a,b)=>a.map((x,i)=>(x+b[i])/2);
 const midpoint=mid(solid.rings[0][0],solid.rings[0][2]);
 const footGate=mid(pedestrianLeaf.a,pedestrianLeaf.b);
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 for(const [point,id] of [[midpoint,solid.id],[footGate,pedestrianLeaf.id]]){
  physics.refresh(point,true);
  const hit=physics.collision(point,.05,0);
  assert.equal(hit?.id,id);
  assert.equal(hit.noDoor,true);
 }
 for(const detail of ['near','medium']){
  const model=createCivicNeighbourhood(site,{detail});
  try{
   model.group.updateMatrixWorld(true);
   const [x,z]=areaLocal(site,midpoint);
   const hit=new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0),0,3).intersectObject(model.group,true)[0];
   assert.ok(hit&&Math.abs(hit.point.y-(gateBooth.wallHeight+gateBooth.rise/2))<.005);
   const [gx,gz]=areaLocal(site,footGate),heading=F.boundary.heading*Math.PI/180;
   const facing=new T.Vector3(Math.sin(heading),0,-Math.cos(heading));
   const origin=new T.Vector3(gx,pedestrianLeaf.height-.025,gz).addScaledVector(facing,-.5);
   assert.ok(new T.Raycaster(origin,facing,0,.7).intersectObject(model.group,true).length);
  }finally{disposeScene(model.group);}
 }
});

test('Valco roadside retains native lanes and the covered-drain topology, including held cross-lane gaps',async()=>{
 const {CIVIC_VALCO_ROADSIDE:R,CIVIC_RAISED_WALKS:walks}=await import('../public/game/civic-roadside-map.js');
 assert.equal(R.roadId,123266665);assert.equal(R.captureMonth,'2016-01');assert.equal(R.currentConditionAccepted,false);
 assert.ok(R.pavingAreaM2>200&&R.pavingAreaM2<300);assert.ok(R.coverAreaM2>15&&R.coverAreaM2<16);assert.ok(R.grateBars>100,'real bar geometry cannot silently disappear after clipping');
 assert.equal(R.surfaces.filter(s=>s.kind==='covered-drain').length,3,'retained service-road gap splits the historical drain estimate');
 for(const s of R.surfaces){
  for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(s.rings,b.rings),[],'native property retained');
  for(const q of s.rings[0])assert.ok(civicRoadClear(q,.1),'road remains clear');
  assert.ok(walks.some(w=>w.id===s.id&&w.frame.height===R.surfaceHeight),'rendered platform has shared ground');
 }
 const {floorHeight}=await import('../public/game/precinct-navigation.js');let joined=0;
 for(const segment of R.segments)for(const t of [.2,.4,.6,.8]){
  const center=segment.a.map((v,k)=>v+(segment.b[k]-v)*t);
  if(!R.surfaces.some(s=>s.kind==='covered-drain'&&areaInside(center,s.rings)))continue;
  const out=offsetMetres(center,...segment.normal.map(v=>v*(R.drainWidth/2+.1)));
  assert.equal(floorHeight(out,.1),.1,'reference paving meets the outer drain edge without invented bare gap');joined++;
 }assert.ok(joined>=5);
 const g=R.geometry;for(let i=0;i<g.indices.length;i+=3){const points=g.indices.slice(i,i+3).map(j=>new T.Vector3(g.positions[j*3],g.positions[j*3+1],-g.positions[j*3+2]));
  assert.ok(points[1].sub(points[0]).cross(points[2].sub(points[0])).y>0,'grate top faces upward');
 }
});

test('west-south prepared ground is actually rendered and agrees with shared walking heights',async()=>{
 const {CIVIC_RAISED_WALKS:walks}=await import('../public/game/civic-roadside-map.js');const {floorHeight}=await import('../public/game/precinct-navigation.js');
 const site=CIVIC_SITES.find(s=>s.zone==='west-south');
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);
  try{for(const w of walks.filter(w=>w.zone==='west-south')){
   const g=w.geometry,ids=g.indices.slice(0,3),p=[0,2].map(k=>ids.reduce((sum,i)=>sum+g.positions[i*3+k],0)/3),[x,z]=areaLocal(site,p);
   const hits=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.31).intersectObject(model.group,true);
   assert.ok(hits.length,'prepared surface must be drawn by its actual zone renderer: '+w.id);
   assert.ok(Math.abs(hits[0].point.y-w.frame.height)<=.0011,'visible top agrees with shared floor: '+w.id);
   assert.equal(floorHeight(p,w.frame.height),w.frame.height,'matching polygon floor, not its bounding box');
  }}finally{disposeScene(model.group);}
 }
});

test('actual Valco roadside walk crosses the retained service gap, reaches a persistent watch stop and returns',async()=>{
 const {CIVIC_VALCO_ROADSIDE:R}=await import('../public/game/civic-roadside-map.js');const {validatedElevation}=await import('../public/game/precinct-navigation.js');
 const activity=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='valco-roadside-watch');assert.equal(activity.kind,'watch');assert.equal(activity.elevation,.1);
 assert.ok(R.surfaces.some(s=>areaInside(activity.position,s.rings)),'watch stop is on surveyed paving');
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 let position=activity.position,height=.1;const route=[[-.196945,5.550429],[-.196982,5.55037],[-.197036,5.550265],[-.196982,5.55037],[-.196945,5.550429],activity.position];let crossedGround=false;
 for(const end of route){const from=position,n=Math.ceil(distanceMetres(from,end)/.35);for(let i=1;i<=n;i++){
  const to=from.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const moved=physics.moveWalker(position,to,height);
  assert.ok(distanceMetres(to,moved.position)<.025,'public apron and existing lane remain traversable');
  assert.equal(validatedElevation(position,moved.position,height,moved.elevation),moved.elevation,'server shares each step');position=moved.position;height=moved.elevation;if(height===0)crossedGround=true;
 }}assert.ok(crossedGround,'no invented raised bridge over the retained lane');assert.equal(height,.1);assert.ok(distanceMetres(position,activity.position)<.025);
});

test('Valco roof equipment is native-contained, roof-supported and explicitly an undated estimate',async()=>{
 const {CIVIC_VALCO_ROOF_ARRAY:A,CIVIC_PREPARED_ROOFS:roofs}=await import('../public/game/civic-roadside-map.js');
 const {prepareCivicRoofArray}=await import('../scripts/realism/civic-roof-equipment.mjs');
 const building=CIVIC_BUILDINGS.find(b=>b.id===A.sourceId),roof=roofs.find(r=>r.sourceId===A.sourceId);
 assert.equal(A.sourceId,878693900);assert.equal(A.captureDate,null);assert.equal(A.currentAppearanceVerified,false);assert.equal(A.panels.length,12);assert.equal(A.rows.length,2);
 for(const row of A.rows){assert.deepEqual(pc.difference(row.rings,building.rings),[],'no equipment beyond the retained native boundary');assert.ok(row.minHeight>3,'nothing placed on public ground');}
 assert.throws(()=>prepareCivicRoofArray({...survey.valcoRoofArray,width:100},building,roof),/boundary\/hole/,'misbound array must fail instead of moving a source footprint');
 for(const panel of A.panels){
  assert.deepEqual(pc.difference(panel.rings,building.rings),[]);const row=A.rows[panel.row];
  for(const p of panel.points)assert.ok(p[1]>=row.minHeight&&p[1]<=row.height+1e-6,'all visible panels lie in the declared solid envelope');
 }
 // The same roof-plane sampler supports every mounting corner, rather than
 // placing a level array above one side of the existing sloping roof.
 const y=A.panels[0].points.map(p=>p[1]);assert.ok(Math.max(...y)-Math.min(...y)>.02);
});

test('actual near and medium roof arrays rest on the same plane without adding a public roof floor',async()=>{
 const {CIVIC_VALCO_ROOF_ARRAY:A}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===A.zone);
 const {validatedElevation}=await import('../public/game/precinct-navigation.js');
 for(const detail of ['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);
  try{for(const row of A.rows){const panel=A.panels.find(p=>p.row===A.rows.indexOf(row)),center=[0,1,2].map(k=>panel.points.reduce((n,p)=>n+p[k],0)/4),[x,z]=areaLocal(site,[center[0],center[2]]);
   const hits=new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0),0,1).intersectObject(m.group,true);assert.ok(hits.length,'upward array faces visible in '+detail);assert.ok(Math.abs(hits[0].point.y-center[1])<.002,'array follows the existing roof plane in '+detail);
   assert.equal(validatedElevation([center[0],center[2]],[center[0],center[2]],0,center[1]),null,'equipment does not invent private roof admission');
  }}finally{disposeScene(m.group);}
 }
 const p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 for(const a of CIVIC_ROADSIDE_ACTIVITIES.filter(a=>a.id.startsWith('valco-'))){p.refresh(a.position,true);assert.equal(p.collision(a.position,.28,a.elevation),null,'existing public frontage remains clear');}
});

test('adjoining Valco roof observations keep native shells, roof colours and shared obstacle heights',async()=>{
 const {CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js');
 const {validatedElevation}=await import('../public/game/precinct-navigation.js');
 const ids=[1215781788,1215781790,1215781792,1215781786,1215731848,1764985652,1764985650,1215731852],site=CIVIC_SITES.find(s=>s.zone==='west-south');
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);
  try{for(const id of ids){const b=CIVIC_BUILDINGS.find(b=>b.id===id),roof=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===id),native=context.buildings.find(b=>b.id===id),solid=civicColliders(site).find(c=>c.id==='civic:'+id);
   assert.deepEqual(b.rings,native.geometry.coordinates);assert.equal(b.wallHeight,native.properties.height,'no unmeasured storey/height change');assert.equal(b.family,'mapped-context','roof-only evidence does not certify hidden facades');
   for(const t of roof.surfaceTriangles){const c=[0,1,2].map(k=>t.reduce((n,p)=>n+p[k],0)/3),[x,z]=areaLocal(site,[c[0],c[2]]),hit=new T.Raycaster(new T.Vector3(x,8,z),new T.Vector3(0,-1,0),0,8).intersectObject(model.group,true)[0];
    assert.ok(hit,'actual near/medium roof face exists');assert.ok(Math.abs(hit.point.y-c[1])<.003,'native roof plane,not old flat cap');assert.ok(c[1]<=solid.height+1e-6);
    const colour=new T.Color(roof.roofColor),colors=hit.object.geometry.attributes.color;for(const i of[hit.face.a,hit.face.b,hit.face.c])for(const [axis,key]of[['X','r'],['Y','g'],['Z','b']])assert.ok(Math.abs(colors['get'+axis](i)-colour[key])<1e-6,'observed colour remains explicit');
    assert.equal(validatedElevation([c[0],c[2]],[c[0],c[2]],0,c[1]),null,'private roof is not a public platform');
   }
  }}finally{disposeScene(model.group);}
 }
});

test('southern Valco court and palm trunks retain native exclusions and no invented admission',async()=>{
 const {CIVIC_VALCO_SOUTH_GROUND:S}=await import('../public/game/civic-roadside-map.js');
 assert.equal(S.publicAdmissionVerified,false);assert.equal(S.currentAppearanceVerified,false);assert.equal(S.plants.length,3);
 const pieces=CIVIC_ROADSIDE_SURFACES.filter(s=>S.surfaceIds.includes(s.id));assert.ok(pieces.length);assert.ok(S.retainedPavingAreaM2>400&&S.retainedPavingAreaM2<430);
 for(const piece of pieces){for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(piece.rings,b.rings),[],'native walls/notches remain ground exclusions');for(const other of CIVIC_ROADSIDE_SURFACES.filter(s=>!S.surfaceIds.includes(s.id)))assert.deepEqual(pc.intersection(piece.rings,other.rings),[],'no coplanar earlier-surface overlap');}
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 for(const plant of S.plants){assert.ok(civicRoadClear(plant.position,plant.trunkRadius));physics.refresh(plant.position,true);assert.equal(physics.collision(plant.position,.1,.035)?.id,plant.colliders[0].id,'actual game physics includes each visible trunk');assert.deepEqual(plant.colliders[0].rings,civicRoadsideColliders(S.zone).find(c=>c.id===plant.colliders[0].id).rings);}
 assert.ok(!CIVIC_ROADSIDE_ACTIVITIES.some(a=>a.id.startsWith(S.id)),'research yard does not establish public admission/service');
});

test('actual southern court tops and tall palms agree with shared floors in near and medium views',async()=>{
 const {CIVIC_VALCO_SOUTH_GROUND:S,CIVIC_RAISED_WALKS:walks}=await import('../public/game/civic-roadside-map.js');const {floorHeight,validatedElevation}=await import('../public/game/precinct-navigation.js');
 const site=CIVIC_SITES.find(s=>s.zone===S.zone),grounds=walks.filter(w=>S.surfaceIds.includes(w.id));assert.ok(grounds.length);
 for(const detail of ['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);
  try{for(const w of grounds){const g=w.geometry,idx=g.indices.slice(0,3),p=[0,2].map(k=>idx.reduce((n,i)=>n+g.positions[i*3+k],0)/3),[x,z]=areaLocal(site,p),hit=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.31).intersectObject(m.group,true)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-.035)<.002);assert.equal(floorHeight(p,.035),.035);assert.equal(validatedElevation(p,p,0,.035),.035);}
   for(const plant of S.plants){const[x,z]=areaLocal(site,plant.position),hits=new T.Raycaster(new T.Vector3(x,13,z),new T.Vector3(0,-1,0),0,13).intersectObject(m.group,true);assert.ok(hits.some(h=>h.point.y>=plant.trunkHeight-.05),'actual near/medium palm crown remains on tall connected trunk');}
  }finally{disposeScene(m.group);}
 }
});

test('Valco north cooling cage retains native-face binding and matching near/distant solids',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js'),frontage=F.facades.find(f=>f.frontage).frontage,u=frontage.unit,site=CIVIC_SITES.find(s=>s.zone===F.zone);
 const building=CIVIC_BUILDINGS.find(b=>b.id===1764985646),r=building.rings[0],a=r[frontage.faceIndex],b=r[frontage.faceIndex+1];
 assert.equal(frontage.currentAppearanceVerified,false);assert.equal(frontage.faceIndex,3);assert.equal(building.rings.length,1);
 const foot=a.map((v,k)=>v+(b[k]-v)*frontage.unitFraction);assert.ok(Math.abs(distanceMetres(foot,u.position)-(u.depth/2+.025))<.002);
 assert.deepEqual(pc.intersection(u.rings,building.rings),[],'fixture stays outside the retained native body');assert.ok(civicRoadClear(u.position,.6));
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});physics.refresh(u.position,true);
 assert.equal(physics.collision(u.position,.01,0)?.id,u.id,'raised cage still blocks a standing player at head height');assert.equal(physics.collision(u.position,.01,u.base+u.height+.05),null,'no infinite vertical collision column');assert.equal(physics.collision(u.position,.01,u.base+.1)?.id,u.id,'cage envelope blocks at its actual height');
 for(const detail of ['near','medium']){
  const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);
  try{
   const [x,z]=areaLocal(site,u.position),bodyHit=new T.Raycaster(new T.Vector3(x,2.5,z),new T.Vector3(0,-1,0),0,1).intersectObject(m.group,true)[0];
   assert.ok(bodyHit&&Math.abs(bodyHit.point.y-(frontage.unitBase+frontage.unitHeight))<.003,'cooler body retained in '+detail);
   for(const side of[-1,1]){
    const q=offsetMetres(u.position,u.axis[0]*side*(u.width/2-.012)+u.normal[0]*(u.depth/2-.012),u.axis[1]*side*(u.width/2-.012)+u.normal[1]*(u.depth/2-.012)),[cx,cz]=areaLocal(site,q),hit=new T.Raycaster(new T.Vector3(cx,2.6,cz),new T.Vector3(0,-1,0),0,1.1).intersectObject(m.group,true)[0];
    assert.ok(hit&&Math.abs(hit.point.y-u.base-u.height)<.004,'visible cage top agrees with its envelope in '+detail);
   }
  }finally{disposeScene(m.group);}
 }
 for(const activity of CIVIC_ROADSIDE_ACTIVITIES.filter(a=>a.id.startsWith('valco-'))){physics.refresh(activity.position,true);assert.equal(physics.collision(activity.position,.28,activity.elevation),null,'existing public stop remains clear');}
});

test('Valco dated entrance board shares solid envelopes, clear public stops and existing atlas',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js'),s=F.entranceSign,site=CIVIC_SITES.find(t=>t.zone===s.zone),p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.equal(s.currentAppearanceVerified,false);assert.equal(s.colliders.length,3);assert.deepEqual(s.lines,['PUBLIC WORKS DEPARTMENT','HEAD OFFICE']);
 for(const c of s.colliders){for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(c.rings,b.rings),[]);const q=c.rings[0].slice(0,-1).reduce((a,b)=>a.map((v,k)=>v+b[k]/4),[0,0]);p.refresh(q,true);assert.equal(p.collision(q,.005,c.minHeight+.01)?.id,c.id);assert.ok(civicRoadClear(q,.2));}
 for(const detail of ['near','medium']){
  const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);
  try{
   const [x,z]=areaLocal(site,s.position),a=s.heading*Math.PI/180,n=new T.Vector3(Math.sin(a),0,-Math.cos(a)),hit=new T.Raycaster(new T.Vector3(x+n.x,s.centerHeight,z+n.z),n.clone().negate(),0,1.2).intersectObject(m.group,true)[0];
   assert.ok(hit&&Math.abs(hit.point.y-s.centerHeight)<.003,'board visible in '+detail);
   const post=s.colliders.find(c=>c.id.endsWith('post:1')),q=post.rings[0][0].map((v,k)=>post.rings[0].slice(0,-1).reduce((a,p)=>a+p[k]/4,0)),[px,pz]=areaLocal(site,q),top=new T.Raycaster(new T.Vector3(px,3,pz),new T.Vector3(0,-1,0),0,.6).intersectObject(m.group,true)[0];assert.ok(top&&Math.abs(top.point.y-s.postHeight)<.004,'post height retained');
   let atlas;m.group.traverse(o=>{if(o.material?.userData.civicStreetSolarPaint)atlas=o.material.map});assert.equal(atlas.image.width,style.width);assert.equal(atlas.image.height,detail==='near'&&site.zone==='west-south'?256:128);assert.equal(atlas.repeat.y,detail==='near'&&site.zone==='west-south'?.5:1);assert.deepEqual([...atlas.image.data.slice((115*style.width+Math.floor(.9*style.width))*4,(115*style.width+Math.floor(.9*style.width))*4+4)],[255,255,255,255],'existing plain paint slot unchanged');
   let green=0,text=0;for(let y=16;y<63;y++)for(let x=192;x<384;x++){const i=(y*style.width+x)*4;if(atlas.image.data[i]===80)green++;if(atlas.image.data[i]===249)text++;}assert.ok(green>4000&&text>300,'original green sign and legible glyphs share unused atlas area');
  }finally{disposeScene(m.group);}
 }
 for(const stop of CIVIC_ROADSIDE_ACTIVITIES.filter(a=>a.id.startsWith('valco-'))){p.refresh(stop.position,true);assert.equal(p.collision(stop.position,.28,stop.elevation),null,'historical board does not block existing public stop');}
});

test('southwestern Valco apron and lattice wall preserve native exclusions and shared solids',async()=>{
 const {CIVIC_VALCO_SOUTHWEST_ROADSIDE:F}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===F.zone),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.equal(F.currentConditionAccepted,false);assert.equal(F.publicAdmissionVerified,false);assert.ok(F.drainOffsetMetres<0,'observed apron is east of the native northbound road');assert.ok(F.pavingAreaM2>190&&F.pavingAreaM2<225);assert.ok(F.coverAreaM2>12&&F.coverAreaM2<16);assert.ok(F.boundary.heldPanels.length,'native conflict is held rather than shifted');
 for(const surface of F.surfaces){for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(surface.rings,b.rings),[]);for(const c of F.boundary.colliders)assert.deepEqual(pc.intersection(surface.rings,c.rings),[]);for(const other of CIVIC_ROADSIDE_SURFACES.filter(s=>!F.surfaceIds.includes(s.id)))assert.deepEqual(pc.intersection(surface.rings,other.rings),[]);}
 for(const c of F.colliders){for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(c.rings,b.rings),[]);const r=c.rings[0],p=[0,1].map(k=>r.slice(0,-1).reduce((n,p)=>n+p[k]/(r.length-1),0));assert.ok(civicRoadClear(p,.2));physics.refresh(p,true);assert.ok(physics.collision(p,.01,Math.max(.1,(c.minHeight??0)+.01)),'visible solid blocks at its actual height');}
 for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});model.group.updateMatrixWorld(true);try{
  for(const panel of F.boundary.panels){const p=panel.a.map((v,k)=>(v+panel.b[k])/2),[x,z]=areaLocal(site,p),hit=new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0),0,1).intersectObject(model.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-F.boundary.height)<.004,'wall top matches prepared solid in '+detail);}
 }finally{disposeScene(model.group);}}
});

test('actual southwestern public approach crosses the covered lid, reaches its watch stop and returns',async()=>{
 const {CIVIC_VALCO_SOUTHWEST_ROADSIDE:F}=await import('../public/game/civic-roadside-map.js'),{validatedElevation}=await import('../public/game/precinct-navigation.js'),activity=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='valco-southwest-watch');assert.ok(F.surfaces.some(s=>areaInside(activity.position,s.rings)));assert.equal(activity.kind,'watch');const {nearPrecinctActivity}=await import('../public/game/precinct-life.js');assert.equal(nearPrecinctActivity(activity.position,.1)?.id,activity.id,'actual game interaction resolver finds the stop');
 const a=F.centerline[0],b=F.centerline.at(-1),dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,len=Math.hypot(dx,dy),axis=[dx/len,dy/len],normal=[-axis[1],axis[0]],start=offsetMetres(activity.position,normal[0]*7,normal[1]*7),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 let position=start,height=0,raised=false;
 for(const end of[activity.position,offsetMetres(activity.position,axis[0]*8,axis[1]*8),offsetMetres(activity.position,-axis[0]*8,-axis[1]*8),activity.position,start]){const from=position,n=Math.ceil(distanceMetres(from,end)/.22);for(let i=1;i<=n;i++){
  const to=from.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const moved=physics.moveWalker(position,to,height);assert.ok(distanceMetres(to,moved.position)<.025,'actual player traverses apron/lid without a collision seam');assert.equal(validatedElevation(position,moved.position,height,moved.elevation),moved.elevation,'server shares each step');position=moved.position;height=moved.elevation;if(height===.1)raised=true;
 }}assert.ok(raised);assert.equal(height,0);assert.ok(distanceMetres(position,start)<.025);
 physics.refresh(activity.position,true);assert.equal(physics.collision(activity.position,.28,.1),null);physics.refresh(activity.target,true);assert.ok(physics.collision(activity.target,.01,.1),'small lattice openings are not private walk-through admission');
});


test('bound Valco utility blocks its visible shaft while retaining a walkable apron and distant identity',async()=>{
 const {CIVIC_VALCO_SOUTHWEST_ROADSIDE:F}=await import('../public/game/civic-roadside-map.js'),u=F.utilityPole,site=CIVIC_SITES.find(s=>s.zone===F.zone),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 const {floorHeight,validatedElevation}=await import('../public/game/precinct-navigation.js');
 assert.equal(u.currentConditionAccepted,false);assert.ok(F.surfaces.some(s=>areaInside(u.position,s.rings)));assert.equal(floorHeight(u.position,.1),u.base);
 physics.refresh(u.position,true);assert.equal(physics.collision(u.position,.01,u.base)?.id,u.colliders[0].id);assert.equal(physics.collision(u.position,.01,u.base+u.height+.05),null,'no infinite utility column');
 const a=offsetMetres(u.position,-1,-1),b=offsetMetres(u.position,-1,1);let position=a;
 for(let i=1;i<=20;i++){const to=a.map((v,k)=>v+(b[k]-v)*i/20);physics.refresh(position,true);const moved=physics.moveWalker(position,to,.1);assert.ok(distanceMetres(moved.position,to)<.025,'public path passes beside the mast');assert.equal(validatedElevation(position,to,.1,moved.elevation),moved.elevation);position=moved.position;}
 for(const detail of ['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);try{
  const [x,z]=areaLocal(site,u.position),hit=new T.Raycaster(new T.Vector3(x,11,z),new T.Vector3(0,-1,0),0,2).intersectObject(m.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-u.base-u.height)<.003,'mast top agrees with shared solid in '+detail);
 }finally{disposeScene(m.group);}}
});


test('Valco leaning tree shares height-banded wood collision without closing the native service lane',async()=>{
 const {CIVIC_VALCO_SOUTHWEST_ROADSIDE:F}=await import('../public/game/civic-roadside-map.js'),tree=F.plants[0],site=CIVIC_SITES.find(s=>s.zone===F.zone),p=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.equal(tree.currentConditionAccepted,false);assert.ok(F.southGate.heldParts.some(x=>x.id==='vehicle-leaf'),'historical closed span cannot replace the native road');
 p.refresh(tree.position,true);assert.ok(p.collision(tree.position,.08,.035)?.id.startsWith('civic-plant:'+tree.id),'thick visible root blocks walking');
 const under=offsetMetres(tree.position,.5,2.7);p.refresh(under,true);assert.equal(p.collision(under,.2,.035),null,'standing player can pass below high leaning forks; foliage is permeable');
 const {CIVIC_ROADS}=await import('../public/game/independence-neighbourhood-map.js');const lane=CIVIC_ROADS.find(r=>r.id===1383913405);
 let position=lane.coordinates[0];
 for(const end of lane.coordinates.slice(1)){const start=position,n=Math.ceil(distanceMetres(start,end)/.3);for(let i=1;i<=n;i++){const to=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(position,true);const moved=p.moveWalker(position,to,0);assert.ok(distanceMetres(moved.position,to)<.025,'retained service centreline remains connected');position=moved.position;}}
 for(const detail of ['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);try{
  const bounds=new T.Box3().setFromObject(m.group);assert.ok(bounds.max.y<=site.height+.01,'streaming bound includes the new crown');
  if(detail==='near'){let material;m.group.traverse(o=>{if(o.material?.userData.civicStreetSolarPaint)material=o.material;});assert.equal(material.alphaTest,.45);const image=material.map.image,alpha=(x,y)=>image.data[(y*image.width+x)*4+3];assert.equal(alpha(384,64),0,'twig-cluster card corners are cut away');assert.equal(alpha(416,95),255,'original central twig remains solid');assert.equal(alpha(460,115),255,'old plain-paint slot stays opaque');}
  for(const branch of tree.branches){const q=branch.a.map((v,k)=>(v+branch.b[k])/2),geo=offsetMetres(tree.position,q[0],-q[2]),[x,z]=areaLocal(site,geo),hits=new T.Raycaster(new T.Vector3(x+2,q[1],z),new T.Vector3(-1,0,0),0,4).intersectObject(m.group,true);assert.ok(hits.some(h=>h.object.material.userData.surface==='wood'),'every visible fork stays connected in '+detail);}
 }finally{disposeScene(m.group);}}
});


test('southern Valco wing tracks source-height provenance, observed openings and uncaged cooling solids',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js'),s=F.southernWing,building=CIVIC_BUILDINGS.find(b=>b.id===s.sourceId),native=context.buildings.find(b=>b.id===s.sourceId),front=F.facades.find(f=>f.sourceId===s.sourceId).frontage,site=CIVIC_SITES.find(s=>s.zone===F.zone),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.deepEqual(building.rings,native.geometry.coordinates);assert.equal(building.sourceWallHeight,native.properties.height);assert.equal(s.heightBasis.heightSource,'estimated default');assert.ok(building.wallHeight<building.sourceWallHeight);assert.equal(building.currentAppearanceVerified,false);assert.equal(s.publicAdmissionVerified,false);
 for(const detail of ['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);try{
  const a=building.rings[0][0],b=building.rings[0][1],normal=front.units[0].unit.normal;
  for(const f of front.windowFractions){const q=a.map((v,k)=>v+(b[k]-v)*(f+.15/front.length)),p=offsetMetres(q,normal[0],normal[1]),[x,z]=areaLocal(site,p),hit=new T.Raycaster(new T.Vector3(x,front.windowCenter,z),new T.Vector3(-normal[0],0,normal[1]),0,1.1).intersectObject(m.group,true)[0];assert.equal(hit?.object.material.map?.name,'worldfolk-civic-louvre-window','observed grouped opening remains on the north native face in '+detail);}
  for(const faceIndex of[1,2,3]){const r=building.rings[0],a=r[faceIndex],b=r[faceIndex+1],q=a.map((v,k)=>(v+b[k])/2),dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);let n=[-dy/L,dx/L];if(areaInside(offsetMetres(q,...n),building.rings))n=n.map(v=>-v);const p=offsetMetres(q,n[0],n[1]),[x,z]=areaLocal(site,p),hit=new T.Raycaster(new T.Vector3(x,1.75,z),new T.Vector3(-n[0],0,n[1]),0,1.1).intersectObject(m.group,true)[0];assert.ok(hit,'hidden native wall stays closed');assert.notEqual(hit.object.material.map?.name,'worldfolk-civic-louvre-window','unobserved faces do not invent window rows');}
  for(const mount of front.units){const u=mount.unit,[x,z]=areaLocal(site,u.position),hit=new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0),0,1.5).intersectObject(m.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-u.base-u.height)<.003,'visible body shares uncaged solid top');physics.refresh(u.position,true);assert.equal(physics.collision(u.position,.005,u.base+.01)?.id,u.id);assert.equal(physics.collision(u.position,.005,u.base+u.height+.05),null,'cooling unit does not form a full-height invisible column');}
 }finally{disposeScene(m.group);}}
});

test('southern Valco forecourt retains clipped ground, shared floor and connected physical approach',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js'),s=F.southernWing,pieces=CIVIC_ROADSIDE_SURFACES.filter(p=>s.forecourtSurfaceIds.includes(p.id)),{floorHeight,validatedElevation}=await import('../public/game/precinct-navigation.js');assert.ok(pieces.length);assert.ok(s.forecourtAreaM2>100&&s.forecourtAreaM2<160);
 for(const p of pieces){for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(p.rings,b.rings),[]);for(const other of CIVIC_ROADSIDE_SURFACES.filter(p=>!s.forecourtSurfaceIds.includes(p.id)))assert.deepEqual(pc.intersection(p.rings,other.rings),[]);}
 const [a,b]=s.frontEdge,at=(f,out)=>offsetMetres(a.map((v,k)=>v+(b[k]-v)*f),s.normal[0]*out,s.normal[1]*out),start=at(.5,6),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});let position=start,height=0,raised=false;
 for(const end of[at(.5,2.3),at(.1,2.3),at(.9,2.3),at(.5,2.3),start]){const from=position,n=Math.ceil(distanceMetres(from,end)/.25);for(let i=1;i<=n;i++){const to=from.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const moved=physics.moveWalker(position,to,height);assert.ok(distanceMetres(moved.position,to)<.025,'forecourt does not introduce collision seams');assert.equal(validatedElevation(position,to,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;raised ||= height===.035;}}
 assert.ok(raised);assert.equal(height,0);assert.equal(floorHeight(at(.5,2.3),.035),.035);
 assert.ok(!CIVIC_ROADSIDE_ACTIVITIES.some(a=>a.id.startsWith(s.id)),'an observed exterior/physical approach does not create private admission');
});

test('Finance Drive stepped roof retains one native owner, exact section union and lower physical clearance',async()=>{
 const {CIVIC_PREPARED_ROOFS,CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js');
 const b=CIVIC_BUILDINGS.find(b=>b.id===1215731860),r=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===b.id),site=CIVIC_SITES.find(s=>s.zone===b.zone),sections=r.bodySections,solid=civicColliders(site).filter(c=>c.id==='civic:'+b.id||c.id.startsWith('civic:'+b.id+':section:'));
 assert.equal(r.kind,'sectioned-hip');assert.equal(sections.length,2);assert.equal(b.sourceWallHeight,4.5);assert.ok(b.heightEvidence.includes('estimated-default'));assert.deepEqual(b.rings,context.buildings.find(f=>f.id===b.id).geometry.coordinates);
 assert.deepEqual(pc.difference(b.rings,pc.union(...sections.map(s=>s.rings))),[]);assert.deepEqual(pc.intersection(...sections.map(s=>s.rings)),[]);assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[]).includes(b.id)).length,1);
 assert.ok(Math.abs(solid[0].height-3.8)<1e-9);assert.ok(Math.abs(solid[1].height-3.2)<1e-9);assert.deepEqual(solid.map(c=>c.rings),sections.map(s=>s.rings));
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 for(const [i,s]of sections.entries()){
  const ps=s.rings[0].slice(0,-1),q=[0,1].map(k=>ps.reduce((n,p)=>n+p[k],0)/ps.length);physics.refresh(q,true);
  assert.equal(physics.collision(q,.01,s.topHeight-.05)?.id,solid[i].id);assert.equal(physics.collision(q,.01,s.topHeight+.05),null,'no high invisible box above lower wing');
 }
 const front=F.facades.find(f=>f.sourceId===b.id);assert.deepEqual(front.observedFaces,[2]);assert.ok(front.hiddenFacesNeutral);assert.equal(front.frontage.units.length,1);
 for(const detail of['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);try{
  for(const tri of r.surfaceTriangles){const q=[0,1,2].map(k=>tri.reduce((n,p)=>n+p[k],0)/3),[x,z]=areaLocal(site,[q[0],q[2]]),hit=new T.Raycaster(new T.Vector3(x,q[1]+.08,z),new T.Vector3(0,-1,0),0,.15).intersectObject(m.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-q[1])<.003,'each section keeps its own roof planes in '+detail);}
 }finally{disposeScene(m.group);}}
});

test('offline stepped roof splitting preserves holes and rejects incomplete section coverage',async()=>{
 const {prepareNativeSectionedRoof}=await import('../scripts/realism/native-hip-roof.mjs'),point=(x,y)=>[-.195+x/110800,5.552+y/111320],b={id:'section-hole',rings:[[[0,0],[40,0],[40,18],[0,18],[0,0]].map(p=>point(...p)),[[16,5],[24,5],[24,11],[16,11],[16,5]].map(p=>point(...p))],wallHeight:3.1,roofRise:.6,roofColor:'#b5aa91',roofSections:{faceIndex:0,sections:[{endFraction:.55,wallHeight:3.1,roofRise:.6},{endFraction:1,wallHeight:2.65,roofRise:.45}]}};
 const roof=prepareNativeSectionedRoof(b);assert.deepEqual(pc.difference(b.rings,pc.union(...roof.bodySections.map(s=>s.rings))),[]);assert.deepEqual(pc.intersection(...roof.bodySections.map(s=>s.rings)),[]);assert.throws(()=>prepareNativeSectionedRoof({...b,roofSections:{...b.roofSections,sections:b.roofSections.sections.slice(0,1)}}),/Incomplete/);
});

test('inter-wing ground retains calibrated separate planting, worn soil and paths without filling hidden ground',async()=>{
 const {CIVIC_VALCO_INTERWING_GROUND:G,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-map.js');
 const pieces=CIVIC_ROADSIDE_SURFACES.filter(s=>G.surfaceIds.includes(s.id)),seed=survey.valcoInterwingGround;
 assert.deepEqual(G.sourceIds,[1215731858,1215731860]);assert.equal(G.currentAppearanceVerified,false);assert.equal(G.publicAdmissionVerified,false);assert.deepEqual(G.calibration.tiePoints,seed.calibration.tiePoints);
 const area=polys=>polys.reduce((n,rings)=>n+rings.reduce((sum,r,i)=>{const o=r[0];return sum+(i?-1:1)*Math.abs(r.slice(1).reduce((n,p,j)=>n+(r[j][0]-o[0])*(p[1]-o[1])-(p[0]-o[0])*(r[j][1]-o[1]),0)/2)*110800*111320;},0),0);
 assert.ok(pieces.some(s=>s.kind==='planting')&&pieces.some(s=>s.kind==='earth')&&pieces.some(s=>s.kind==='paving'));
 assert.ok(pieces.some(s=>s.rings.length>1),'worn soil remains a genuine hole in adjoining planting');
 for(const spec of G.surfaces){const parts=pieces.filter(s=>spec.surfaceIds.includes(s.id));assert.ok(Math.abs(area(parts.map(s=>s.rings))-spec.retainedAreaM2)<.001,'area subtracts interior holes');}
 for(const piece of pieces){
  const source=seed.surfaceSeeds.find(s=>piece.id.startsWith(s.id+'-'));assert.deepEqual(pc.difference(piece.rings,source.rings),[]);
  assert.deepEqual(pc.intersection(piece.rings,G.heldCanopyGround.rings),[],'no guessed ground beneath obscuring crown');
  for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(piece.rings,b.rings),[]);
  for(const other of CIVIC_ROADSIDE_SURFACES)if(other!==piece)assert.deepEqual(pc.intersection(piece.rings,other.rings),[],'no coplanar soil/path/planting overlap');
  const walk=CIVIC_RAISED_WALKS.find(w=>w.id===piece.id);assert.deepEqual(walk.rings,piece.rings);assert.equal(walk.frame.height,piece.floorHeight);assert.equal(walk.pavingPattern,piece.kind==='planting'?'planting':piece.kind==='earth'?'plain':'block');
 }
 assert.equal(G.surfaces.find(s=>s.id==='valco-interwing-east-planting-fringe').retainedAreaM2,0,'tiny occluded fringe is held rather than a fabricated green sliver');
 assert.ok(Math.abs(area(pieces.map(s=>s.rings))-G.retainedAreaM2)<.001);assert.ok(G.retainedAreaM2>130&&G.retainedAreaM2<150);
});

test('walker crosses inter-wing path, worn patch and planted ground with shared server elevations and return',async()=>{
 const {floorHeight,validatedElevation}=await import('../public/game/precinct-navigation.js'),geo=([x,y])=>[-.197077+(x-600)*.000134/200,5.549513-(y-400)*.000100/150],route=[[607,416],[602,460],[600,489],[560,470],[442,441],[560,470],[602,460],[665,472],[701,490],[602,460],[607,416]].map(geo),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});let position=route[0],elevation=0;const heights=new Set();
 for(const end of route.slice(1)){const from=position,n=Math.ceil(distanceMetres(from,end)/.25);for(let i=1;i<=n;i++){const to=from.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const before=position,priorElevation=elevation,moved=physics.moveWalker(position,to,elevation);assert.ok(distanceMetres(moved.position,to)<.025,'existing native solids do not close connecting ground');position=moved.position;elevation=moved.elevation;heights.add(Number(elevation.toFixed(3)));assert.ok(Math.abs(elevation-floorHeight(position,elevation))<.003);assert.ok(Math.abs(validatedElevation(before,position,priorElevation,elevation)-elevation)<.003,'server uses the same selected ground floor');}}
 assert.ok(heights.has(.018)&&heights.has(.035));assert.ok(distanceMetres(position,route[0])<.03);assert.equal(elevation,0);
});

test('inter-wing original organic atlas stays opaque, isolated from paint and visible on both ground detail levels',async()=>{
 const {CIVIC_VALCO_INTERWING_GROUND:G,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-map.js'),{CIVIC_STREET_STYLE:style}=await import('../public/game/civic-street-style.js'),site=CIVIC_SITES.find(s=>s.zone===G.zone),walks=CIVIC_RAISED_WALKS.filter(w=>G.surfaceIds.includes(w.id));
 for(const w of walks.filter(w=>w.pavingPattern==='planting'))for(let i=0;i<w.geometry.topVertexCount;i++){const [u,v]=w.geometry.uv.slice(i*2,i*2+2);assert.ok(u>=style.plantingGround[0]-1e-6&&u<=style.plantingGround[2]+1e-6&&v>=style.plantingGround[1]-1e-6&&v<=style.plantingGround[3]+1e-6,'organic tiles cannot sample adjacent cutout foliage or signs');}
 for(const detail of['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);try{
  let atlas;m.group.traverse(o=>{if(o.material?.map?.name==='worldfolk-starlets-street-atlas')atlas=o.material.map;});assert.ok(atlas);assert.equal(atlas.image.width,style.width);assert.equal(atlas.image.height,detail==='near'&&site.zone==='west-south'?256:128);assert.equal(atlas.repeat.y,detail==='near'&&site.zone==='west-south'?.5:1);assert.deepEqual([...atlas.image.data.slice((115*style.width+Math.floor(.9*style.width))*4,(115*style.width+Math.floor(.9*style.width))*4+4)],[255,255,255,255],'old solid paint sample remains exact');
  const tones=new Set();for(let y=64;y<110;y++)for(let x=448;x<512;x++){const i=(y*style.width+x)*4;assert.equal(atlas.image.data[i+3],255);tones.add(atlas.image.data[i]);}assert.ok(tones.size>8);
  for(const w of walks){const q=w.geometry.indices.slice(0,3).reduce((n,j)=>{n[0]+=w.geometry.positions[j*3]/3;n[1]+=w.geometry.positions[j*3+2]/3;return n;},[0,0]),[x,z]=areaLocal(site,q),hit=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.4).intersectObject(m.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-w.frame.height)<.003,'visible surface and shared floor agree in '+detail);}
 }finally{disposeScene(m.group);}}
});

test('Finance Drive boundary and damaged-cover layout preserve native exclusions and real gaps',async()=>{
 const {CIVIC_FINANCE_FRONTAGE:F,CIVIC_RAISED_WALKS}=await import('../public/game/civic-roadside-map.js');
 assert.equal(F.sourceId,1215731860);assert.equal(F.roadId,11691142);assert.equal(F.currentAppearanceVerified,false);assert.equal(F.unverifiedBelowDatum,true);assert.equal(F.publicAdmissionVerified,false);assert.ok(F.length>70&&F.length<75);assert.ok(F.buriedSkirtFacesOmitted>0);
 assert.ok(F.surfaces.some(s=>s.kind==='open-drain')&&F.surfaces.some(s=>s.kind==='covered-drain')&&F.surfaces.some(s=>s.kind==='loose-cover'));
 for(const s of F.surfaces){for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(s.rings,b.rings),[]);assert.deepEqual(pc.intersection(s.rings,[F.boundaryRing]),[]);const w=CIVIC_RAISED_WALKS.find(w=>w.id===s.id);assert.ok(w);assert.equal(w.frame.height,s.floorHeight);}
 for(const a of F.surfaces)for(const b of F.surfaces)if(a!==b&&Math.abs(a.floorHeight-b.floorHeight)<1e-8)assert.deepEqual(pc.intersection(a.rings,b.rings),[],'no equal-level coplanar cover/kerb/footway overlay');
 for(const a of F.surfaces.filter(s=>s.kind==='open-drain'))for(const b of F.surfaces.filter(s=>s.kind==='covered-drain'))assert.deepEqual(pc.intersection(a.rings,b.rings),[],'no hidden walkable invert under a cover');
 for(const b of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection([F.boundaryRing],b.rings),[]);
 const site=CIVIC_SITES.find(s=>s.zone===F.zone),solid=civicColliders(site).find(c=>c.id===F.id+':boundary'),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});assert.equal(solid.height,F.wallHeight);assert.equal(solid.noDoor,true);
 const p=F.photo.target;physics.refresh(p,true);assert.equal(physics.collision(p,.01,.12)?.id,solid.id);assert.equal(physics.collision(p,.01,F.wallHeight+.04),null,'boundary does not become an infinite column');
 for(const detail of['near','medium']){const m=createCivicNeighbourhood(site,{detail});m.group.updateMatrixWorld(true);try{const[x,z]=areaLocal(site,p),hit=new T.Raycaster(new T.Vector3(x,2.1,z),new T.Vector3(0,-1,0),0,.5).intersectObject(m.group,true)[0];assert.ok(hit&&Math.abs(hit.point.y-F.wallHeight)<.004,'visible closed wall top matches physical solid in '+detail);}finally{disposeScene(m.group);}}
});

test('Finance Drive walker crosses cover gaps and loose slabs, reaches the public watch stop and returns',async()=>{
 const {CIVIC_FINANCE_FRONTAGE:F}=await import('../public/game/civic-roadside-map.js'),{validatedElevation,floorHeight}=await import('../public/game/precinct-navigation.js'),{nearPrecinctActivity}=await import('../public/game/precinct-life.js'),spot=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='finance-drive-frontage-watch'),a=F.frontEdge[0],at=(fraction,out)=>offsetMetres(a,F.axis[0]*F.length*fraction+F.normal[0]*out,F.axis[1]*F.length*fraction+F.normal[1]*out),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 assert.equal(spot.kind,'watch');assert.equal(nearPrecinctActivity(spot.position,.12)?.id,spot.id);assert.equal(floorHeight(at(.43,(F.channelInner+F.channelOuter)/2),.12),F.invertHeight);assert.equal(floorHeight(at(.35,(F.channelInner+F.channelOuter)/2),.12),F.walkHeight);
 const start=at(.52,4.7),route=[spot.position,at(.05,1.67),at(.95,1.67),at(.65,2.62),at(.35,2.62),at(.43,1.85),at(.565,1.85),spot.position,start];let position=start,height=0;const heights=new Set();
 for(const end of route){const from=position,n=Math.ceil(distanceMetres(from,end)/.22);for(let i=1;i<=n;i++){const to=from.map((v,k)=>v+(end[k]-v)*i/n);physics.refresh(position,true);const moved=physics.moveWalker(position,to,height);assert.ok(distanceMetres(to,moved.position)<.025,'public footway/covers have no invented barrier');assert.equal(validatedElevation(position,moved.position,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;heights.add(Number(height.toFixed(3)));}}
 assert.ok(heights.has(.12)&&heights.has(.004)&&heights.has(.145)&&heights.has(.14));assert.equal(height,0);assert.ok(distanceMetres(start,position)<.025);
});


test('source-bound arched office rails survive near and packed distance inside the existing closed barrier',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js'),{decodeLodGeometry}=await import('../public/game/lod-assets.js');
 const site=CIVIC_SITES.find(s=>s.zone===F.zone),manifest=JSON.parse(read('public/game/assets/lods/independence-west-south.json')),bytes=read('public/game/assets/lods/independence-west-south.bin'),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
 for(const mesh of manifest.meshes)packed.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'}),physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 try{for(const group of [near.group,medium.group,packed]){
  group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);
  for(const panel of F.panels){
   const point=panel.a.map((v,k)=>v+(panel.b[k]-v)*.18),from=offsetMetres(point,...F.normal.map(v=>v*.16)),[x,z]=areaLocal(site,from),direction=new T.Vector3(-F.normal[0],0,F.normal[1]),hits=y=>new T.Raycaster(new T.Vector3(x,y,z),direction,0,.32).intersectObject(group,true);
   assert.ok(hits(1.578).length,'curved rail exists at the independently visible lower shoulder');
   assert.equal(hits(1.7).length,0,'former straight upper bar is absent between pickets');
   physics.refresh(point,true);assert.equal(physics.collision(point,.01,0)?.id,panel.id,'a decorative rail change does not open the closed fence');
  }
 }}finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});

test('Starlets drainage review excludes mismatched frames and never activates a tentative road-edge hole',()=>{
 const r=JSON.parse(read('docs/realism/starlets-drain-and-fence-review.json'));
 assert.equal(r.currentAppearanceAccepted,false);assert.equal(r.newGroundGeometry,false);assert.equal(r.wholePropertyAccepted,false);
 const rejected=r.sources.filter(s=>s.frameMatches===false);assert.deepEqual(rejected.map(s=>s.id),['b-detail','d']);assert.ok(rejected.every(s=>!s.pixelControlsUsed));
 assert.equal(r.drainRegistration.threeView.runtimeActivationAllowed,false);assert.equal(r.drainRegistration.pairBC.independentThirdRay,false);assert.equal(r.drainRegistration.pairBC.groundHeightAssigned,null);
 assert.equal(r.drainRegistration.nativeRoadCheck.candidateInsideNativeRoad,true);assert.equal(r.drainRegistration.nativeRoadCheck.roadId,514454853);
 assert.equal(r.drainRegistration.maximumHorizontalResidualMetres,.2);assert.equal(r.drainRegistration.maximumRelativeHeightSpreadMetres,.25);
 assert.ok(r.sources.every(s=>s.captureMonth==='2024-08'&&s.captureDay===null&&s.publicationDate===null&&s.uploadDate===null));
});


test('selected blue parking canopies retain native ownership, bounded supports and the closed public boundary',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js'),{prepareCivicWestOffice}=await import('../scripts/realism/civic-west-office.mjs'),P=F.parkingCanopies;
 const source=JSON.parse(read('docs/realism/starlets-parking-canopies-source.json'));assert.equal(source.nativeReview.nativeIntersections.length,0);assert.equal(Object.keys(source.nativeReview.sourceSha256).length,14);for(const[p,h]of Object.entries(source.nativeReview.sourceSha256))assert.equal(hash(read(p)),h);
 assert.deepEqual(P.canopies.map(c=>c.posts.length),[2,2,2,2]);assert.equal(P.colliders.length,12);assert.ok(P.geometry.positions.length/3<=320);assert.equal(P.publicAdmissionVerified,false);assert.equal(P.currentAppearanceVerified,false);assert.equal(P.quantityEstimated,true);assert.equal(P.roofWalkable,false);
 const main=CIVIC_BUILDINGS.find(b=>b.id===F.sourceId);assert.deepEqual(prepareCivicWestOffice(survey.westOffice,main).parkingCanopies,P);
 for(const change of [{depth:9},{postWidth:0},{ownerSourceId:0},{centerFractions:[.5]}])assert.throws(()=>prepareCivicWestOffice({...survey.westOffice,parkingCanopies:{...survey.westOffice.parkingCanopies,...change}},main));
 const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
 for(const canopy of P.canopies){for(const building of CIVIC_BUILDINGS)assert.deepEqual(pc.intersection(canopy.rings,building.rings),[],'no duplicate body or filled native courtyard');for(const panel of F.panels)assert.deepEqual(pc.intersection(canopy.rings,panel.rings),[],'shade stays behind the retained closed fence');
  physics.refresh(canopy.position,true);assert.equal(physics.collision(canopy.position,.08,0),null,'real ground-level head clearance beneath the shade');assert.equal(physics.collision(canopy.position,.08,.9)?.id,canopy.roofCollider.id,'elevated opaque canopy envelope is solid');
  for(const post of canopy.posts){physics.refresh(post.position,true);assert.equal(physics.collision(post.position,.005,0)?.id,post.id);assert.ok(civicRoadClear(post.position,.15));}
 }
 const activity=CIVIC_ROADSIDE_ACTIVITIES.find(a=>a.id==='starlets-west-office-photo');physics.refresh(activity.position,true);assert.equal(physics.collision(activity.position,.32,0),null,'existing public viewing access stays clear');
});

test('near, authored and packed distant parking shades retain the blue hips and opaque head-clearance plane',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js'),{decodeLodGeometry}=await import('../public/game/lod-assets.js'),site=CIVIC_SITES.find(s=>s.zone===F.zone),near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'}),packed=new T.Group(),manifest=JSON.parse(read('public/game/assets/lods/independence-west-south.json')),bytes=read('public/game/assets/lods/independence-west-south.bin'),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 for(const mesh of manifest.meshes)packed.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 try{for(const group of[near.group,medium.group,packed]){group.updateMatrixWorld(true);assert.ok(modelCost(group).draws<=18);for(const canopy of F.parkingCanopies.canopies){const[x,z]=areaLocal(site,canopy.position),down=new T.Raycaster(new T.Vector3(x,3.5,z),new T.Vector3(0,-1,0),0,1.2).intersectObject(group,true)[0];assert.ok(down&&Math.abs(down.point.y-canopy.top)<.004,'authored blue roof peak survives every detail level');const up=new T.Raycaster(new T.Vector3(x,1.9,z),new T.Vector3(0,1,0),0,1).intersectObject(group,true)[0];assert.ok(up&&Math.abs(up.point.y-canopy.underside)<.004,'visible opaque lower closure matches shared head-clearance bound');const c=down.object.geometry.attributes.color;assert.ok(c&&c.getZ(down.face.a)>c.getX(down.face.a)*1.3,'blue vertex colour survives texture-free packed geometry');}}}finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});
