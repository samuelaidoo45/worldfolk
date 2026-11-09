import {TRADE_WEST_SITES} from '../public/game/trade-west-properties-data.js';
import {TRADE_CARPORT} from '../public/game/trade-west-carport-data.js';
import {TRADE_ROW_SITES} from '../public/game/trade-drive-rows-data.js';
import {TRADE_ANNEX} from '../public/game/trade-drive-small-annex-data.js';
import {STARLETS_SOUTH} from '../public/game/starlets-south-data.js';
import {MINISTRIES_COURTYARD} from '../public/game/ministries-courtyard-data.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/game/three.module.js';
import {LANDS_FRONTAGE as site,LANDS_FACADE,landsFrontageColliders} from '../public/game/lands-frontage-data.js';
import {createLandsFrontage,landsScreenTexture} from '../public/game/lands-frontage.js';
import {CITY_LANDMARKS,isCityLandmark,createCityLandmark,landmarkColliders} from '../public/game/city-landmarks.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres} from '../public/game/motion.js';
import {modelCost} from '../public/game/world-streaming.js';
import {disposeScene} from '../public/game/render-utils.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {CIVIC_SITES} from '../public/game/independence-neighbourhood-data.js';
import {CASTLE_SITES} from '../public/game/castle-asomdwe-data.js';

test('Lands frontage owns only its exact source-native plate without claiming current tenancy, height survey or admission', () => {
 const source=JSON.parse(gunzipSync(fs.readFileSync('public/maps/accra-v1/source-building-0.geojson.gz'))).features.find(f=>f.id===site.sourceId);
 assert.deepEqual(site.rings,source.geometry.coordinates);assert.equal(site.sourceId,206834938*2);
 assert.equal(source.properties.name,'','snapshot name is not transferred from the northern wing');
 assert.equal(site.sourceHeightMetres,source.properties.height);assert.equal(site.dimensionsEstimated,true);
 assert.equal(site.currentAppearanceAccepted,false);assert.equal(site.publicAdmissionGranted,false);
 assert.equal(site.hiddenFacadesNeutral,true);assert.equal(site.roofAssemblyUnverified,true);
 assert.deepEqual(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(site.sourceId)).map(s=>s.id),[site.id]);
 assert.equal(isCityLandmark(site.sourceId),true);
});

test('near and medium preserve the south screen rhythm and pale entrance frame within a bounded model with a shared opaque fence draw', () => {
 for(const detail of['near','medium']){
  const {group}=createLandsFrontage(site,{detail});group.updateMatrixWorld(true);
  try{
   const cost=modelCost(group);assert.ok(cost.vertices<=600);assert.equal(cost.draws,detail==='near'?3:2);
   const body=group.children[0],screens=group.children[1];assert.equal(screens.material.alphaTest,detail==='near'?.5:0);
   const {a,b,normal,length}=group.userData.frontFrame;
   const midpoint=offsetMetres(site.position,(a[0]+b[0])/2+(b[0]-a[0])*.30,-((a[1]+b[1])/2+(b[1]-a[1])*.30));
   assert.equal(areaInside(offsetMetres(midpoint,normal[0],-normal[1]),site.rings),false,'screen faces the actual south roadside');
   assert.ok(Math.abs(length-80.241875632)<.001,'source southern wing span');
   const bounds=new T.Box3().setFromObject(group);assert.equal(bounds.min.y,0);assert.ok(Math.abs(bounds.max.y-LANDS_FACADE.height)<.001);
   // Ray-cast both floor screen tiers; medium deliberately retains the upper screen.
   const tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length;
   const facadeLow=()=>LANDS_FACADE.screenBottom+.06;
   for(const y of detail==='near'?[2.2,6]:[facadeLow()]){
    const u=length*.33,p=new T.Vector3((a[0]+b[0])/2+tx*u+normal[0]*3,y,(a[1]+b[1])/2+tz*u+normal[1]*3);
    assert.ok(new T.Raycaster(p,new T.Vector3(-normal[0],0,-normal[1]),0,4).intersectObject(screens).length);
   }
   const vertex=screens.geometry.attributes.position;for(let i=0;i<vertex.count;i++)assert.ok(vertex.getY(i)>0&&vertex.getY(i)<8.4);
   assert.equal(body.castShadow,false);assert.equal(screens.castShadow,false);
  }finally{disposeScene(group);}
 }
});

test('shared screen has transparent openings and original bounded pixels, and disposal preserves the shared texture', () => {
 const map=landsScreenTexture(),bytes=map.image.data;assert.equal(map,landsScreenTexture());assert.equal(map.image.width,64);
 let transparent=0,opaque=0;for(let i=3;i<bytes.length;i+=4){if(bytes[i]===0)transparent++;else opaque++;}
 assert.ok(transparent>1000&&opaque>1000);assert.equal(map.userData.shared,true);
 const first=createCityLandmark(site).group;disposeScene(first);assert.equal(landsScreenTexture(),map);
});

test('collider matches the entire authored native footprint and height without introducing a false entrance or interior/roof floor', () => {
 const own=landsFrontageColliders();assert.equal(own.length,9);assert.deepEqual(own[0].rings,site.rings);
 assert.equal(own[0].height,site.height);assert.equal(own[0].noDoor,true);assert.equal(own[0].precinctWalkable,undefined);
 const wired=landmarkColliders(site.position).filter(c=>c.id===site.id||c.id.startsWith(site.id+':'));assert.deepEqual(wired,own);
 const local=site.rings[0].map(p=>areaLocal(site,p));assert.ok(local.every(p=>p.every(Number.isFinite)));
});

test('the new frontage plus existing connected civic/coastal models remains below the unchanged whole-precinct vertex gate',()=>{
 let vertices=0;for(const data of[...CIVIC_SITES,...CASTLE_SITES,site,MINISTRIES_COURTYARD,STARLETS_SOUTH,TRADE_ANNEX,...TRADE_ROW_SITES,TRADE_CARPORT,...TRADE_WEST_SITES]){const result=createCityLandmark(data);try{vertices+=modelCost(result.group).vertices;}finally{disposeScene(result.group);}}
 assert.ok(vertices<500000,'new construction must count with its adjoining precinct, not evade its existing gate');
});

test('shipped distant model preserves physical screen openings without depending on missing texture/UV data', () => {
 const manifest=JSON.parse(fs.readFileSync('public/game/assets/lods/manifest.json'));
 const entry=manifest.static[site.id];assert.ok(entry);assert.deepEqual(JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json)).sourceIds,site.sourceIds);
 assert.ok(manifest.sourceFiles['public/game/lands-frontage.js']);assert.ok(manifest.sourceFiles['public/game/lands-frontage-data.js']);
 const header=JSON.parse(fs.readFileSync('public/game/assets/lods/'+entry.json));const bin=fs.readFileSync('public/game/assets/lods/'+entry.binary);const buffer=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength);
 assert.equal(entry.draws,2);assert.ok(entry.compressedBytes<4000);assert.ok(entry.triangles<=entry.nearTriangles);
 const spec=header.meshes[1];assert.ok(spec);const mesh=new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshStandardMaterial({...spec.material,side:T.DoubleSide}));mesh.updateMatrixWorld(true);
 const {group}=createLandsFrontage(site,{detail:'medium'}),frame=group.userData.frontFrame;
 try{
  const {a,b,normal,length}=frame,tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length;
  const cast=(u,y)=>new T.Raycaster(new T.Vector3((a[0]+b[0])/2+tx*u+normal[0]*2,y,(a[1]+b[1])/2+tz*u+normal[1]*2),new T.Vector3(-normal[0],0,-normal[1]),0,3).intersectObject(mesh);
  const u=length*.33;
  assert.ok(cast(u,LANDS_FACADE.screenBottom+.06).length,'actual packed lower screen ribbon exists');
  assert.equal(cast(u,6.1).length,0,'packed screen is not an opaque filled plane');
  assert.equal(mesh.geometry.attributes.uv,undefined,'physical opening does not require texture UVs');
 }finally{disposeScene(group);disposeScene(mesh);}
});
