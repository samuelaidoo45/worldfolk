import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {registerPlanFrame,planPixelPosition} from '../city/plan-road-review.mjs';
import {auditCaptureFrame} from '../city/panorama-ground.mjs';
import {distanceMetres,projectOnSegment} from '../../public/game/motion.js';
import {baseLocalRoadSection as localRoadSection} from '../../public/game/local-road-section.js';
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const on=(a,b,p)=>Math.abs(cross(a,b,p))<1e-9&&p.every((v,k)=>v>=Math.min(a[k],b[k])-1e-9&&v<=Math.max(a[k],b[k])+1e-9);
const intersects=(a,b,c,d)=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
export function reviewMedianOutline(source,nativeWays){
 const fail=m=>{throw Error('Median plan outline: '+m);};
 if(source.runtimeActivationAllowed||source.currentAppearanceAccepted||source.physicalMedianConstructed||source.nativeOwnershipAssigned||source.wholeMedianTraced||source.groundHeights!==null||source.loweredCrossingProfile!==null)fail('horizontal review cannot activate geometry or assign a ground profile');
 if([source.captureDate,source.captureMonth,source.publicationDate,source.uploadDate].some(v=>v!==null))fail('undated imagery must retain separate unknown dates');
 const frame=registerPlanFrame({imageSize:source.viewport,controls:source.controls,maximumResidualMetres:source.maximumResidualMetres}),pixels=source.capAndFlankPixels,n=pixels?.length;
 if(!Array.isArray(pixels)||n<6||n>128||!Number.isInteger(source.workLimitEdgeIndex)||source.workLimitEdgeIndex<0||source.workLimitEdgeIndex>=n||!source.workLimitMeaning||!Number.isFinite(source.pixelSelectionUncertainty)||source.pixelSelectionUncertainty<=0||source.pixelSelectionUncertainty>10)fail('bounded section and explicit artificial cut required');
 const positions=pixels.map(p=>planPixelPosition(frame,p));
 for(let i=0;i<n;i++){
  if(distanceMetres(positions[i],positions[(i+1)%n])<.05)fail('duplicate or degenerate edge');
  for(let j=i+1;j<n;j++)if(j!==i+1&&!(i===0&&j===n-1)&&intersects(pixels[i],pixels[(i+1)%n],pixels[j],pixels[(j+1)%n]))fail('self-intersecting outline');
 }
 const origin=positions[0],sx=111320*Math.cos(origin[1]*Math.PI/180),metric=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*111320],local=positions.map(metric),area=Math.abs(local.reduce((sum,p,i)=>{const q=local[(i+1)%n];return sum+p[0]*q[1]-q[0]*p[1];},0)/2);
 if(area<1||area>150)fail('cap section outside bounded area');
 const roads=source.nativeRoadContextIds.map(id=>{const way=nativeWays.find(w=>w.osmId===id);if(!way||!Array.isArray(way.coordinates)||way.coordinates.length<2)fail('complete native context missing');return way;});
 const edges=positions.map((a,i)=>({from:a,to:positions[(i+1)%n],kind:i===source.workLimitEdgeIndex?'artificial-review-cut':'selected-physical-edge-estimate'}));
 // Conservative sampled conflict diagnostic, not exact polygon clipping or a
 // substitute for vehicle swept-volume clearance. Never changes a road width.
 const samples=edges.flatMap(e=>{const count=Math.max(1,Math.ceil(distanceMetres(e.from,e.to)/.25));return Array.from({length:count},(_,i)=>e.from.map((v,k)=>v+(e.to[k]-v)*i/count));});
 const conflicts=roads.map(way=>{let minimumMargin=Infinity,count=0;for(const sample of samples){let nearest=null;for(let i=1;i<way.coordinates.length;i++){const q=projectOnSegment(sample,way.coordinates[i-1],way.coordinates[i]);if(!nearest||q.distance<nearest.distance)nearest=q;}const section=localRoadSection(way.osmId,sample),width=section?.width??11;
 // For the asymmetric local profile use its actual shifted centre for margin.
 let distance=nearest.distance;if(section){const sign=cross(metric(way.coordinates[0]),metric(way.coordinates[1]),metric(sample))<0?1:-1;distance=Math.abs(sign*nearest.distance-section.offset);}
 const margin=distance-width/2;minimumMargin=Math.min(minimumMargin,margin);if(margin<0)count++;}return{roadId:way.osmId,nativeVertices:way.coordinates.length,minimumSampledMarginMetres:minimumMargin,overlappingBoundarySamples:count,defaultWidthMetres:11,sampledOnly:true};});
 return{status:'horizontal-cap-section-estimate-ground-and-road-alignment-open',registration:frame,positions:[...positions,positions[0]],edges,areaSquareMetres:area,selectionAllowanceMetres:source.pixelSelectionUncertainty*frame.maximumMetresPerPixel,selectionAllowanceExcludesGeoreferencingAndIdentity:true,artificialReviewCuts:1,wholeMedianTraced:false,sourceRoadGeometryChanged:false,roadWidthsChanged:false,roadEnvelopeReview:conflicts,physicalMedianConstructed:false,groundHeights:null,loweredCrossingProfile:null,nativeOwnershipAssigned:false,currentAppearanceAccepted:false,runtimeActivationAllowed:false};
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 const file='docs/realism/liberia-median-outline-source.json',source=JSON.parse(fs.readFileSync(file)),sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex'),inputs=[file,'scripts/realism/build-liberia-median-outline.mjs','scripts/city/plan-road-review.mjs','scripts/city/panorama-ground.mjs','public/game/motion.js','public/game/local-road-section.js','public/game/liberia-road-section-data.js',source.nativeSource,source.streetContext,source.imageFile,...source.controls.map(c=>c.imageFile)];
 if(sha(source.nativeSource)!==source.nativeSourceSha256||sha(source.streetContext)!==source.streetContextSha256)throw Error('Median context pin changed');
 for(const frame of[{imageFile:source.imageFile,imageSha256:source.imageSha256},...source.controls]){if(sha(frame.imageFile)!==frame.imageSha256)throw Error('Median plan capture changed');auditCaptureFrame(source,fs.readFileSync(frame.imageFile));}
 const report=reviewMedianOutline(source,JSON.parse(fs.readFileSync(source.nativeSource)).ways);fs.writeFileSync('docs/realism/liberia-median-outline-review.json',JSON.stringify({schemaVersion:1,reviewed:source.reviewed,...report,inputSha256:Object.fromEntries(inputs.map(p=>[p,sha(p)]))},null,2)+'\n');console.log(JSON.stringify({area:report.areaSquareMetres,withheldResidual:report.registration.maxWithheldResidualMetres,conflicts:report.roadEnvelopeReview,runtimeActivationAllowed:false}));
}
