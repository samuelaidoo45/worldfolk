import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {CIVIC_ROADS} from '../../public/game/independence-neighbourhood-map.js';
const seedPath='docs/realism/finance-road-presentation.seed.json',seed=JSON.parse(readFileSync(seedPath));
const review=JSON.parse(readFileSync(seed.mapReview));
if(seed.id!=='finance-block-road-presentation'||seed.blockId!=='osu-finance-drive-close'
 ||JSON.stringify(seed.roadIds)!=='[11691142,439346944,607815920,607865935]'
 ||JSON.stringify(seed.bounds)!=='[-0.19755,5.54865,-0.1961,5.54965]')throw Error('Unreviewed road presentation scope');
const roads=seed.roadIds.map(id=>{
 const r=CIVIC_ROADS.find(r=>r.id===id),source=review.sources.find(s=>s.nativeId==='way/'+id);
 if(!r||!source?.exactCoordinatesMatch||JSON.stringify(r.coordinates)!==JSON.stringify(source.geometry.coordinates))throw Error('Reviewed native road differs: '+id);
 if(createHash('sha256').update(readFileSync(source.activeSourcePath)).digest('hex')!==source.activeSourceSha256)throw Error('Active road source pin differs');
 return {...r,sourceSurface:source.tags.surface??null,surfaceEvidence:source.tags.surface?'map-tagged-'+source.tags.surface:'derived-baseline-unverified',
  sourceVersion:source.version,lastMapEditAt:source.lastMapEditAt,widthVerified:false,currentAppearanceVerified:false};
});
const inputs=[seedPath,seed.mapReview,'scripts/realism/build-finance-road-presentation.mjs','public/game/independence-neighbourhood-map.js',...new Set(review.sources.map(s=>s.activeSourcePath))];
const profile={...seed,roads,sourceSha256:Object.fromEntries(inputs.map(p=>[p,createHash('sha256').update(readFileSync(p)).digest('hex')])),
 currentAppearanceVerified:false,physicalAbsenceVerified:false,activeMapChanged:false};
writeFileSync('public/game/finance-road-presentation-data.js','// Generated native-road presentation scope. OSM/ODbL; suppression of unsupported extras is not proof of physical absence.\nexport const FINANCE_ROAD_PRESENTATION='+JSON.stringify(profile)+';\n');
console.log(JSON.stringify({profile:profile.id,roads:roads.length,activeMapChanged:false,currentAppearanceVerified:false}));
