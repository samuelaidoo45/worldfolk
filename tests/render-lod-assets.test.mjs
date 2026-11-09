import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/game/three.module.js';
import {STATIC_LODS,HUMAN_LODS,decodeLodGeometry,loadStaticLod,loadHumanLod,getHumanLod} from '../public/game/lod-assets.js';
import {GLTFLoader} from '../public/game/humanoid-loader.js';
import {prepareHumanTemplate,createRiggedActor} from '../public/game/human-character.js';
import {disposeScene} from '../public/game/render-utils.js';
import {createVillaggio} from '../public/game/villaggio.js';
import {VILLAGGIO_BLOCKS,VILLAGGIO_ROTATION} from '../public/game/villaggio-data.js';
import {CIVIC_SITES,CIVIC_BUILDINGS,civicLocal} from '../public/game/independence-neighbourhood-data.js';
import pc from 'polygon-clipping';
import {offsetMetres} from '../public/game/motion.js';
import {STADIUM_PORTAL,MAY_NINE_MEMORIAL,spacePoint} from '../public/game/independence-public-space-data.js';
const base=new URL('../public/game/assets/lods/',import.meta.url),humanBase=new URL('../public/game/assets/humans/',import.meta.url);
async function asset(entry){const bin=await fs.readFile(new URL(entry.binary,base)),header=JSON.parse(await fs.readFile(new URL(entry.json,base)));return {bin,header,buffer:bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength)}}
test('all prebuilt LOD assets are finite, checksum pinned, smaller and independently disposable',async()=>{
 const manifest=JSON.parse(await fs.readFile(new URL('manifest.json',base)));for(const [file,digest] of Object.entries(manifest.sourceFiles)){assert.equal(createHash('sha256').update(await fs.readFile(new URL('../'+file,import.meta.url))).digest('hex'),digest,'Regenerate LODs after changing '+file);}
 assert.ok(manifest.sourceFiles['public/game/civic-west-office.js']);assert.ok(manifest.sourceFiles['public/game/civic-valco-compound.js'],'new exterior renderer inputs must be pinned by the LOD builder');
 let near=0,far=0,compressed=0;assert.equal(Object.keys(STATIC_LODS).length,67);
 for(const id of ['osu-liberia-west-notched-building','osu-liberia-west-pale-annex','osu-starlets-l-annex','osu-trade-red-gate','osu-trade-west-east-annex','osu-trade-west-west-link','osu-trade-west-north-slab','osu-trade-west-south-office','osu-trade-west-carport','osu-trade-northern-office','osu-trade-projecting-office','osu-trade-drive-small-annex','osu-ministries-raised-courtyard','osu-lands-frontage','villaggio-vista','the-signature','the-gallery','polo-heights-frontage','stanbic-heights','one-airport-square','kwarleyz-residence','accra-stadium','independence-volta','independence-finance','independence-commission','independence-club','independence-west-north','independence-west-south','independence-east-north','asomdwe-park','geese-park-frontage','geese-park-entrance','accra-conference-centre','parliament-state-house'])assert.ok(STATIC_LODS[id],id+' must retain a distant exterior');
 for(const entry of [...Object.values(STATIC_LODS),...Object.values(HUMAN_LODS)]){
  const {bin,header,buffer}=await asset(entry),gz=await fs.readFile(new URL(entry.compressed,base));assert.equal(bin.length,entry.bytes);assert.equal(gz.length,entry.compressedBytes);assert.equal(createHash('sha256').update(bin).digest('hex'),entry.sha256);assert.deepEqual(gunzipSync(gz),bin);assert.ok(entry.triangles<=entry.nearTriangles);near+=entry.nearTriangles;far+=entry.triangles;compressed+=gz.length;
  for(const spec of header.geometry?[header.geometry]:header.meshes.map(m=>m.geometry)){
   const g=decodeLodGeometry(spec,buffer);assert.ok(g.attributes.position.count>0);for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));assert.ok(g.index.array.every(i=>i<g.attributes.position.count));assert.ok(Number.isFinite(g.boundingSphere.radius));assert.ok(g.boundingSphere.radius>0);let disposed=0;g.addEventListener('dispose',()=>disposed++);const root=new T.Mesh(g,new T.MeshStandardMaterial());disposeScene(root);assert.equal(disposed,1);
  }
 }
 assert.ok(far/near<.62,`combined triangle ratio ${far/near}`);assert.ok(compressed<6500000,`compressed bytes ${compressed}`);
});
test('LOD decoder rejects truncated/misaligned binary ranges',()=>{
 const header={attributes:{position:{type:'Float32Array',offset:4,length:12,itemSize:3}},index:{type:'Uint32Array',offset:0,length:3}};assert.throws(()=>decodeLodGeometry(header,new ArrayBuffer(8)),/range/);header.attributes.position.offset=1;assert.throws(()=>decodeLodGeometry(header,new ArrayBuffer(200)),/range/);
});

test('shipped civic court paint retains thin strokes without filling the parking spaces',async()=>{
 const {CIVIC_NORTH_COURT:court}=await import('../public/game/civic-roadside-map.js');
 const site=CIVIC_SITES.find(s=>s.zone==='west-north'),{header,buffer}=await asset(STATIC_LODS[site.id]);
 const colour=new T.Color('#d7d1b9'),actual=[];
 const origin=court.paintRings[0][0][0],sx=111320*Math.cos(origin[1]*Math.PI/180);
 const local=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*111320];
 const area=polys=>polys.reduce((sum,rs)=>sum+rs.reduce((s,r,i)=>s+(i?-1:1)*Math.abs(r.slice(1).reduce((n,p,j)=>n+r[j][0]*p[1]-p[0]*r[j][1],0))/2,0),0);
 for(const mesh of header.meshes){
  const g=decodeLodGeometry(mesh.geometry,buffer),p=g.attributes.position,c=g.attributes.color;
  try{if(!c)continue;
   const matching=i=>Math.abs(c.getX(i)-colour.r)<1e-6&&Math.abs(c.getY(i)-colour.g)<1e-6&&Math.abs(c.getZ(i)-colour.b)<1e-6;
   for(let i=0;i<g.index.count;i+=3){const indices=[0,1,2].map(j=>g.index.getX(i+j));if(!indices.every(matching))continue;
    const ring=indices.map(i=>local([site.position[0]+p.getX(i)/(111320*Math.cos(site.position[1]*Math.PI/180)),site.position[1]-p.getZ(i)/111320]));
    actual.push([[...ring,ring[0]]]);
   }
  }finally{g.dispose();}
 }
 assert.ok(actual.length,'real distant asset retains the court paint');
 const expected=court.paintRings.map(rs=>rs.map(r=>r.map(local))),combined=pc.union(...actual);
 assert.ok(area(pc.difference(combined,...expected))<.03,'no filled triangles outside the original thin strokes');
 assert.ok(area(pc.difference(pc.union(...expected),combined))<.03,'complete bay lines survive packing');
});
test('Finance Drive medium models keep both courtyard holes, mapped ownership and roof height',async()=>{
 for(const zone of ['finance','commission']){
  const site=CIVIC_SITES.find(s=>s.zone===zone),entry=STATIC_LODS[site.id],{header,buffer}=await asset(entry),root=new T.Group();
  assert.deepEqual(header.sourceIds,site.sourceIds);
  for(const m of header.meshes)root.add(new T.Mesh(decodeLodGeometry(m.geometry,buffer),new T.MeshStandardMaterial({...m.material,side:T.DoubleSide,color:new T.Color().fromArray(m.material.color),emissive:new T.Color().fromArray(m.material.emissive)})));
  root.updateMatrixWorld(true);
  try{assert.ok(entry.triangles/entry.nearTriangles<.2);const bound=new T.Box3().setFromObject(root);assert.ok(bound.max.y>=site.height-.25&&bound.max.y<site.height+1);
   if(zone==='finance')for(const hole of CIVIC_BUILDINGS.find(b=>b.id===16546541).rings.slice(1)){const p=[0,1].map(k=>hole.slice(0,-1).reduce((n,p)=>n+p[k],0)/(hole.length-1)),[x,z]=civicLocal(site,p);assert.equal(new T.Raycaster(new T.Vector3(x,25,z),new T.Vector3(0,-1,0),0,24).intersectObject(root,true).length,0,'open courtyard survives');}
  }finally{disposeScene(root);}
 }
});
test('Villaggio medium exterior retains all tower silhouettes, colours and open undercrofts',async()=>{
 const {header,buffer}=await asset(STATIC_LODS['villaggio-vista']),medium=new T.Group(),near=createVillaggio().group;
 for(const mesh of header.meshes)medium.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshStandardMaterial({...mesh.material,color:new T.Color().fromArray(mesh.material.color),emissive:new T.Color().fromArray(mesh.material.emissive)})));
 try{
  const a=new T.Box3().setFromObject(near),b=new T.Box3().setFromObject(medium);assert.ok(a.min.distanceTo(b.min)<.2);assert.ok(a.max.distanceTo(b.max)<.2);
  const colors=root=>{const out=new Set();root.traverse(o=>{const c=o.geometry?.attributes.color;if(c)for(let i=0;i<c.count;i++)out.add([c.getX(i),c.getY(i),c.getZ(i)].map(v=>v.toFixed(3)).join(','));});return out;};assert.deepEqual(colors(medium),colors(near),'all three patterned palettes survive');
  const angle=VILLAGGIO_ROTATION,point=(x,y,z)=>new T.Vector3(x*Math.cos(angle)+z*Math.sin(angle),y,-x*Math.sin(angle)+z*Math.cos(angle));medium.updateMatrixWorld(true);
  for(const block of VILLAGGIO_BLOCKS){const hits=new T.Raycaster(point(block.x,block.top+5,block.z),new T.Vector3(0,-1,0),0,6).intersectObject(medium,true);assert.ok(hits.length,block.id+' retains its roof at the authored height');}
  const direction=point(1,0,0);assert.equal(new T.Raycaster(point(40,2,-39),direction,0,32).intersectObject(medium,true).length,0);assert.ok(new T.Raycaster(point(40,55,-39),direction,0,32).intersectObject(medium,true).length);
  assert.ok(STATIC_LODS['villaggio-vista'].triangles/STATIC_LODS['villaggio-vista'].nearTriangles<.25);
  assert.ok(STATIC_LODS['villaggio-vista'].vertices/STATIC_LODS['villaggio-vista'].nearVertices<.2);
 }finally{disposeScene(near);disposeScene(medium);}
});
test('reduced civilian bodies retain weighted animation, clothing and close geometry on return',async()=>{
 globalThis.ProgressEvent??=class{constructor(type,data){this.type=type;Object.assign(this,data)}};
 const originalFetch=globalThis.fetch;globalThis.window={};globalThis.fetch=async url=>{const u=new URL(typeof url==='string'||url instanceof URL?url:url.url);if(u.protocol!=='file:')return originalFetch(url);return new Response(await fs.readFile(u),{status:200})};
 try{for(const [sex,icon]of [['Male','👨🏾'],['Female','👩🏾']]){
  const data=JSON.parse(await fs.readFile(new URL(`Superhero_${sex}_FullBody.gltf`,humanBase)));for(const b of data.buffers)b.uri='data:application/octet-stream;base64,'+(await fs.readFile(new URL(b.uri,humanBase))).toString('base64');for(const m of data.materials){delete m.normalTexture;delete m.pbrMetallicRoughness.baseColorTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;}delete data.images;delete data.textures;
  const template=prepareHumanTemplate((await new GLTFLoader().parseAsync(JSON.stringify(data),'')).scene);await loadHumanLod(sex);assert.ok(getHumanLod(sex));const actor=createRiggedActor(template,icon),body=actor.group.getObjectsByProperty('isSkinnedMesh',true).find(o=>Array.isArray(o.material)),near=body.geometry;
  actor.setDetail('medium');assert.notEqual(body.geometry,near);assert.equal(body.skeleton.bones.length>40,true);assert.deepEqual(body.material.map(m=>m.name),['skin','shirt','pants','shoes']);assert.deepEqual(body.geometry.groups.map(g=>g.materialIndex),[0,1,2,3]);
  const {skinIndex,skinWeight}=body.geometry.attributes;for(let i=0;i<skinWeight.count;i++){let total=0;for(let j=0;j<4;j++){const at=i*4+j;total+=skinWeight.array[at];assert.ok(skinIndex.array[at]<body.skeleton.bones.length)}assert.ok(Math.abs(total-1)<1e-5)}
  for(const action of [null,'sit','sleep','dance','shower']){for(let n=0;n<30;n++)actor.animate(1+n/30,true,{speed:5.8,action});actor.group.updateMatrixWorld(true);body.skeleton.update();body.computeBoundingBox();const size=body.boundingBox.getSize(new T.Vector3());assert.ok([size.x,size.y,size.z].every(Number.isFinite));assert.ok(Math.max(size.x,size.y,size.z)<3,'no detached weighted spikes');}
  actor.outfit('coastal');assert.equal(body.material[1].color.getHex(),0x517fa1);actor.setDetail('near');assert.equal(body.geometry,near);let disposed=0;getHumanLod(sex).addEventListener('dispose',()=>disposed++);disposeScene(actor.group);assert.equal(disposed,0,'shared reduced mesh survives actor eviction');
 }}finally{delete globalThis.window;globalThis.fetch=originalFetch;}
});

test('static LODs load both gzip and CDN-auto-decoded responses and honour cancellation',async()=>{
 const originalFetch=globalThis.fetch,entry=STATIC_LODS['airport-bound-upper-west'];
 try{for(const decoded of [false,true]){globalThis.fetch=async(url,options)=>{if(options?.signal?.aborted)throw new DOMException('Aborted','AbortError');const name=new URL(url).pathname.split('/').at(-1),file=decoded&&name.endsWith('.gz')?name.slice(0,-3):name;return new Response(await fs.readFile(new URL(file,base)));};const model=await loadStaticLod('airport-bound-upper-west');assert.equal(model.group.children.length,entry.draws);assert.equal(model.group.userData.renderLod,'medium');disposeScene(model.group);}
 const controller=new AbortController();controller.abort();await assert.rejects(loadStaticLod('airport-bound-upper-west',{signal:controller.signal}),/Aborted/);
 }finally{globalThis.fetch=originalFetch;}
});

test('Geese frontage distant trees retain grounded trunks rather than floating crowns',async()=>{
 const {GEESE_FRONTAGE}=await import('../public/game/geese-frontage-data.js'),{GEESE_TREES}=await import('../public/game/geese-frontage-map.js'),{areaLocal}=await import('../public/game/mahama-neighbourhood-data.js');
 const entry=STATIC_LODS[GEESE_FRONTAGE.id],{header,buffer}=await asset(entry),root=new T.Group();
 for(const mesh of header.meshes)root.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshStandardMaterial({...mesh.material,color:new T.Color().fromArray(mesh.material.color),side:T.DoubleSide})));
 root.updateMatrixWorld(true);
 try{assert.ok(entry.vertices<entry.nearVertices*.3);assert.ok(entry.draws<=4);for(const tree of GEESE_TREES){const [x,z]=areaLocal(GEESE_FRONTAGE,tree.position);assert.ok(new T.Raycaster(new T.Vector3(x+1,2,z),new T.Vector3(-1,0,0),0,2).intersectObject(root,true).length,'grounded trunk '+tree.position);}}
 finally{disposeScene(root);}
});

test('LOD packing narrows triangle indices losslessly at the 16-bit boundary',async()=>{
 const {packGeometry}=await import('../scripts/assets/lod-geometry.mjs');
 for(const max of [65535,65536]){const g=new T.BufferGeometry(),positions=new Float32Array((max+1)*3);positions[max*3]=3;g.setAttribute('position',new T.BufferAttribute(positions,3));g.setIndex([0,1,max]);const chunks=[],header=packGeometry(g,chunks),bytes=Buffer.concat(chunks),copy=decodeLodGeometry(header,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 try{assert.equal(header.index.type,max===65535?'Uint16Array':'Uint32Array');assert.deepEqual(Array.from(copy.index.array),[0,1,max]);assert.deepEqual(copy.attributes.position.array,positions);}finally{g.dispose();copy.dispose();}}
});
test('odd 16-bit index lists preserve alignment of every subsequent mesh attribute',async()=>{
 const {packGeometry}=await import('../scripts/assets/lod-geometry.mjs'),chunks=[],g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));g.setIndex([0,1,2]);
 const first=packGeometry(g,chunks),second=packGeometry(g,chunks),bytes=Buffer.concat(chunks),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 try{for(const header of [first,second]){for(const a of Object.values(header.attributes))assert.equal(a.offset%4,0);assert.equal(header.index.offset%4,0);const copy=decodeLodGeometry(header,buffer);assert.deepEqual(Array.from(copy.index.array),[0,1,2]);assert.deepEqual(copy.attributes.position.array,g.attributes.position.array);copy.dispose();}}finally{g.dispose();}
});

test('Geese entrance distant model preserves the tall pylons, plaque and guard booth in geographic alignment',async()=>{
 const {GEESE_ENTRANCE}=await import('../public/game/geese-entrance-data.js'),{GEESE_GATE_FRAME}=await import('../public/game/geese-frontage-map.js');
 const entry=STATIC_LODS[GEESE_ENTRANCE.id],{header,buffer}=await asset(entry),root=new T.Group();
 for(const m of header.meshes)root.add(new T.Mesh(decodeLodGeometry(m.geometry,buffer),new T.MeshStandardMaterial({...m.material,color:new T.Color().fromArray(m.material.color),side:T.DoubleSide})));
 root.updateMatrixWorld(true);const [a,b]=GEESE_GATE_FRAME.axis,point=(x,y,z)=>new T.Vector3(a*x+b*z,y,-b*x+a*z);
 try{assert.deepEqual(header.sourceIds,[]);assert.ok(entry.vertices<700);assert.ok(entry.draws<=3);for(const [x,height,z] of [[-3.7,4.1,0],[3.7,4.1,0],[-6.375,2.6,0],[6.45,2.8,1.8]])assert.ok(new T.Raycaster(point(x,height+1,z),new T.Vector3(0,-1,0),0,1.3).intersectObject(root,true).length,'distinct entrance part '+x);}
 finally{disposeScene(root);}
});

test('AICC shipped LOD preserves twin roof lanterns and the open drive-through canopy',async()=>{
 const {AICC,aiccPoint}=await import('../public/game/aicc-data.js'),{areaLocal}=await import('../public/game/mahama-neighbourhood-data.js');
 const entry=STATIC_LODS[AICC.id],{header,buffer}=await asset(entry),root=new T.Group(),point=(x,y,z)=>{const [X,Z]=areaLocal(AICC,aiccPoint(x,z));return new T.Vector3(X,y,Z);};
 for(const m of header.meshes)root.add(new T.Mesh(decodeLodGeometry(m.geometry,buffer),new T.MeshStandardMaterial({...m.material,color:new T.Color().fromArray(m.material.color),side:T.DoubleSide})));
 root.updateMatrixWorld(true);
 try{assert.deepEqual(header.sourceIds,[50828070]);assert.ok(entry.vertices<3500);assert.ok(entry.draws<=6);for(const [x,z]of [[-21.1,-26],[22.4,-26.7]])assert.ok(new T.Raycaster(point(x,24,z),new T.Vector3(0,-1,0),0,3).intersectObject(root,true).length,'glass lantern retained');const [a,b]=[point(0,2,-65),point(5,2,-65)],dir=b.clone().sub(a).normalize();assert.equal(new T.Raycaster(a,dir,0,5).intersectObject(root,true).length,0,'no solid block under canopy');assert.ok(new T.Raycaster(point(3,7,-65),new T.Vector3(0,-1,0),0,3).intersectObject(root,true).length,'canopy roof retained');}
 finally{disposeScene(root);}
});

test('State House distant model retains the tower, projecting chamber roof and gate pavilion',async()=>{
 const {STATE_HOUSE,STATE_PLATES}=await import('../public/game/state-house-data.js'),entry=STATIC_LODS[STATE_HOUSE.id],{header,buffer}=await asset(entry),root=new T.Group();
 assert.deepEqual(header.sourceIds,STATE_HOUSE.sourceIds);
 for(const mesh of header.meshes)root.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshStandardMaterial({...mesh.material,color:new T.Color().fromArray(mesh.material.color),side:T.DoubleSide})));
 const angle=STATE_HOUSE.rotation*Math.PI/180,point=(x,y,z)=>new T.Vector3(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),angle);root.updateMatrixWorld(true);
 try{assert.ok(entry.vertices<entry.nearVertices*.3);assert.ok(entry.draws<=3);assert.ok(new T.Box3().setFromObject(root).max.y>44);
  for(const [x,y,z]of [[-19,48,-102],[98.8,18,4]])assert.ok(new T.Raycaster(point(x,y,z),new T.Vector3(0,-1,0),0,8).intersectObject(root,true).length,'tower / chamber roof retained');
  const [a,b,c,d]=STATE_PLATES.find(p=>p.zone==='gatehouse').bounds,x=(a+c)/2,z=(b+d)/2,forward=point(0,0,-1);
  assert.equal(new T.Raycaster(point(x,3,d-1),forward,0,d-b-2).intersectObject(root,true).length,0,'pavilion is not a solid block');
  assert.ok(new T.Raycaster(point(x,8,z),new T.Vector3(0,-1,0),0,5).intersectObject(root,true).length,'gate roof remains overhead');
 }finally{disposeScene(root);}
});


test('shipped west-south exterior preserves the four-storey frontage and native courtyard void',async()=>{
 const {CIVIC_WEST_OFFICE:F}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===F.zone),building=CIVIC_BUILDINGS.find(b=>b.id===F.sourceId),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide,color:new T.Color().fromArray(spec.material.color)})));
 root.updateMatrixWorld(true);
 try{const hole=building.rings[1],center=[0,1].map(k=>hole.slice(0,-1).reduce((sum,p)=>sum+p[k],0)/(hole.length-1)),[x,z]=civicLocal(site,center);
 assert.equal(new T.Raycaster(new T.Vector3(x,20,z),new T.Vector3(0,-1,0),0,19.8).intersectObject(root,true).length,0,'packing does not cap the native courtyard');
 const r=building.rings[0],a=r[F.frontEdgeIndex],b=r[F.frontEdgeIndex+1],mid=a.map((v,k)=>(v+b[k])/2),[X,Z]=civicLocal(site,mid),direction=new T.Vector3(-F.normal[0],0,F.normal[1]);
 for(let row=0;row<F.floorCount;row++){const y=F.firstWindowCenter+row*F.floorStep,hit=new T.Raycaster(new T.Vector3(X+F.normal[0]*2,y,Z-F.normal[1]*2),direction,0,2.1).intersectObject(root,true)[0];assert.ok(hit,'each upper/lower window tier survives the actual packed exterior');}
 }finally{disposeScene(root);}
});

test('packed Valco entrance and native courtyard opening remain clear in the real distant asset',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===F.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));
 root.updateMatrixWorld(true);
 try{
  const [x,z]=civicLocal(site,F.boundary.position),a=F.boundary.heading*Math.PI/180,n=new T.Vector3(Math.sin(a),0,-Math.cos(a));
  assert.equal(new T.Raycaster(new T.Vector3(x-n.x,.8,z-n.z),n,0,2).intersectObject(root,true).length,0,'packing does not bridge the open gate leaves');
  const [X,Z]=civicLocal(site,[-.19677,5.55028]);assert.equal(new T.Raycaster(new T.Vector3(X,6,Z),new T.Vector3(0,-1,0),0,5.8).intersectObject(root,true).length,0,'the native L-wing courtyard remains open');
 }finally{disposeScene(root);}
});

test('shipped Valco roadside keeps visible ground and leaves the retained service-road gap open',async()=>{
 const {CIVIC_VALCO_ROADSIDE:R,CIVIC_RAISED_WALKS:walks}=await import('../public/game/civic-roadside-map.js');
 const site=CIVIC_SITES.find(s=>s.zone===R.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));
 root.updateMatrixWorld(true);
 try{for(const w of walks.filter(w=>w.zone===R.zone)){
  const g=w.geometry,ids=g.indices.slice(0,3),p=[0,2].map(k=>ids.reduce((sum,i)=>sum+g.positions[i*3+k],0)/3),[x,z]=civicLocal(site,p);
  const hit=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.31).intersectObject(root,true)[0];
  assert.ok(hit,'actual packed model retains prepared ground: '+w.id);assert.ok(Math.abs(hit.point.y-w.frame.height)<.002,w.id+' floor '+hit.point.y+' expected '+w.frame.height);
 }
 const [x,z]=civicLocal(site,[-.196929,5.550446]);
 assert.equal(new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.31).intersectObject(root,true).length,0,'simplification cannot bridge the retained cross-lane gap');
 }finally{disposeScene(root);}
});

test('shipped Valco roof equipment retains both rows on the prepared native roof plane',async()=>{
 const {CIVIC_VALCO_ROOF_ARRAY:A}=await import('../public/game/civic-roadside-map.js');
 const site=CIVIC_SITES.find(s=>s.zone===A.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial()));
 root.updateMatrixWorld(true);
 try{for(let row=0;row<A.rows.length;row++){
  const panel=A.panels.find(p=>p.row===row),center=[0,1,2].map(k=>panel.points.reduce((n,p)=>n+p[k],0)/4),[x,z]=civicLocal(site,[center[0],center[2]]);
  const hit=new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0),0,1).intersectObject(root,true)[0];
  assert.ok(hit,'both outward-facing rows survive actual LOD packing');assert.ok(Math.abs(hit.point.y-center[1])<.002,'packing keeps native sloping support heights');
 }}finally{disposeScene(root);}
});

test('shipped adjoining Valco roofs preserve their surveyed native planes and recorded colours',async()=>{
 const {CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone==='west-south'),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const m of header.meshes)root.add(new T.Mesh(decodeLodGeometry(m.geometry,buffer),new T.MeshStandardMaterial()));root.updateMatrixWorld(true);
 try{for(const id of[1215781788,1215781790,1215781792,1215781786,1215731848,1764985652,1764985650,1215731852]){const r=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===id),colour=new T.Color(r.roofColor);
  for(const t of r.surfaceTriangles){const c=[0,1,2].map(k=>t.reduce((n,p)=>n+p[k],0)/3),[x,z]=civicLocal(site,[c[0],c[2]]),hit=new T.Raycaster(new T.Vector3(x,8,z),new T.Vector3(0,-1,0),0,8).intersectObject(root,true)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-c[1])<.003,'actual packed plane height');const colors=hit.object.geometry.attributes.color;for(const i of[hit.face.a,hit.face.b,hit.face.c])for(const [axis,key]of[['X','r'],['Y','g'],['Z','b']])assert.ok(Math.abs(colors['get'+axis](i)-colour[key])<1e-6,'no generic palette fallback');}
 }}finally{disposeScene(root);}
});

test('packed southern Valco ground and palm crowns retain the shared visible elevations',async()=>{
 const {CIVIC_VALCO_SOUTH_GROUND:S,CIVIC_RAISED_WALKS:walks}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===S.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const m of header.meshes)root.add(new T.Mesh(decodeLodGeometry(m.geometry,buffer),new T.MeshStandardMaterial()));root.updateMatrixWorld(true);
 try{for(const w of walks.filter(w=>S.surfaceIds.includes(w.id))){const g=w.geometry,idx=g.indices.slice(0,3),p=[0,2].map(k=>idx.reduce((n,i)=>n+g.positions[i*3+k],0)/3),[x,z]=civicLocal(site,p),hit=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.31).intersectObject(root,true)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-.035)<.002,'packed yard top keeps shared ground offset');}
  for(const palm of S.plants){const[x,z]=civicLocal(site,palm.position),hits=new T.Raycaster(new T.Vector3(x,13,z),new T.Vector3(0,-1,0),0,13).intersectObject(root,true);assert.ok(hits.some(h=>h.point.y>=palm.trunkHeight-.05),'each tall crown survives real asset packing');}
 }finally{disposeScene(root);}
});

test('shipped Valco north facade retains raised cooling body and cage frame',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js'),frontage=F.facades.find(f=>f.frontage).frontage,u=frontage.unit,site=CIVIC_SITES.find(s=>s.zone===F.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));
 root.updateMatrixWorld(true);
 try{
  const [x,z]=civicLocal(site,u.position),hit=new T.Raycaster(new T.Vector3(x,2.5,z),new T.Vector3(0,-1,0),0,1).intersectObject(root,true)[0];
  assert.ok(hit&&Math.abs(hit.point.y-frontage.unitBase-frontage.unitHeight)<.004,'actual packed body top retained');
  const cx=x+u.normal[0]*(u.depth/2-.012),cz=z-u.normal[1]*(u.depth/2-.012),frame=new T.Raycaster(new T.Vector3(cx,2.6,cz),new T.Vector3(0,-1,0),0,1).intersectObject(root,true)[0];
  assert.ok(frame&&Math.abs(frame.point.y-u.base-u.height)<.004,'coarse cage frame retains the same envelope height');
 }finally{disposeScene(root);}
});

test('packed Valco entrance board retains green face and both grounded posts',async()=>{
 const {CIVIC_VALCO_COMPOUND:F}=await import('../public/game/civic-roadside-map.js'),s=F.entranceSign,site=CIVIC_SITES.find(t=>t.zone===s.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));
 root.updateMatrixWorld(true);
 try{
  const [x,z]=civicLocal(site,s.position),a=s.heading*Math.PI/180,n=new T.Vector3(Math.sin(a),0,-Math.cos(a)),hit=new T.Raycaster(new T.Vector3(x+n.x,s.centerHeight,z+n.z),n.clone().negate(),0,1.2).intersectObject(root,true)[0];assert.ok(hit,'actual texture-free board face retained');
  const c=hit.object.geometry.attributes.color,colour=new T.Color('#50745f');assert.ok(c&&[hit.face.a,hit.face.b,hit.face.c].every(i=>Math.abs(c.getX(i)-colour.r)<.002&&Math.abs(c.getY(i)-colour.g)<.002&&Math.abs(c.getZ(i)-colour.b)<.002),'green identity survives without atlas');
  for(const post of s.colliders.filter(c=>c.id.includes(':post:'))){const q=post.rings[0][0].map((v,k)=>post.rings[0].slice(0,-1).reduce((a,p)=>a+p[k]/4,0)),[px,pz]=civicLocal(site,q),hits=new T.Raycaster(new T.Vector3(px,3,pz),new T.Vector3(0,-1,0),0,3).intersectObject(root,true);assert.ok(hits.some(h=>Math.abs(h.point.y-s.postHeight)<.004),'support post is not removed by packing');}
 }finally{disposeScene(root);}
});

test('packed southwestern Valco frontage retains the shared lid and closed lattice wall without filling its held bay',async()=>{
 const {CIVIC_VALCO_SOUTHWEST_ROADSIDE:F}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===F.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));root.updateMatrixWorld(true);
 try{
  const [x,z]=civicLocal(site,F.photo.position),floor=new T.Raycaster(new T.Vector3(x,.4,z),new T.Vector3(0,-1,0),0,.5).intersectObject(root,true)[0];assert.ok(floor&&Math.abs(floor.point.y-.1)<.002,'new public stop retains its exact visible floor');
  for(const panel of F.boundary.panels){const p=panel.a.map((v,k)=>(v+panel.b[k])/2),[X,Z]=civicLocal(site,p),hit=new T.Raycaster(new T.Vector3(X,2.1,Z),new T.Vector3(0,-1,0),0,1).intersectObject(root,true)[0];assert.ok(hit&&Math.abs(hit.point.y-F.boundary.height)<.004,'coarse closed wall survives real packing');}
  const u=F.utilityPole,[ux,uz]=civicLocal(site,u.position),mast=new T.Raycaster(new T.Vector3(ux,11,uz),new T.Vector3(0,-1,0),0,2).intersectObject(root,true)[0];assert.ok(mast&&Math.abs(mast.point.y-u.base-u.height)<.003,'bound utility shaft survives actual distant packing');
  for(const post of F.southGate.colliders){const r=post.rings[0],q=[0,1].map(k=>r.slice(0,-1).reduce((n,p)=>n+p[k]/(r.length-1),0)),[px,pz]=civicLocal(site,q),top=new T.Raycaster(new T.Vector3(px,2.2,pz),new T.Vector3(0,-1,0),0,.8).intersectObject(root,true)[0];assert.ok(top&&Math.abs(top.point.y-post.height)<.004,'retained entrance jamb survives actual packing');}
  const tree=F.plants[0],b=tree.branches[0],mid=b.a.map((v,k)=>(v+b.b[k])/2),geo=offsetMetres(tree.position,mid[0],-mid[2]),[tx,tz]=civicLocal(site,geo),woodHits=new T.Raycaster(new T.Vector3(tx+2,mid[1],tz),new T.Vector3(-1,0,0),0,4).intersectObject(root,true);assert.ok(woodHits.some(h=>Math.abs(h.point.x-tx)<.7),'leaning root shaft survives shipped medium asset');
  for(const panel of F.boundary.heldPanels){const r=panel.rings[0],p=[0,1].map(k=>r.slice(0,-1).reduce((n,p)=>n+p[k]/(r.length-1),0)),[X,Z]=civicLocal(site,p),hits=new T.Raycaster(new T.Vector3(X,2.1,Z),new T.Vector3(0,-1,0),0,2.1).intersectObject(root,true);assert.ok(!hits.some(h=>Math.abs(h.point.y-F.boundary.height)<.003),'packing must not invent a wall at the held native conflict');}
 }finally{disposeScene(root);}
});


test('packed southern Valco roof, forecourt and uncaged wall units retain their shared heights',async()=>{
 const {CIVIC_VALCO_COMPOUND:F,CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js'),s=F.southernWing,site=CIVIC_SITES.find(s=>s.zone===F.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));root.updateMatrixWorld(true);
 try{
  const roof=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===s.sourceId);for(const tri of roof.surfaceTriangles){const q=[0,1,2].map(k=>tri.reduce((n,p)=>n+p[k],0)/3),[x,z]=civicLocal(site,[q[0],q[2]]),hit=new T.Raycaster(new T.Vector3(x,q[1]+.08,z),new T.Vector3(0,-1,0),0,.15).intersectObject(root,true)[0];assert.ok(hit&&Math.abs(hit.point.y-q[1])<.004,'native hipped roof planes survive actual packing');}
  for(const {unit:u} of F.facades.find(f=>f.sourceId===s.sourceId).frontage.units){const [x,z]=civicLocal(site,u.position),hit=new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0),0,1.5).intersectObject(root,true)[0];assert.ok(hit&&Math.abs(hit.point.y-u.base-u.height)<.004,'wall unit body survives packing without an invented cage');}
  const [a,b]=s.frontEdge,q=offsetMetres(a.map((v,k)=>(v+b[k])/2),s.normal[0]*2.3,s.normal[1]*2.3),[x,z]=civicLocal(site,q),floor=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.4).intersectObject(root,true)[0];assert.ok(floor&&Math.abs(floor.point.y-.035)<.002,'visible forecourt agrees with shared floor');
 }finally{disposeScene(root);}
});

test('packed Finance Drive stepped roof preserves both authored levels instead of flattening the lower wing',async()=>{
 const {CIVIC_PREPARED_ROOFS}=await import('../public/game/civic-roadside-map.js'),r=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===1215731860),site=CIVIC_SITES.find(s=>s.id==='independence-west-south'),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));root.updateMatrixWorld(true);
 try{for(const tri of r.surfaceTriangles){const q=[0,1,2].map(k=>tri.reduce((n,p)=>n+p[k],0)/3),[x,z]=civicLocal(site,[q[0],q[2]]),hit=new T.Raycaster(new T.Vector3(x,q[1]+.08,z),new T.Vector3(0,-1,0),0,.15).intersectObject(root,true)[0];assert.ok(hit&&Math.abs(hit.point.y-q[1])<.004,'packed roof keeps independent native section plane');}}finally{disposeScene(root);}
});

test('packed inter-wing ground keeps planting/soil/path identity, shared heights and the held canopy gap',async()=>{
 const {CIVIC_VALCO_INTERWING_GROUND:G,CIVIC_ROADSIDE_SURFACES}=await import('../public/game/civic-roadside-map.js'),{areaInside}=await import('../public/game/mahama-neighbourhood-data.js'),site=CIVIC_SITES.find(s=>s.zone===G.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group(),geo=([x,y])=>[-.197077+(x-600)*.000134/200,5.549513-(y-400)*.000100/150];
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));root.updateMatrixWorld(true);
 try{
  for(const [pixel,kind]of[[[550,455],'planting'],[[442,441],'earth'],[[660,472],'earth'],[[607,450],'paving']]){
   const p=geo(pixel),surface=CIVIC_ROADSIDE_SURFACES.find(s=>G.surfaceIds.includes(s.id)&&areaInside(p,s.rings));assert.equal(surface?.kind,kind);
   const[x,z]=civicLocal(site,p),hit=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.4).intersectObject(root,true)[0];assert.ok(hit&&Math.abs(hit.point.y-surface.floorHeight)<.004,'decoded floor preserves selected height '+kind);
   const attr=hit.object.geometry.attributes.color;assert.ok(attr);const actual=new T.Color().fromBufferAttribute(attr,hit.face.a),expected=new T.Color(surface.color);assert.ok(Math.hypot(actual.r-expected.r,actual.g-expected.g,actual.b-expected.b)<.12,'texture-free floor retains surface identity '+kind);
  }
  const p=geo([800,485]);assert.ok(areaInside(p,G.heldCanopyGround.rings));const[x,z]=civicLocal(site,p),hits=new T.Raycaster(new T.Vector3(x,.3,z),new T.Vector3(0,-1,0),0,.4).intersectObject(root,true);assert.equal(hits.length,0,'no packed lawn or paving fills unverified ground');
 }finally{disposeScene(root);}
});

test('packed Finance Drive retains boundary height, broken-cover gaps, loose slabs and exposed channel walls',async()=>{
 const {CIVIC_FINANCE_FRONTAGE:F}=await import('../public/game/civic-roadside-map.js'),site=CIVIC_SITES.find(s=>s.zone===F.zone),{header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group(),at=(f,out)=>offsetMetres(F.frontEdge[0],F.axis[0]*F.length*f+F.normal[0]*out,F.axis[1]*F.length*f+F.normal[1]*out);
 for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({side:T.DoubleSide})));root.updateMatrixWorld(true);
 try{
  for(const [f,out,y]of[[.52,1,F.wallHeight],[.52,1.67,.12],[.35,2.62,.12],[.43,2.62,.004],[.565,2.62,.004],[.43,1.85,.145],[.565,1.85,.14]]){const[x,z]=civicLocal(site,at(f,out)),hit=new T.Raycaster(new T.Vector3(x,y+.08,z),new T.Vector3(0,-1,0),0,.16).intersectObject(root,true)[0];assert.ok(hit&&Math.abs(hit.point.y-y)<.003,'packed top agrees with shared level '+f+'/'+out);}
  const[x,z]=civicLocal(site,at(.43,2.62)),hit=new T.Raycaster(new T.Vector3(x,.06,z),new T.Vector3(-F.normal[0],0,F.normal[1]),0,.5).intersectObject(root,true)[0];assert.ok(hit,'visible open-channel kerb face cannot be culled as buried');assert.ok(hit.distance>.2&&hit.distance<.4);
 }finally{disposeScene(root);}
});

test('packed stadium keeps the Presidential Entrance opening, supports and roof height',async()=>{
 const portal=STADIUM_PORTAL,site=CIVIC_SITES.find(s=>s.zone==='stadium');
 const {header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const part of header.meshes)root.add(new T.Mesh(decodeLodGeometry(part.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 const point=(x,y,z)=>{const [east,south]=civicLocal(site,spacePoint(portal,x,z));return new T.Vector3(east,y,south);};
 root.updateMatrixWorld(true);
 try{
  const crossing=(x,y)=>{
   const start=point(x,y,4),end=point(x,y,-4);
   return new T.Raycaster(start,end.clone().sub(start).normalize(),0,start.distanceTo(end)).intersectObject(root,true);
  };
  assert.equal(crossing(0,1.65).length,0,'no visible fill in the pedestrian and vehicle opening');
  for(const support of portal.supports)assert.ok(crossing(support.x,1.65).length);
  const above=point(0,6,0),hits=new T.Raycaster(above,new T.Vector3(0,-1,0),0,3).intersectObject(root,true);
  assert.ok(Math.abs(hits[0]?.point.y-portal.underside-portal.slabHeight)<.025);
 }finally{disposeScene(root);}
});

test('packed May 9 memorial keeps the figures, plinth and selected low boundary',async()=>{
 const memorial=MAY_NINE_MEMORIAL,site=CIVIC_SITES.find(s=>s.zone==='stadium');
 const {header,buffer}=await asset(STATIC_LODS[site.id]),root=new T.Group();
 for(const part of header.meshes)root.add(new T.Mesh(decodeLodGeometry(part.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 root.updateMatrixWorld(true);
 const point=(spec,x,y,z)=>{const [east,south]=civicLocal(site,spacePoint(spec,x,z));return new T.Vector3(east,y,south);};
 const hit=(spec,x,y,depth)=>{
  const from=point(spec,x,y,depth),to=point(spec,x,y,-depth),delta=to.clone().sub(from);
  return new T.Raycaster(from,delta.clone().normalize(),0,delta.length()).intersectObject(root,true).length>0;
 };
 try{
  assert.ok(hit(memorial,0,.6,1.1),'stone plinth');
  assert.ok(hit(memorial,.10,2.45,.55),'standing bronze figure');
  assert.ok(hit(memorial,-.22,2.45,.55),'second bronze figure');
  assert.ok(hit(memorial.wall,0,.4,.7),'low wall');
  assert.equal(hit(memorial.wall,0,1.65,.7),false,'view remains open above the wall');
 }finally{disposeScene(root);}
});


import {groupedAttributeBlocks} from '../scripts/assets/attribute-layout.mjs';
test('construction packing reorders blocks without changing any decoded mesh attribute or triangle',async()=>{
 const entry=STATIC_LODS['independence-west-south'],source=await asset(entry),before=structuredClone(source.header),candidate=groupedAttributeBlocks(source.header,source.bin,{order:['position','color','normal','index'],sort:'original'});assert.ok(candidate);assert.notDeepEqual(candidate.bin,source.bin,'exercise an actual block-layout change');assert.deepEqual(source.header,before);assert.equal(candidate.bin.length,source.bin.length);
 const buffer=candidate.bin.buffer.slice(candidate.bin.byteOffset,candidate.bin.byteOffset+candidate.bin.byteLength);
 for(let i=0;i<source.header.meshes.length;i++){const a=decodeLodGeometry(source.header.meshes[i].geometry,source.buffer),b=decodeLodGeometry(candidate.header.meshes[i].geometry,buffer);try{assert.deepEqual(Array.from(a.index.array),Array.from(b.index.array));assert.deepEqual(Object.keys(a.attributes),Object.keys(b.attributes));for(const key of Object.keys(a.attributes)){assert.equal(a.attributes[key].itemSize,b.attributes[key].itemSize);assert.deepEqual(Buffer.from(a.attributes[key].array.buffer,a.attributes[key].array.byteOffset,a.attributes[key].array.byteLength),Buffer.from(b.attributes[key].array.buffer,b.attributes[key].array.byteOffset,b.attributes[key].array.byteLength));}}finally{a.dispose();b.dispose();}}
});
test('lossless packing refuses malformed offsets and falls back for unhandled attributes',()=>{
 const geometry={index:{type:'Uint16Array',offset:0,length:3},attributes:{position:{type:'Float32Array',offset:8,length:3}}},header={meshes:[{geometry}]},bin=Buffer.alloc(20),bad=structuredClone(header);bad.meshes[0].geometry.index.offset=-1;assert.throws(()=>groupedAttributeBlocks(bad,bin),/Invalid/);const uv=structuredClone(header);uv.meshes[0].geometry.attributes.uv={type:'Float32Array',offset:0,length:2};assert.equal(groupedAttributeBlocks(uv,bin),null);
});
