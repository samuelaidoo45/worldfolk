import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {auditImageryCitation,projectCachedTilePoint} from '../city/imagery-citation.mjs';
import {captureDimensions} from '../city/panorama-ground.mjs';
import {fitPanoramaControl} from '../city/panorama-sightlines.mjs';
import {distanceMetres} from '../../public/game/motion.js';
const root=new URL('../../',import.meta.url),inputs={};
async function pinned(file,expected){const bytes=await readFile(new URL(file,root)),sha=createHash('sha256').update(bytes).digest('hex');if(expected)assert.equal(sha,expected,file);inputs[file]=sha;return bytes;}
const sourceFile='docs/realism/valco-low-shops-source.json',source=JSON.parse(await pinned(sourceFile));
for(const camera of source.captures){const size=captureDimensions(await pinned(camera.file,camera.sha256));assert.deepEqual([size.width,size.height],camera.viewport);assert.equal(camera.captureMonth,'2024-08');assert.equal(camera.publicationDate,null);assert.equal(camera.uploadDate,null);}
const nativeSets=await Promise.all([source.nativeFile,source.candidateFile].map(async file=>JSON.parse(gunzipSync(await pinned(file))).features));
const subjects=[];
for(const id of [source.sourceId,...source.mappedClusterIds]){const rows=nativeSets.map(set=>set.filter(b=>b.id===id));assert.ok(rows.every(r=>r.length===1));assert.deepEqual(rows[0][0].geometry,rows[1][0].geometry);subjects.push({id,nativeWayId:rows[1][0].properties.osm_id,rings:rows[0][0].geometry.coordinates,renderedAsIndependentReplica:id===source.sourceId});}
assert.equal(subjects[0].nativeWayId,source.nativeWayId);
assert.equal(nativeSets[1].find(b=>b.id===source.sourceId).properties.height_source,source.kiosk.heightSource);
assert.equal(nativeSets[0].find(b=>b.id===source.sourceId).properties.height,source.kiosk.sourceHeightMetres);
for(const tile of source.overhead.tiles){const size=captureDimensions(await pinned(tile.file,tile.sha256));assert.deepEqual([size.width,size.height],[256,256]);}
const imagery=source.overhead.subjects.map(subject=>({id:subject.id,url:subject.url,...auditImageryCitation(subject.attributes[0],source.reviewed)}));
assert.ok(imagery.every(row=>row.capturedOn==='2025-04-11'&&!row.recentConfirmedCapture));
const cameras=source.kioskCentrePicks.map(([id])=>source.captures.find(c=>c.id===id));
const centreFit=fitPanoramaControl(cameras,source.kioskCentrePicks.map(([,x])=>x));
const rings=subjects[0].rings,centre=rings[0].slice(0,-1).reduce((p,q)=>p.map((v,k)=>v+q[k]/(rings[0].length-1)),[0,0]);
const centreOffsetMetres=distanceMetres(centreFit.position,centre);assert.ok(centreOffsetMetres<2);
const data={sourceId:source.sourceId,nativeWayId:source.nativeWayId,rings,...source.kiosk,currentAppearanceAccepted:false,wholePropertyAccepted:false,publicAdmissionGranted:false};
const review={sourceFile,reviewed:source.reviewed,inputs,subjects,imagery,centreFit,centreOffsetMetres,nativePixels:subjects.map(s=>({id:s.id,rings:s.rings.map(r=>r.map(p=>projectCachedTilePoint(p,source.overhead.frame)))})),clusterReview:source.clusterReview,currentAppearanceAccepted:false,wholePropertyAccepted:false,publicAdmissionGranted:false,geometryScope:'Retained native container solid with original procedural panels, lettering and selected historical finishes. Native height4.5m retained as source metadata; model and shared collider height2.75m are photo estimates. Rotation remains estimated.',gaps:source.gaps};
await writeFile(new URL('public/game/valco-north-shops-data.js',root),'// August 2024 reference estimate on the original native solid.\nexport const VALCO_NORTH_SHOP = '+JSON.stringify(data)+';\n');
await writeFile(new URL('docs/realism/valco-low-shops-review.json',root),JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify({sourceId:source.sourceId,centreOffsetMetres,heldNativeIds:source.mappedClusterIds}));
