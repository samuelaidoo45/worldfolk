import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {auditImageryCitation,projectCachedTilePoint} from '../scripts/city/imagery-citation.mjs';
import {CIVIC_BUILDINGS,CIVIC_SITES} from '../public/game/independence-neighbourhood-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {areaInside,areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres} from '../public/game/motion.js';
import {disposeScene} from '../public/game/render-utils.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const source={SRC_DATE:20250411,SRC_DATE2:1744329600000,SRC_RES:.31,SRC_ACC:8.47,ReleaseName:'Raster Basemaps 2025.R07'};

test('imagery capture dates agree across calendar/epoch fields and stay distinct from resolution, accuracy and release labels',()=>{
 const before=structuredClone(source),r=auditImageryCitation(source,'2026-10-29');assert.deepEqual(source,before);
 assert.equal(r.capturedOn,'2025-04-11');assert.equal(r.ageDays,566);assert.equal(r.recentConfirmedCapture,false);
 assert.equal(r.sourceResolutionMetres,.31);assert.equal(r.sourceAccuracyMetres,8.47);
 assert.equal(r.publishedOn,null);assert.equal(r.uploadedOn,null);assert.equal(r.currentConditionAccepted,false);assert.equal(r.sourcePositionSurveyVerified,false);
 assert.equal(auditImageryCitation(source,'2025-05-01').recentConfirmedCapture,true);
});

test('unknown sentinel metadata never becomes a capture date from a release year or review date',()=>{
 const r=auditImageryCitation({SRC_DATE:99999,SRC_DATE2:null,SRC_RES:99999,SRC_ACC:99999,ReleaseName:'2026.R12'},'2026-10-29');
 assert.equal(r.capturedOn,null);assert.equal(r.recentConfirmedCapture,null);assert.equal(r.sourceResolutionMetres,null);assert.equal(r.sourceAccuracyMetres,null);
 assert.equal(auditImageryCitation({...source,SRC_DATE:null},'2026-10-29').capturedOn,'2025-04-11');
});

test('contradictory, future, invalid or unbounded source metadata requires a new review',()=>{
 for(const patch of [{SRC_DATE:20250230},{SRC_DATE2:1744416000000},{SRC_DATE:20270101,SRC_DATE2:null},{SRC_DATE:'20250411'},{SRC_RES:0},{SRC_ACC:-1},{SRC_DATE2:Infinity}])assert.throws(()=>auditImageryCitation({...source,...patch},'2026-10-29'));
 assert.throws(()=>auditImageryCitation(source,'2026-02-30'));assert.throws(()=>auditImageryCitation(source,'2026-10-29',0));
});

test('cached-tile projection uses its declared Web Mercator grid, not a guessed image-export extent',()=>{
 const frame={kind:'web-mercator-cached-display-tiles',level:0,tileSize:256,originTile:[0,0]};
 assert.deepEqual(projectCachedTilePoint([0,0],frame),[128,128]);
 const actual=read('docs/realism/finance-aerial-roofs.seed.json').projection,pixel=projectCachedTilePoint([-.1970847,5.54901935],actual);
 assert.ok(Math.abs(pixel[0]-249.498173438)<1e-6);assert.ok(Math.abs(pixel[1]-253.889237277)<1e-6);
 for(const f of [{...frame,level:24},{...frame,tileSize:512},{...frame,originTile:[1,0]},{...frame,kind:'guessed-linear'}])assert.throws(()=>projectCachedTilePoint([0,0],f));
 assert.throws(()=>projectCachedTilePoint([0,90],frame));
});

test('real dated roof report preserves native IDs/default heights and explicitly refuses pitch, street-gable and current acceptance',()=>{
 const r=read('docs/realism/finance-aerial-roofs.json'),seed=read('docs/realism/finance-aerial-roofs.seed.json');
 assert.equal(seed.projection.level,19);assert.deepEqual(seed.projection.originTile,[261856,254049]);assert.deepEqual(seed.projection.viewport,[512,512]);
 for(const [p,sha] of Object.entries(r.sourceSha256))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+p,import.meta.url))).digest('hex'),sha);
 assert.deepEqual(r.roofs.map(x=>x.sourceId),[1017661994,1275502160]);assert.equal(r.referencePixelsInRuntime,false);
 for(const roof of r.roofs){
  const b=CIVIC_BUILDINGS.find(b=>b.id===roof.sourceId);assert.deepEqual(roof.nativeRings,b.rings);
  assert.equal(roof.nativeGeometrySha256,seed.roofs.find(x=>x.sourceId===roof.sourceId).nativeGeometrySha256);
  assert.deepEqual(roof.nativeIdentity,{osmType:'way',osmId:roof.sourceId/2});
  assert.equal(roof.sourceBodyHeightMetres,4.5);assert.equal(roof.modelBodyHeightMetres,4.5);assert.equal(roof.modelContextTopMetres,4.6);
  assert.equal(roof.pitchUnresolved,true);assert.equal(roof.registrationSurveyVerified,false);assert.equal(roof.streetGableIdentityBound,false);assert.equal(roof.currentAppearanceVerified,false);assert.equal(roof.wholePropertyAccepted,false);
  assert.ok(roof.pixelRings.flat().every(p=>p.every((v,k)=>v>=0&&v<=seed.projection.viewport[k])));
  assert.equal(b.name,'');assert.equal(b.facadesNeutral,true);assert.equal(b.wallHeight,4.5);
 }
 assert.ok(r.citations.every(c=>c.capturedOn==='2025-04-11'&&c.ageDays===566&&c.recentConfirmedCapture===false));
 assert.equal(r.currentConditionAccepted,false);assert.equal(r.wholeBlockAccepted,false);
});

test('actual rear facade has no unsupported automatic glass/trim in near or distant construction',()=>{
 const site=CIVIC_SITES.find(s=>s.zone==='west-south'),b=CIVIC_BUILDINGS.find(b=>b.id===1275502160),ring=b.rings[0],a=ring[3],end=ring[0];
 const p=a.map((v,k)=>v+(end[k]-v)*.25),dx=(end[0]-a[0])*110800,dy=(end[1]-a[1])*111320,L=Math.hypot(dx,dy);let normal=[-dy/L,dx/L];
 if(areaInside(offsetMetres(p,...normal),b.rings))normal=normal.map(v=>-v);
 const from=offsetMetres(p,...normal),vector=q=>{const [x,z]=areaLocal(site,q);return new T.Vector3(x,1.9,z);};
 for(const detail of ['near','medium']){
  const model=createCivicNeighbourhood(site,{detail});
  try{model.group.updateMatrixWorld(true);const origin=vector(from),target=vector(p),hits=new T.Raycaster(origin,target.clone().sub(origin).normalize(),0,1.2).intersectObject(model.group,true);
   assert.ok(hits.length);assert.ok(Math.abs(hits[0].distance-origin.distanceTo(target))<.02,'nearest visible facade is the native neutral wall, not invented protruding window panes');
  }finally{disposeScene(model.group);}
 }
});
