import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as T from '../public/game/three.module.js';
import {VALCO_NORTH_SHOP as shop} from '../public/game/valco-north-shops-data.js';
import {VALCO_YELLOW_FRONTAGE as finish} from '../public/game/valco-yellow-frontage-data.js';
import {CIVIC_SITES,CIVIC_BUILDINGS,civicColliders,civicLocal} from '../public/game/independence-neighbourhood-data.js';
import {createCityLandmark} from '../public/game/city-landmarks.js';
import {disposeScene} from '../public/game/render-utils.js';
import {offsetMetres} from '../public/game/motion.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
const json=file=>JSON.parse(fs.readFileSync(file));
const site=CIVIC_SITES.find(s=>s.zone==='west-north');
function checkFace(group,face,height,colour){
 const a=shop.rings[0][face],b=shop.rings[0][face+1],mid=a.map((v,k)=>(v+b[k])/2);
 const dx=(b[0]-a[0])*Math.cos(a[1]*Math.PI/180),dy=b[1]-a[1],len=Math.hypot(dx,dy),normal=[-dy/len,dx/len];
 const from=offsetMetres(mid,normal[0]*.7,normal[1]*.7),[x,z]=civicLocal(site,from);
 const hit=new T.Raycaster(new T.Vector3(x,height,z),new T.Vector3(-normal[0],0,normal[1]),0,1).intersectObject(group,true)[0];
 assert.ok(hit,'face '+face+' height '+height);assert.ok(Math.abs(hit.distance-.685)<.025,'finish remains on native solid');
 const actual=new T.Color().fromBufferAttribute(hit.object.geometry.attributes.color,hit.face.a),expected=new T.Color(colour);
 for(const key of ['r','g','b'])assert.ok(Math.abs(actual[key]-expected[key])<1e-5,'observed face colour '+colour);
}
test('phone shop keeps its single native ownership, estimated height and closed access',()=>{
 const building=CIVIC_BUILDINGS.find(b=>b.id===shop.sourceId);
 const prior=CIVIC_BUILDINGS.find(b=>b.id===1762890726);
 assert.match(prior.identityStatus,/attribution-held/);assert.equal(prior.wallHeight,2.75);
 assert.equal(building.zone,'west-north');assert.deepEqual(building.rings,shop.rings);assert.equal(building.wallHeight,shop.wallHeightEstimated);assert.equal(building.sourceWallHeight,shop.sourceHeightMetres);
 const solids=CIVIC_SITES.flatMap(s=>civicColliders(s)).filter(s=>s.id==='civic:'+shop.sourceId);
 assert.equal(solids.length,1);assert.deepEqual(solids[0].rings,shop.rings);assert.equal(shop.publicAdmissionGranted,false);
 const review=json('docs/realism/valco-low-shops-review.json');
 assert.deepEqual(review.subjects.filter(s=>!s.renderedAsIndependentReplica).map(s=>s.id),[1762890730,1762890728,1762890724,1762890726]);
 assert.ok(review.centreOffsetMetres<2);assert.equal(review.centreFit.absoluteAccuracyMetres,null);
 assert.equal(review.wholePropertyAccepted,false);assert.equal(review.currentAppearanceAccepted,false);
});
test('later historical evidence supersedes yellow paint without certifying 2026 or four separate houses',()=>{
 const source=json('docs/realism/valco-low-shops-source.json'),review=json('docs/realism/valco-low-shops-review.json');
 for(const [file,expected] of Object.entries(review.inputs))assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),expected,file);
 assert.ok(source.captures.every(c=>c.captureMonth==='2024-08'&&c.publicationDate===null&&c.uploadDate===null));
 assert.ok(review.imagery.every(i=>i.capturedOn==='2025-04-11'&&!i.recentConfirmedCapture));
 assert.equal(finish.finishCaptureMonth,'2024-08');assert.equal(finish.wallColour,'#ecebe3');assert.equal(finish.currentAppearanceAccepted,false);
 const manifest=json('public/game/assets/lods/manifest.json');
 for(const file of ['valco-north-shops','valco-north-shops-data'])assert.equal(manifest.sourceFiles['public/game/'+file+'.js'],createHash('sha256').update(fs.readFileSync('public/game/'+file+'.js')).digest('hex'));
});
test('near and shipped phone shop retain dark display, pale side sign and native roof envelope',()=>{
 const near=createCityLandmark(site),header=json('public/game/assets/lods/'+site.id+'.json'),bytes=fs.readFileSync('public/game/assets/lods/'+site.id+'.bin'),packed=new T.Group();
 const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 for(const item of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(item.geometry,buffer),new T.MeshBasicMaterial({side:item.material.side})));
 try{for(const group of [near.group,packed]){
  group.updateMatrixWorld(true);checkFace(group,shop.northFace,2.1,'#182323');checkFace(group,shop.westFace,2.1,'#ebeae2');
  const centre=shop.rings[0].slice(0,-1).reduce((p,q)=>p.map((v,k)=>v+q[k]/4),[0,0]),[x,z]=civicLocal(site,centre);
  const hit=new T.Raycaster(new T.Vector3(x,6,z),new T.Vector3(0,-1,0),0,4.5).intersectObject(group,true)[0];assert.ok(hit);assert.ok(Math.abs(hit.point.y-shop.wallHeightEstimated)<.001);
 }}finally{disposeScene(near.group);disposeScene(packed);}
});
