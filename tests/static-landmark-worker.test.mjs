import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/game/three.module.js';
import {packStaticModel,unpackStaticModel} from '../public/game/static-model-transfer.js';
import {createStaticLandmarkLoader} from '../public/game/static-landmark-loader.js';
import {CITY_LANDMARKS,createCityLandmark} from '../public/game/city-landmarks.js';
import {WORKER_STATIC_LANDMARKS} from '../public/game/static-landmark-catalog.js';
import {disposeScene} from '../public/game/render-utils.js';

function checkSame(source,copy){
  for(const key of ['name','visible','castShadow','receiveShadow','renderOrder','frustumCulled'])assert.equal(copy[key],source[key]);
  for(let i=0;i<16;i++)assert.ok(Math.abs(copy.matrix.elements[i]-source.matrix.elements[i])<1e-10);
  assert.equal(copy.children.length,source.children.length);
  if(source.isMesh){
    assert.deepEqual(Object.keys(copy.geometry.attributes),Object.keys(source.geometry.attributes));
    for(const [key,value] of Object.entries(source.geometry.attributes))assert.deepEqual(copy.geometry.attributes[key].array,value.array,key+' retained without simplification');
    assert.deepEqual(copy.geometry.index?.array,source.geometry.index?.array);
    assert.deepEqual(copy.geometry.groups,source.geometry.groups);
    const originals=Array.isArray(source.material)?source.material:[source.material],clones=Array.isArray(copy.material)?copy.material:[copy.material];
    assert.equal(clones.length,originals.length);
    originals.forEach((material,i)=>{
      for(const key of ['type','side','roughness','metalness','opacity','transparent','depthWrite','vertexColors','emissiveIntensity','envMapIntensity','bumpScale','normalMapType','aoMapIntensity','lightMapIntensity','displacementScale','displacementBias','alphaTest','combine'])assert.equal(clones[i][key],material[key],key+' retained');
      for(const key of ['color','emissive','normalScale','clearcoatNormalScale'])assert.deepEqual(clones[i][key]?.toArray(),material[key]?.toArray());
      assert.deepEqual(clones[i].userData,material.userData,'material effect metadata retained');
      for(const [key,value] of Object.entries(material))if(value?.isTexture){assert.ok(clones[i][key]?.isTexture,key);assert.equal(clones[i][key].colorSpace,value.colorSpace);assert.deepEqual(clones[i][key].image.data,value.image.data);}
    });
  }
  source.children.forEach((child,i)=>checkSame(child,copy.children[i]));
}

test('every static worker package transfers full near geometry and materials unchanged',()=>{
  const sites=CITY_LANDMARKS.filter(site=>WORKER_STATIC_LANDMARKS.has(site.id));assert.equal(sites.length,67);
  assert.equal(sites.length,WORKER_STATIC_LANDMARKS.size,'every worker ID resolves to one authored package');
  for(const site of sites){
    const original=createCityLandmark(site),packed=packStaticModel(original.group);
    const copy=unpackStaticModel(structuredClone(packed.snapshot,{transfer:packed.transfer}));
    try{
      checkSame(original.group,copy.group);assert.deepEqual(new T.Box3().setFromObject(copy.group),new T.Box3().setFromObject(original.group));
      // Explicitly guard the allowlist: these packages expose no behaviour or
      // only a no-op update, except audited data-only pool material effects.
      // Vehicle and fountain geometry animation must stay excluded.
      for(const time of [0,1.1,19,400]){original.update?.(time,site.position,{preset:'night'});copy.update?.(time,site.position,{preset:'night'});original.group.updateMatrixWorld(true);checkSame(original.group,copy.group);}
    }
    finally{disposeScene(copy.group);disposeScene(original.group);}
  }
});

test('all map-dependent material scales and vectors retain authored values',()=>{
  const texture=new T.DataTexture(new Uint8Array([128,128,255,255]),1,1);
  const material=new T.MeshPhysicalMaterial({bumpMap:texture,bumpScale:.018,normalMap:texture,normalMapType:T.ObjectSpaceNormalMap,normalScale:new T.Vector2(.25,.35),clearcoatNormalMap:texture,clearcoatNormalScale:new T.Vector2(.4,.6),lightMap:texture,lightMapIntensity:.22,aoMap:texture,aoMapIntensity:.44,displacementMap:texture,displacementScale:.3,displacementBias:-.12,alphaMap:texture,alphaTest:.23});
  const root=new T.Mesh(new T.BoxGeometry(),material),packed=packStaticModel(root),copy=unpackStaticModel(structuredClone(packed.snapshot)).group;
  try{checkSame(root,copy);}finally{disposeScene(root);disposeScene(copy);}
});

test('Signature and Gallery pool pulses retain their original amplitudes and rates after transfer',()=>{
  for(const [id,base,frequency] of [['the-signature',.12,.7],['the-gallery',.14,.6]]){
    const original=createCityLandmark(CITY_LANDMARKS.find(site=>site.id===id)),packed=packStaticModel(original.group),copy=unpackStaticModel(structuredClone(packed.snapshot,{transfer:packed.transfer}));
    try{
      const poolMaterials=root=>{const found=new Set();root.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])if(m.userData.worldfolkPoolPulse)found.add(m);});return [...found];};
      const source=poolMaterials(original.group),hydrated=poolMaterials(copy.group);
      assert.equal(source.length,1);assert.equal(hydrated.length,1);
      for(const seconds of [0,.7,3.2,99]){
        original.update(seconds);copy.update(seconds);
        const expected=base+Math.sin(seconds*frequency)*.025;
        assert.equal(source[0].emissiveIntensity,expected);assert.equal(hydrated[0].emissiveIntensity,expected);
      }
    }finally{disposeScene(copy.group);disposeScene(original.group);}
  }
});

test('invalid material effect data fails hydration without executing code',()=>{
  const material=new T.MeshStandardMaterial();material.userData.worldfolkPoolPulse={base:.1,frequency:'globalThis.bad()',amplitude:.02};
  const root=new T.Mesh(new T.BoxGeometry(),material),packed=packStaticModel(root);
  try{assert.throws(()=>unpackStaticModel(structuredClone(packed.snapshot)),/Invalid authored pool pulse/);}finally{disposeScene(root);}
});

test('authored canvas signs preserve exact pixels, orientation and wrapping',()=>{
  const pixels=new Uint8ClampedArray([255,0,0,255,0,255,0,128,0,0,255,255,80,90,100,255]);
  const canvas={width:2,height:2,getContext:()=>({getImageData:()=>({data:pixels})})};
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.repeat.set(2,3);texture.offset.set(.2,.4);texture.rotation=.3;texture.updateMatrix();
  const root=new T.Mesh(new T.PlaneGeometry(2,1),new T.MeshStandardMaterial({map:texture,transparent:true,side:T.DoubleSide}));
  const packed=packStaticModel(root),copy=unpackStaticModel(structuredClone(packed.snapshot,{transfer:packed.transfer})).group;
  try{const map=copy.material.map;assert.deepEqual(map.image.data,pixels);assert.equal(map.flipY,texture.flipY);assert.deepEqual(map.matrix.elements,texture.matrix.elements);assert.equal(map.colorSpace,texture.colorSpace);assert.equal(pixels.length,16,'transfer leaves source canvas buffers intact');}
  finally{disposeScene(root);disposeScene(copy);}
});

test('custom project-prefixed textures retain their authored pixels and color space',()=>{
  const texture=new T.DataTexture(new Uint8Array([219,207,188,255,233,224,208,255]),2,1);
  texture.name='worldfolk-coastal-soil';texture.colorSpace=T.SRGBColorSpace;texture.userData.shared=true;
  const root=new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial({map:texture,bumpMap:texture}));
  const packed=packStaticModel(root);assert.equal(packed.snapshot.textures[0].proceduralKind,null);
  const copy=unpackStaticModel(structuredClone(packed.snapshot,{transfer:packed.transfer})).group;
  try{checkSame(root,copy);assert.equal(copy.material.map,copy.material.bumpMap);}
  finally{disposeScene(copy);disposeScene(root);texture.dispose();}
});

test('transfers do not detach reusable arrays and shared roof textures release at last owner',()=>{
  const texture=new T.DataTexture(new Uint8Array([120,130,140,255]),1,1);texture.userData.shared=true;
  const original=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:texture}));
  const first=packStaticModel(original),copy=unpackStaticModel(structuredClone(first.snapshot,{transfer:first.transfer})).group;
  const second=packStaticModel(original),other=unpackStaticModel(structuredClone(second.snapshot,{transfer:second.transfer})).group;
  assert.ok(original.geometry.attributes.position.array.length>0);assert.equal(texture.image.data.length,4);assert.equal(copy.material.map,other.material.map);
  let disposals=0;copy.material.map.addEventListener('dispose',()=>disposals++);
  disposeScene(copy);assert.equal(disposals,0);disposeScene(other);assert.equal(disposals,1);disposeScene(original);texture.dispose();
});

test('failed reconstruction releases partial resources and balances cached image references',()=>{
  const shared=new T.DataTexture(new Uint8Array([120,130,140,255]),1,1);shared.userData.shared=true;
  const privateMap=new T.DataTexture(new Uint8Array([20,30,40,255]),1,1),root=new T.Group();
  root.add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:shared})),new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:privateMap})));
  const packed=packStaticModel(root),survivor=unpackStaticModel(structuredClone(packed.snapshot));
  let sharedDisposals=0;survivor.group.children[0].material.map.addEventListener('dispose',()=>sharedDisposals++);
  const broken=structuredClone(packed.snapshot);broken.geometries[1].attributes.position.array=new BigInt64Array(3);
  const events={geometry:0,material:0,texture:0},originals={};
  for(const [key,prototype] of [['geometry',T.BufferGeometry.prototype],['material',T.Material.prototype],['texture',T.Texture.prototype]]){originals[key]=prototype.dispose;prototype.dispose=function(){events[key]++;return originals[key].call(this)};}
  try{assert.throws(()=>unpackStaticModel(broken),/Invalid static geometry array/);assert.equal(events.geometry,2);assert.equal(events.material,2);assert.equal(events.texture,1);assert.equal(sharedDisposals,0,'the successful model retains its shared image');}
  finally{T.BufferGeometry.prototype.dispose=originals.geometry;T.Material.prototype.dispose=originals.material;T.Texture.prototype.dispose=originals.texture;disposeScene(survivor.group);disposeScene(root);shared.dispose();}
  assert.equal(sharedDisposals,1,'failed hydration did not leak a shared image reference');
});

function workerFixture(){
  const workers=[];const loader=createStaticLandmarkLoader({supported:true,workerFactory:()=>{
    const worker={sent:[],terminated:false,postMessage(value){this.sent.push(value)},terminate(){this.terminated=true}};workers.push(worker);return worker;
  }});return {loader,workers};
}
test('worker loader keeps one active job, ignores stale replies and cancels obsolete work',async()=>{
  const {loader,workers}=workerFixture(),abort=new AbortController();
  const cancelled=loader.load('villaggio-vista',{signal:abort.signal});
  await assert.rejects(loader.load('polo-north-stables'),/already active/);
  const pendingAssertion=assert.rejects(cancelled,{name:'AbortError'});abort.abort();await pendingAssertion;assert.equal(workers[0].terminated,true);
  const next=loader.load('polo-north-stables');workers[0].onmessage({data:{request:workers[0].sent[0].request,error:'obsolete'}});workers[0].onerror();assert.equal(loader.snapshot().active,true);assert.equal(loader.snapshot().failed,0);
  const root=new T.Group(),packed=packStaticModel(root);workers[1].onmessage({data:{request:workers[1].sent[0].request,snapshot:packed.snapshot,timings:{buildMs:123,packMs:4}}});
  const model=await next;assert.ok(model.group.isGroup);assert.equal(loader.snapshot().completed,1);assert.equal(loader.snapshot().cancelled,1);loader.close();disposeScene(model.group);
});
test('unavailable/failed worker leaves original model construction available',async()=>{
  const unavailable=createStaticLandmarkLoader({supported:false});assert.equal(unavailable.canLoad('villaggio-vista'),false);assert.equal(await unavailable.load('villaggio-vista'),null);unavailable.close();
  const {loader,workers}=workerFixture(),pending=loader.load('villaggio-vista');workers[0].onerror();await assert.rejects(pending,/worker failed/);assert.equal(loader.canLoad('villaggio-vista'),false);assert.equal(await loader.load('villaggio-vista'),null);assert.equal(loader.canLoad('the-signature'),false);loader.close();
});


test('the full west-south package constructs on a small worker-like stack without losing transferred attributes',()=>{
 const site=CITY_LANDMARKS.find(s=>s.id==='independence-west-south'),model=createCityLandmark(site);
 const fingerprint=snapshot=>createHash('sha256').update(JSON.stringify(snapshot.geometries,(_k,v)=>ArrayBuffer.isView(v)?{type:v.constructor.name,bytes:createHash('sha256').update(new Uint8Array(v.buffer,v.byteOffset,v.byteLength)).digest('hex')}:v)).digest('hex');
 let expected;try{expected=fingerprint(packStaticModel(model.group).snapshot);}finally{disposeScene(model.group);}
 const source=`import{CITY_LANDMARKS,createCityLandmark}from'./public/game/city-landmarks.js';
import{packStaticModel}from'./public/game/static-model-transfer.js';
import{createHash}from'node:crypto';
const model=createCityLandmark(CITY_LANDMARKS.find(s=>s.id==='independence-west-south'));
const packed=packStaticModel(model.group).snapshot;
console.log(createHash('sha256').update(JSON.stringify(packed.geometries,(_k,v)=>ArrayBuffer.isView(v)?{type:v.constructor.name,bytes:createHash('sha256').update(new Uint8Array(v.buffer,v.byteOffset,v.byteLength)).digest('hex')}:v)).digest('hex'));`;
 const actual=execFileSync(process.execPath,['--stack_size=256','--input-type=module','-e',source],{cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:30000}).trim();
 assert.equal(actual,expected,'small stack keeps the complete authored near geometry, index groups and bounds');
});

test('large coloured and uncoloured mesh batches keep exact values and white fallback colours on a small stack',()=>{
 const source=`import assert from'node:assert/strict';import * as T from'./public/game/three.module.js';import{batchStaticMeshes,disposeScene}from'./public/game/render-utils.js';
const root=new T.Group(),material=new T.MeshStandardMaterial({vertexColors:true}),count=18000;
for(let j=0;j<2;j++){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(count*3),3));g.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(count*3).fill(1),3));if(j===0)g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(count*3).fill(.25),3));root.add(new T.Mesh(g,material));}
batchStaticMeshes(root);assert.equal(root.children.length,1);const g=root.children[0].geometry;assert.equal(g.attributes.position.count,count*2);assert.equal(g.attributes.color.count,count*2);for(let i=0;i<count*3;i++)assert.equal(g.attributes.color.array[i],.25);for(let i=count*3;i<count*6;i++)assert.equal(g.attributes.color.array[i],1);disposeScene(root);console.log('passed');`;
 assert.equal(execFileSync(process.execPath,['--stack_size=256','--input-type=module','-e',source],{cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:30000}).trim(),'passed');
});
