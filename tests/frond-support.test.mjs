import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {supportFrondGeometry} from '../scripts/realism/civic-frond-support.mjs';
import {CIVIC_FINANCE_COVER_RELIEF as relief} from '../public/game/civic-roadside-map.js';
import {CIVIC_SITES} from '../public/game/independence-neighbourhood-data.js';
import {floorHeight} from '../public/game/precinct-navigation.js';
import {areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {disposeScene} from '../public/game/render-utils.js';
const geometry=()=>({positions:[0,0,0,.00002,0,0,0,0,.00002],indices:[0,1,2],colors:[1,1,1,1,1,1,1,1,1],uv:[0,0,0,0,0,0]});
const ring=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d],[a,b]];
test('an interior support with no source corner inside lifts the triangle without changing XY/topology/input',()=>{
 const source=geometry(),before=structuredClone(source),support={rings:[ring(.000004,.000004,.000006,.000006)],heightAt:()=>.3};
 const result=supportFrondGeometry(source,[support]);assert.deepEqual(source,before);assert.deepEqual(result.geometry.indices,source.indices);assert.deepEqual(result.geometry.colors,source.colors);assert.deepEqual(result.geometry.uv,source.uv);
 for(let i=0;i<source.positions.length;i++)if(i%3!==1)assert.equal(result.geometry.positions[i],source.positions[i]);
 const p=new T.Vector3(.000005,0,.000005),a=new T.Vector3(0,0,0),b=new T.Vector3(.00002,0,0),c=new T.Vector3(0,0,.00002),w=T.Triangle.getBarycoord(p,a,b,c,new T.Vector3());
 const y=w.x*result.geometry.positions[1]+w.y*result.geometry.positions[4]+w.z*result.geometry.positions[7];assert.ok(y>=.312-1e-7);assert.ok(result.summary.corrections>0);assert.ok(result.summary.maxHeight<=.3120001);
});
test('holes and shared vertices are retained, and invalid/unbounded support data fails closed',()=>{
 const source=geometry(),hole={rings:[ring(-1,-1,1,1),ring(-.1,-.1,.1,.1).reverse()],heightAt:()=>.3};
 assert.deepEqual(supportFrondGeometry(source,[hole]).geometry,source);
 const shared={...source,positions:[...source.positions,0,.03,0],indices:[0,1,2,3,1,2]};const raised=supportFrondGeometry(shared,[{rings:[ring(-.1,-.1,.1,.1)],heightAt:()=>.14}]);assert.equal(raised.geometry.positions[1],raised.geometry.positions[10]);
 assert.throws(()=>supportFrondGeometry(source,Array(129).fill(hole)),/Unbounded/);assert.throws(()=>supportFrondGeometry(source,[{...hole,rings:[hole.rings[0]],heightAt:()=>NaN}]),/Invalid/);assert.throws(()=>supportFrondGeometry(source,[],{clearance:0}));
});
test('existing three historical fronds retain pinned layout and clear the actual shared ground/cover between vertices',()=>{
 const xy=g=>g.positions.filter((v,i)=>i%3!==1),hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
 assert.equal(relief.fallenFronds.length,3);assert.equal(hash(xy(relief.geometry)),'7bc6142946509299feab08e706c2a0cc64fc02825e68e7cd958dca36f2c7dca2');assert.equal(hash(xy(relief.mediumGeometry)),'d356966026ddd6c69d1a58c2ba2f52130572638c25ffdece84e1c18c73a23478');
 for(const g of [relief.geometry,relief.mediumGeometry])for(let i=0;i<g.indices.length;i+=3){
  const points=g.indices.slice(i,i+3).map(v=>g.positions.slice(v*3,v*3+3));
  for(const weights of [[1,0,0],[0,1,0],[0,0,1],[.5,.5,0],[.5,0,.5],[0,.5,.5],[1/3,1/3,1/3]]){
   const p=points.reduce((out,p,k)=>out.map((v,j)=>v+p[j]*weights[k]),[0,0,0]);assert.ok(p[1]>=floorHeight([p[0],p[2]],0)-1e-6,'source frond remains above the unchanged walkable support');
  }
 }
 assert.equal(relief.frondsSolid,false);assert.equal(relief.walks.length,1);assert.ok(relief.frondSupport.near.maxHeight<.6);assert.ok(relief.frondSupport.near.corrections>0);assert.equal(relief.frondSupport.near.vertices,540);assert.equal(relief.frondSupport.medium.vertices,204);
});
test('actual near, authored medium and decoded shipped leaves sit visibly above the tilted cover',()=>{
 const site=CIVIC_SITES.find(s=>s.zone==='finance'),g=relief.mediumGeometry;let probe;
 // Medium leaf centres coincide with every third near leaf; ignore rachises.
 for(let frond=0;frond<3&&!probe;frond++)for(let leaf=0;leaf<14&&!probe;leaf++){
  const index=frond*68+12+leaf*4,ps=Array.from({length:4},(_,i)=>g.positions.slice((index+i)*3,(index+i+1)*3));
  const a=ps[0].map((v,k)=>(v+ps[1][k])/2),b=ps[2].map((v,k)=>(v+ps[3][k])/2),p=a.map((v,k)=>v+(b[k]-v)*.9),floor=floorHeight([p[0],p[2]],0);
  if(floor>.17&&p[1]>floor+.015)probe={position:[p[0],p[2]],floor};
 }
 assert.ok(probe,'probe crosses the existing tilted cover');
 const header=JSON.parse(readFileSync(new URL('../public/game/assets/lods/independence-finance.json',import.meta.url))),bytes=readFileSync(new URL('../public/game/assets/lods/independence-finance.bin',import.meta.url)),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),packed=new T.Group();
 for(const mesh of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(mesh.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
 const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'}),[x,z]=areaLocal(site,probe.position);
 try{for(const group of [near.group,medium.group,packed]){group.updateMatrixWorld(true);const hit=new T.Raycaster(new T.Vector3(x,.6,z),new T.Vector3(0,-1,0),0,.6).intersectObject(group,true)[0];assert.ok(hit&&hit.point.y>probe.floor+.005,'leaf remains above the cover in the shipped model detail');}}
 finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});
