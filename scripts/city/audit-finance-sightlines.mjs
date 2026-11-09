import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {auditPhotoRayConsistency} from './photo-ray-consistency.mjs';
import {auditStreetSightline} from './street-sightline.mjs';
const read=p=>JSON.parse(fs.readFileSync(p));
const seedFile='docs/realism/finance-street-sightlines.seed.json',seed=read(seedFile),nativeFile='tests/fixtures/independence-neighbourhood-context.json',native=read(nativeFile);
if(seed.identityEncoding!=='legacy-osmium-area'||seed.reviewedOn!=='2026-10-29')throw Error('Explicit dated native identity required');
const heightNotes=new Map(seed.heightOverrides.map(x=>[x.id,x]));
const features=native.buildings.map(f=>({id:f.id,rings:f.geometry.coordinates,base:f.properties.min_height||0,top:heightNotes.get(f.id)?.top??f.properties.height,heightBasis:heightNotes.get(f.id)?.basis??'retained map/default height; not surveyed'}));
const reports=[];
for(const camera of seed.cameras)for(const id of seed.targetIds){
 const f=features.find(f=>f.id===id);if(!f)throw Error('Missing source target');
 const ring=f.rings[0].slice(0,-1),centre=[0,1].map(k=>ring.reduce((n,p)=>n+p[k]/ring.length,0));
 // Interior witnesses at the centre and close to each corner; no touching-edge
 // ambiguity is used as evidence of a visible opening.
 const samples=[centre,...ring.map(p=>p.map((v,k)=>centre[k]+(v-centre[k])*.8))];
 for(const [index,position] of samples.entries())for(const height of seed.sampleHeights){
  const report=auditStreetSightline({camera,target:id,position,height,features});reports.push({cameraId:camera.id,sampleIndex:index,...report});
 }
}
const correspondenceSeedFile='docs/realism/finance-photo-correspondence.seed.json';
const photoSeed=read(correspondenceSeedFile),candidates=photoSeed.targetIds.flatMap(nativeId=>{
 const rings=features.find(f=>f.id===nativeId).rings,ring=rings[0].slice(0,-1);
 const point=(id,position)=>({id:nativeId+':'+id,nativeId,position});
 return [point('centre',ring[0].map((_,k)=>ring.reduce((n,p)=>n+p[k],0)/ring.length)),
 ...ring.flatMap((p,i)=>[point('corner'+i,[...p]),point('edge'+i,p.map((v,k)=>(v+ring[(i+1)%ring.length][k])/2))])];
});
const photoCorrespondence={...auditPhotoRayConsistency({views:photoSeed.views,candidates,fit:photoSeed.fit}),
 reviewedOn:photoSeed.reviewedOn,observedFeature:photoSeed.observedFeature,views:photoSeed.views,assumptions:photoSeed.assumptions};
const inputs=[seedFile,nativeFile,correspondenceSeedFile,'scripts/city/photo-ray-consistency.mjs','scripts/city/street-sightline.mjs','scripts/city/audit-finance-sightlines.mjs'];
const result={schemaVersion:1,status:'native-occlusion-diagnostic-not-appearance-binding',reviewedOn:seed.reviewedOn,cameras:seed.cameras,
 photoCorrespondence,
 sourceSha256:Object.fromEntries(inputs.map(p=>[p,createHash('sha256').update(fs.readFileSync(p)).digest('hex')])),reports,
 summary:seed.targetIds.map(id=>({id,rays:reports.filter(r=>r.targetId===id).length,blockedUnderAssumptions:reports.filter(r=>r.targetId===id&&r.blockers.length).length,foregroundIds:[...new Set(reports.filter(r=>r.targetId===id).flatMap(r=>r.foreground.map(f=>f.id)))].sort((a,b)=>a-b),appearanceBound:false})),wholeBlockAccepted:false};
fs.writeFileSync('docs/realism/finance-street-sightlines.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result.summary));
