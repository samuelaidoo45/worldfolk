import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareFinanceCompoundWall} from '../scripts/realism/civic-finance-compound-wall.mjs';
import {CIVIC_FINANCE_COMPOUND_WALL as wall} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,CIVIC_VISITS,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {FINANCE_ACTIVITIES,FINANCE_GATES,FINANCE_OUTLINES,FINANCE_BOUNDARIES} from '../public/game/finance-frontage-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {offsetMetres,distanceMetres,projectOnSegment} from '../public/game/motion.js';
import {roadWidth} from '../public/game/street-safety.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const seed=read('docs/realism/finance-compound-wall.seed.json'),anchor=CIVIC_BUILDINGS.find(b=>b.id===wall.anchorSourceId),site=CIVIC_SITES.find(s=>s.zone==='finance');
const fixture=read('tests/fixtures/independence-neighbourhood-context.json');
const strip=(a,b,width)=>{const dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy),x=-dy/L*width/2,y=dx/L*width/2;return [[offsetMetres(a,x,y),offsetMetres(b,x,y),offsetMetres(b,-x,-y),offsetMetres(a,-x,-y),offsetMetres(a,x,y)]];};
const roadMasks=CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((b,i)=>({id:r.id,rings:strip(r.coordinates[i],b,roadWidth(r.class)+.4)})));
const obstacles=[...CIVIC_BUILDINGS.map(b=>b.rings),...roadMasks.map(r=>r.rings)];
const at=(u,v)=>offsetMetres(wall.a,wall.axis[0]*u+wall.normal[0]*v,wall.axis[1]*u+wall.normal[1]*v);
const vector=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});

test('compound wall retains native ownership, dated source limits and whole-bay holds at the mapped service road',()=>{
  assert.equal(wall.ownerSourceId,16546541);assert.equal(wall.anchorSourceId,1215731864);assert.deepEqual(wall.a,anchor.rings[0][3]);
  assert.equal(wall.currentAppearanceVerified,false);assert.equal(wall.publicAdmissionVerified,false);
  const refs=read('docs/realism/reference-images.json').references;
  for(const id of wall.referenceIds){const r=refs.find(r=>r.id===id);assert.equal(r.kind,'historical_context');assert.equal(r.captured_on,null);assert.equal(r.published_on,null);assert.equal(r.uploaded_on,null);}
  assert.equal(refs.find(r=>r.id===wall.referenceIds[0]).captured_month,'2016-01');assert.equal(refs.find(r=>r.id===wall.referenceIds[1]).captured_month,null);
  assert.ok(wall.calibration.maxResidualPixels>0&&wall.calibration.maxResidualPixels<8);assert.ok(Math.abs(wall.calibration.estimatedUncertaintyPixels-wall.calibration.maxResidualPixels-seed.frame.alignmentUncertaintyPixels)<1e-8);assert.equal(seed.frame.retainedScreenshotProofVerified,true);
  assert.equal(wall.panels.length,11);assert.equal(wall.heldBays.length,4);assert.equal(wall.colliders.length,23);
  for(const h of wall.heldBays)assert.ok(roadMasks.some(r=>r.id===607815920&&pc.intersection(h.rings,r.rings).length),'held native service approach is retained rather than moved');
  for(const c of wall.colliders)for(const o of obstacles)assert.deepEqual(pc.intersection(c.rings,o),[],'new wall must not close a retained native building/lane');
  assert.equal(FINANCE_OUTLINES.find(s=>s.kind==='screen'&&s.zone==='finance').enabled,false);
  assert.equal(FINANCE_GATES.find(g=>g.zone==='finance').enabled,false,'unsupported old gate below canopy stays held');
  assert.ok(!FINANCE_BOUNDARIES.some(s=>s.zone==='finance'&&s.kind==='screen'),'old rear outline is not rendered alongside its replacement');
  const native=CIVIC_BUILDINGS.filter(b=>b.zone==='finance').flatMap(b=>b.rings.flat());
  assert.deepEqual(site.position,[0,1].map(k=>(Math.min(...native.map(p=>p[k]))+Math.max(...native.map(p=>p[k])))/2),'streaming expansion cannot move the existing package anchor');
  for(let i=0;i<wall.geometry.positions.length;i+=3){const[x,z]=areaLocal(site,[wall.geometry.positions[i],wall.geometry.positions[i+2]]);assert.ok(Math.abs(x)<site.width/2&&Math.abs(z)<site.depth/2,'wall must stream before its visible edge enters the camera');}
});

test('offline wall preparation stays immutable and rejects unrelated native bindings, oversized pieces and invalid calibration',()=>{
  const s=structuredClone(seed),b=structuredClone(anchor),before=structuredClone({s,b});assert.deepEqual(prepareFinanceCompoundWall(s,b,obstacles),wall);assert.deepEqual({s,b},before);
  for(const change of [{ownerSourceId:1215731844},{anchorSourceId:1215731844},{anchorCorner:0},{bayWidth:1},{width:2},{postHeight:8},{publicOutsetMetres:10}])assert.throws(()=>prepareFinanceCompoundWall({...s,...change},b,obstacles));
  const bad=structuredClone(s);bad.frame.controls[0].pixel[0]=20000;assert.throws(()=>prepareFinanceCompoundWall(bad,b,obstacles),/control/);
  assert.ok(wall.geometry.positions.length/3<=4000);assert.ok(wall.mediumGeometry.positions.length/3<wall.geometry.positions.length/3);assert.ok(wall.geometry.positions.every(Number.isFinite));
});

test('whitewashed stone and two-row hexagonal apertures use isolated original atlas pixels, leaving prior signs/paint intact',()=>{
  const m=createCivicNeighbourhood(site);try{
    let material;m.group.traverse(o=>{if(o.material?.userData.civicStreetSolarPaint)material=o.material;});assert.ok(material);assert.equal(material.alphaTest,.45);
    const image=material.map.image;assert.equal(image.width,1024);assert.equal(image.height,128);const pixel=(x,y)=>[...image.data.slice((y*image.width+x)*4,(y*image.width+x)*4+4)];
    assert.equal(pixel(908,51)[3],0);assert.equal(pixel(904,48)[3],255);assert.equal(pixel(916,51)[3],0);
    const tones=new Set();for(let y=48;y<56;y++)for(let x=896;x<904;x++){const p=pixel(x,y);assert.equal(p[3],255);tones.add(p[0]);}assert.ok(tones.size>3);
    assert.deepEqual(pixel(921,115),[255,255,255,255]);assert.deepEqual(pixel(0,54),[31,58,105,255]);assert.deepEqual(pixel(0,63),[255,255,255,255]);
    assert.ok(wall.alphaRanges.length===wall.panels.length);assert.equal(style.financeHoneycomb[1],48.5/128);
  }finally{disposeScene(m.group);}
});

test('stable public visit/photo IDs retain history and recover old saved walkers onto the public side without resetting life',()=>{
  const visit=CIVIC_VISITS.find(v=>v.id==='independence-finance-visit'),photo=FINANCE_ACTIVITIES.find(v=>v.id==='finance-frontage-photo');
  assert.deepEqual(visit.previousPosition,seed.previousArrival);assert.deepEqual(photo.previousPosition,seed.previousPhoto);
  assert.deepEqual(visit.position,wall.publicArrival.position);assert.deepEqual(photo.position,wall.publicPhoto.position);
  const p=physics(),saved={placeId:visit.id,activityId:photo.id,heading:71,balance:90000,pose:'watch',revision:23};const original=structuredClone(saved);
  for(const old of [visit.previousPosition,photo.previousPosition]){
    p.refresh(old,true);assert.ok(p.collision(old,.7)?.id.startsWith(wall.id));const before=[...old],open=p.findOpen(old,.7);assert.deepEqual(old,before);assert.ok(distanceMetres(old,open)<3);assert.equal(p.collision(open,.7),null);
    const projection=projectOnSegment(open,wall.a,wall.b),east=(open[0]-projection.position[0])*111320*Math.cos(open[1]*Math.PI/180),north=(open[1]-projection.position[1])*111320;assert.ok(east*wall.normal[0]+north*wall.normal[1]>.8,'recovery cannot choose the private compound side');
  }
  assert.deepEqual(saved,original,'physics recovery neither rewrites a saved life nor restarts an activity');
  const route=[[-.1963889,5.5492436],visit.position,photo.position,[-.1963889,5.5492436]];let position=route[0],height=floorHeight(position,0);
  for(const end of route.slice(1)){const start=position,n=Math.ceil(distanceMetres(start,end)/.15);for(let i=1;i<=n;i++){const q=start.map((v,k)=>v+(end[k]-v)*i/n);p.refresh(position,true);const moved=p.moveWalker(position,q,height);assert.ok(distanceMetres(q,moved.position)<.025);assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;}}
  const c=wall.colliders[5],middle=c.rings[0].slice(0,4).reduce((s,p)=>s.map((v,k)=>v+p[k]/4),[0,0]);p.refresh(middle,true);assert.ok(p.collision(middle,.02,0));assert.equal(p.collision(middle,.02,2.0),null,'finite cap is not an infinite wall');
});

test('actual near and packed parent packages retain cap height, alpha holes near and an open coarse upper band at distance',()=>{
  const h=read('public/game/assets/lods/independence-finance.json'),bytes=readFileSync(new URL('../public/game/assets/lods/independence-finance.bin',import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
  for(const spec of h.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'}),panel=wall.panels[5],mid=(panel.u0+panel.u1)/2,u=Math.floor(mid/.64)*.64+.16,q=at(u,0),from=at(u,.5),y=wall.baseHeight+(wall.bandTop-wall.baseHeight)/4;
  try{for(const root of [near.group,medium.group,packed]){
    root.updateMatrixWorld(true);assert.ok(modelCost(root).draws<=18);const top=new T.Raycaster(vector(q,2.1),new T.Vector3(0,-1,0),0,.5).intersectObject(root,true)[0];assert.ok(top);assert.ok(Math.abs(top.point.y-wall.capHeight)<.004);
    const start=vector(from,y),target=vector(q,y),hits=new T.Raycaster(start,target.sub(start).normalize(),0,.8).intersectObject(root,true);
    if(root===near.group){assert.ok(hits.length);for(const hit of hits){const image=hit.object.material.map?.image;if(!image?.data)continue;assert.equal(image.data[(Math.floor(hit.uv.y*image.height)*image.width+Math.floor(hit.uv.x*image.width))*4+3],0,'original near card samples a real alpha aperture');}}
    else assert.equal(hits.length,0,'distant perforation band must not become an opaque fake panel');
  }}finally{for(const root of [near.group,medium.group,packed])disposeScene(root);}
});

test('source wall stone courses use the existing atlas without changing openings, collision or texture dimensions',()=>{
 const model=createCivicNeighbourhood(site);
 try{
  let image;model.group.traverse(o=>{if(o.isMesh&&o.material.userData?.civicStreetSolarPaint)image=o.material.map.image});
  assert.equal(image.width,1024);assert.equal(image.height,128);
  const [u,v,U,V]=style.financeStoneBay;
  assert.deepEqual([u*1024-.5,v*128-.5,U*1024+.5,V*128+.5],[448,110,512,128]);
  const pixel=(x,y)=>[...image.data.slice((y*image.width+x)*4,(y*image.width+x)*4+4)];
  assert.equal(pixel(450,110)[0],211,'whole-bay mortar course');
  assert.ok(pixel(450,111)[0]>230,'whitewashed infill remains light');
  assert.deepEqual(pixel(921,115),[255,255,255,255],'plain paint sample is unchanged');
  assert.equal(pixel(906,51)[3],0,'original hexagonal aperture stays transparent');
  assert.ok(wall.geometry.positions.length/3<1600,'finish does not consume per-stone geometry');
  let faces=0;
  for(let i=0;i<wall.geometry.positions.length/3;i++){
   const x=wall.geometry.uv[i*2],y=wall.geometry.uv[i*2+1];
   if(x>=u&&x<=U&&y>=v&&y<=V)faces++;
  }
  assert.equal(faces,wall.panels.length*8,'one complete stone face on each side of each retained bay');
  assert.equal(wall.panels.length,11);assert.equal(wall.heldBays.length,4);assert.equal(wall.colliders.length,23);
 }finally{disposeScene(model.group)}
});
