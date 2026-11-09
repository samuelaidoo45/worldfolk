import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../public/game/three.module.js';
import {prepareFinanceGuardhouse} from '../scripts/realism/civic-finance-guardhouse.mjs';
import {CIVIC_FINANCE_GUARDHOUSE as guard,CIVIC_PREPARED_ROOFS} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres,distanceMetres} from '../public/game/motion.js';
import {floorHeight,validatedElevation} from '../public/game/precinct-navigation.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url))),fixture=read('tests/fixtures/independence-neighbourhood-context.json'),survey=read('docs/realism/osu-civic-roadside-survey.json'),b=CIVIC_BUILDINGS.find(b=>b.id===1215731864),native=fixture.buildings.find(f=>f.id===b.id),site=CIVIC_SITES.find(s=>s.zone===b.zone);
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>fixture.buildings,isSourceLoaded:()=>true});
const centre=b.rings[0].slice(0,-1).reduce((sum,p)=>sum.map((v,k)=>v+p[k]/4),[0,0]);
const vec=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};

test('the independently bound guardhouse retains native identity, source3m and separate historical agency use',()=>{
 assert.deepEqual(b.rings,native.geometry.coordinates);assert.equal(b.name,'');assert.equal(b.sourceWallHeight,3);assert.equal(b.wallHeight,3);assert.equal(b.family,'finance-north-guardhouse');
 assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(b.id)).length,1);assert.equal(CIVIC_PREPARED_ROOFS.filter(r=>r.sourceId===b.id).length,1);
 const ref=read('docs/realism/reference-images.json').references.find(r=>r.id===guard.referenceId);assert.equal(ref.captured_month,'2016-01');assert.equal(ref.captured_on,null);assert.equal(ref.published_on,null);assert.equal(ref.uploaded_on,null);
 assert.equal(guard.currentAppearanceVerified,false);assert.equal(guard.publicAdmissionVerified,false);assert.ok(guard.sourceGaps.some(s=>s.includes('decorative')));
 assert.deepEqual(guard.frames.map(f=>f.index),[2,1]);assert.ok(guard.panels.every(p=>[2,1].includes(p.face)),'hidden north/west facades stay neutral');
});

test('bounded immutable overlays reject a wrong native face, source or height instead of forcing a photo fit',()=>{
 const input=structuredClone(survey.financeNorthGuardhouse),building=structuredClone(b),before=structuredClone({input,building});assert.deepEqual(prepareFinanceGuardhouse(input,building),guard);assert.deepEqual({input,building},before);
 for(const change of [{sourceId:1215731844},{frontFace:0},{sideFace:3},{referenceId:'wrong-photo'}])assert.throws(()=>prepareFinanceGuardhouse({...input,...change},building));
 assert.throws(()=>prepareFinanceGuardhouse(input,{...building,wallHeight:4.5}),/native3m/);
 assert.ok(guard.counts.nearVertices<=200&&guard.counts.mediumVertices<=100);assert.ok(guard.geometry.positions.every(Number.isFinite));assert.equal(guard.panels.filter(p=>p.kind==='closed-dark-window').length,2);assert.equal(guard.panels.filter(p=>p.kind==='window-divider'&&p.face===2).length,2,'front has a wide central pane and narrow flanking panes');assert.equal(guard.panels.filter(p=>p.kind==='window-divider'&&p.face===1).length,1);
});

test('public road approach and return stay clear; the native guard room remains solid with a finite roof top',()=>{
 const p=physics(),f=guard.frames[0],middle=f.a.map((v,k)=>(v+f.b[k])/2),approach=offsetMetres(middle,f.normal[0]*.85,f.normal[1]*.85),start=[-.196157,5.5492367];let position=start,height=floorHeight(start,0);
 for(const end of [approach,start]){const from=position,count=Math.ceil(distanceMetres(from,end)/.1);for(let i=1;i<=count;i++){const q=from.map((v,k)=>v+(end[k]-v)*i/count);p.refresh(position,true);const moved=p.moveWalker(position,q,height);assert.ok(distanceMetres(q,moved.position)<.025,'public approach has no added invisible obstacle');assert.equal(validatedElevation(position,q,height,moved.elevation),moved.elevation);position=moved.position;height=moved.elevation;}}
 p.refresh(centre,true);assert.ok(String(p.collision(centre,.03,0)?.id).includes(String(b.id)));assert.ok(String(p.collision(centre,.03,3.05)?.id).includes(String(b.id)));assert.equal(p.collision(centre,.03,3.2),null);
 const bodies=civicColliders(site).filter(c=>String(c.id).includes(String(b.id)));assert.equal(bodies.length,1);assert.equal(bodies[0].height,3.1);
 for(const c of guard.colliders){assert.equal(c.minHeight,2.37);assert.equal(c.height,2.98);assert.equal(civicColliders(site).filter(x=>x.id===c.id).length,1);const at=c.rings[0].slice(0,-1).reduce((s,p)=>s.map((v,k)=>v+p[k]/4),[0,0]);p.refresh(at,true);assert.equal(p.collision(at,.005,0),null,'overhead fascia is not a wall on the ground');assert.ok(p.collision(at,.005,2.5)?.id.startsWith('finance-guardhouse-fascia'));}
});

test('historic text runs west-to-east and uses original blue glyphs in isolated unused atlas cells',()=>{
 const letters=guard.panels.filter(p=>p.kind.startsWith('historic-letter'));assert.equal(letters.length,17);assert.ok(letters[0].u0>letters.at(-1).u0,'first letter is at the reader’s west/left end');
 const m=createCivicNeighbourhood(site);try{
  let atlas;m.group.traverse(o=>{if(o.material?.userData.civicStreetSolarPaint)atlas=o.material.map;});assert.ok(atlas);
  const at=(x,y)=>[...atlas.image.data.slice((y*style.width+x)*4,(y*style.width+x)*4+4)];
  assert.deepEqual(at(0,54),[31,58,105,255]);assert.deepEqual(at(2,54),[255,255,255,255]);assert.deepEqual(at(0,62),[255,255,255,255]);assert.deepEqual(at(0,63),[255,255,255,255]);assert.deepEqual(at(921,115),[255,255,255,255]);
  for(const region of Object.values(style.financeGuardGlyphs)){assert.ok(region[0]>=0&&region[2]<48/1024&&region[1]>=48/128&&region[3]<62/128);}
  const letter=letters.find(p=>p.kind==='historic-letter-6'),i=letter.vertexStart;assert.ok(guard.geometry.uv[i*2]>guard.geometry.uv[(i+1)*2],'UV direction matches source reader rather than mirroring glyphs');
 }finally{disposeScene(m.group);}
});

test('actual near/authored/packed models retain guardhouse roof height, observed windows and existing draw allowance',()=>{
 const header=read('public/game/assets/lods/independence-west-south.json'),bytes=readFileSync(new URL('../public/game/assets/lods/independence-west-south.bin',import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
 for(const spec of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
 try{
  for(const root of [near.group,medium.group,packed]){root.updateMatrixWorld(true);assert.ok(modelCost(root).draws<=18);const roof=new T.Raycaster(vec(centre,3.3),new T.Vector3(0,-1,0),0,.4).intersectObject(root,true)[0];assert.ok(roof);assert.ok(Math.abs(roof.point.y-3.1)<.003);}
  for(const root of [near.group,medium.group,packed])for(const f of guard.frames){const p=guard.panels.find(p=>p.face===f.index&&p.kind==='closed-dark-window'),q=offsetMetres(f.a,f.axis[0]*((p.u0+p.u1)/2+.22)+f.normal[0]*.031,f.axis[1]*((p.u0+p.u1)/2+.22)+f.normal[1]*.031),from=offsetMetres(q,f.normal[0]*.5,f.normal[1]*.5),target=vec(q,(p.bottom+p.top)/2+.13),start=vec(from,(p.bottom+p.top)/2+.13),hit=new T.Raycaster(start,target.clone().sub(start).normalize(),0,.7).intersectObject(root,true)[0];assert.ok(hit,'source window survives actual model batching');const expected=new T.Color('#28312e').toArray(),colours=hit.object.geometry.attributes.color;assert.ok(colours,'window vertex colours survive packing');for(const i of [hit.face.a,hit.face.b,hit.face.c])for(let k=0;k<3;k++)assert.ok(Math.abs(colours.array[i*3+k]-expected[k])<1e-5,'closed dark window is visible rather than a hit on the pale generic body');}
 }finally{for(const root of [near.group,medium.group,packed])disposeScene(root);}
});
