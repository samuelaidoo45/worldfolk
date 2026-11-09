import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CIVIC_BUILDINGS} from '../../public/game/independence-neighbourhood-map.js';
import {auditImageryCitation,projectCachedTilePoint} from '../city/imagery-citation.mjs';
const seedFile='docs/realism/finance-aerial-roofs.seed.json',seed=JSON.parse(readFileSync(seedFile));
if(seed.id!=='finance-dated-aerial-roofs-2025'||JSON.stringify(seed.roofs.map(r=>r.sourceId))!=='[1017661994,1275502160]'||seed.source.citations.length!==2)throw Error('Unreviewed aerial selection');
if(seed.projection.kind!=='web-mercator-cached-display-tiles'||seed.projection.level!==19||seed.projection.tileSize!==256||JSON.stringify(seed.projection.originTile)!=='[261856,254049]'||JSON.stringify(seed.projection.viewport)!=='[512,512]'||seed.projection.independentGroundControlVerified!==false)throw Error('Inspected tile grid changed; new reference review required');
const expectedTiles=new Set(['261856:254049','261857:254049','261856:254050','261857:254050']);
if(!Array.isArray(seed.displayTiles)||seed.displayTiles.length!==4)throw Error('Exactly four inspected display tiles required');
for(const t of seed.displayTiles){
 const key=t.x+':'+t.y;
 if(t.z!==19||!expectedTiles.delete(key)||t.url!==seed.source.serviceUrl+'/tile/19/'+t.y+'/'+t.x||!/^([a-f0-9]{64})$/.test(t.sha256))throw Error('Unexpected display tile/source pin');
}
if(seed.source.citations.some(c=>c.MinMapLevel>19||c.MaxMapLevel<19))throw Error('Citation does not apply to inspected zoom19');
const citations=seed.source.citations.map(c=>auditImageryCitation(c,seed.reviewedOn));
if(citations.some(c=>c.capturedOn!=='2025-04-11'||c.sourceResolutionMetres!==.31||c.sourceAccuracyMetres!==8.47))throw Error('Citation changed; review images and source context before construction');
const roofs=seed.roofs.map(row=>{
 const b=CIVIC_BUILDINGS.find(b=>b.id===row.sourceId);
 if(!b||b.wallHeight!==4.5||(b.sourceWallHeight??b.wallHeight)!==row.sourceWallHeight||!b.facadesNeutral||b.roofColor!==row.colour||b.roof!=='flat'||b.roofRise!==0||!b.preparedRoof)throw Error('Source/model/context contract changed: '+row.sourceId);
 if(createHash('sha256').update(JSON.stringify(b.rings)).digest('hex')!==row.nativeGeometrySha256)throw Error('Native geometry differs from inspected reference scope');
 const pixels=b.rings.map(r=>r.map(p=>projectCachedTilePoint(p,seed.projection)));
 if(pixels.flat().some(p=>p.some((v,k)=>v<0||v>seed.projection.viewport[k])))throw Error('Selected native roof outside inspected display tiles');
 return {...row,nativeIdentity:{osmType:'way',osmId:row.sourceId/2},nativeRings:b.rings,nativeGeometrySha256:createHash('sha256').update(JSON.stringify(b.rings)).digest('hex'),pixelRings:pixels,
  sourceBodyHeightMetres:4.5,modelBodyHeightMetres:4.5,modelContextTopMetres:4.6,
  tileGeoreferencingOnly:true,pitchUnresolved:true,registrationSurveyVerified:false,streetGableIdentityBound:false,currentAppearanceVerified:false,wholePropertyAccepted:false};
});
const inputs=[seedFile,'scripts/city/imagery-citation.mjs','scripts/realism/build-finance-aerial-roofs.mjs','public/game/independence-neighbourhood-map.js','docs/realism/osu-civic-roadside-survey.json'];
const report={schemaVersion:1,id:seed.id,reviewedOn:seed.reviewedOn,citations,source:seed.source,displayTiles:seed.displayTiles,projection:seed.projection,roofs,limits:seed.limits,
 sourceSha256:Object.fromEntries(inputs.map(p=>[p,createHash('sha256').update(readFileSync(p)).digest('hex')])),
 referencePixelsInRuntime:false,currentConditionAccepted:false,wholeBlockAccepted:false};
writeFileSync('docs/realism/finance-aerial-roofs.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({roofs:roofs.length,capture:citations[0].capturedOn,ageDays:citations[0].ageDays,recent:citations[0].recentConfirmedCapture,currentConditionAccepted:false}));
