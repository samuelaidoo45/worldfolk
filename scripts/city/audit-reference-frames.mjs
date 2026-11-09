import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {auditReferenceFrame,referenceFrameSvg,legacyAreaIdentity} from './reference-frame.mjs';
import {withProductionLease,atomicJson} from './block-runner.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const args=process.argv.slice(2),allowed=new Set(['--survey','--references','--native','--targets','--output','--review','--identity-encoding']);
const options={};
for(let i=0;i<args.length;i+=2){if(!allowed.has(args[i])||!args[i+1]||options[args[i]])throw Error('Use --survey FILE --references FILE --native FILE --targets ID,ID --output .cache/DIRECTORY');options[args[i]]=args[i+1];}
for(const key of [...allowed].filter(k=>k!=='--review'))if(!options[key])throw Error('Missing '+key);
const local=value=>{const resolved=path.resolve(root,value),relative=path.relative(root,resolved);if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('Paths must remain inside the project');return resolved;};
const output=local(options['--output']);if(!path.relative(path.join(root,'.cache'),output)||path.relative(path.join(root,'.cache'),output).startsWith('..'))throw Error('Diagnostics must use an ignored .cache subdirectory');
if(options['--identity-encoding']!=='legacy-osmium-area')throw Error('Explicit --identity-encoding legacy-osmium-area is required; raw OSM way/node IDs are not accepted');
const ids=options['--targets'].split(',').map(Number);if(!ids.length||ids.some(id=>!Number.isSafeInteger(id)||id<=0)||new Set(ids).size!==ids.length)throw Error('Invalid target IDs');
const files=[options['--survey'],options['--references'],options['--native'],'scripts/city/reference-frame.mjs','scripts/city/audit-reference-frames.mjs',...(options['--review']?[options['--review']]:[])];
await withProductionLease(root,'reference-frame-diagnostic',async()=>{
 const [survey,registry,native]=await Promise.all(files.slice(0,3).map(async f=>JSON.parse(await fs.readFile(local(f),'utf8'))));
 const frames=survey.referenceFrames??survey.financeCloseRearRoofContext?.sourceFrames;
 if(!Array.isArray(frames)||!frames.length)throw Error('Survey has no explicit source frame controls');
 const targets=ids.map(id=>{const f=native.buildings.find(f=>f.id===id);if(!f)throw Error('Unknown native target '+id);return{id,rings:f.geometry.coordinates,nativeIdentity:legacyAreaIdentity(id)};});
 const sourceSha256=Object.fromEntries(await Promise.all(files.map(async f=>[f,createHash('sha256').update(await fs.readFile(local(f))).digest('hex')])));
 const reviews=options['--review']?JSON.parse(await fs.readFile(local(options['--review']),'utf8')):null;
 if(reviews){const ids=new Set();if(!Array.isArray(reviews.frames)||reviews.frames.length>64)throw Error('Invalid source review frames');for(const review of reviews.frames){if(ids.has(review.referenceId)||!frames.some(f=>f.id===review.referenceId))throw Error('Duplicate or unknown review frame');ids.add(review.referenceId);}}
 const reports=frames.map(f=>auditReferenceFrame({frame:{...f,reviewExclusions:reviews?.frames?.find(r=>r.referenceId===f.id)?.reviewExclusions??[],projection:f.projection??'north-up-local-linear',alignmentUncertaintyPixels:f.alignmentUncertaintyPixels??8},reference:registry.references.find(r=>r.id===f.id),targets,reviewedOn:registry.as_of}));
 await fs.mkdir(output,{recursive:true});
 for(const report of reports)await fs.writeFile(path.join(output,report.reference.id+'.svg'),referenceFrameSvg(report));
 const result={schemaVersion:1,status:'prepared-source-targeting-only',identityEncoding:'legacy-osmium-area',sourceSha256,reports,wholeBlockAccepted:false};
 await atomicJson(root,path.relative(root,path.join(output,'report.json')),result);
 console.log(JSON.stringify({output:path.relative(root,output),targets:ids,frames:reports.map(r=>({id:r.reference.id,targets:r.targets.map(t=>({id:t.publishedSourceId,status:t.status,pixelBounds:t.pixelBounds,inFrameFraction:t.inFrameFraction}))})),wholeBlockAccepted:false},null,2));
});
