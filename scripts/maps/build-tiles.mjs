import {gunzipSync} from 'node:zlib';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {parseArgs,isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import geojsonvt from 'geojson-vt';
import vtpbf from 'vt-pbf';
import {readRoadGraph} from '../../public/game/osm-routing.js';

const root=fileURLToPath(new URL('../../',import.meta.url));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
async function hashFile(file){const hash=createHash('sha256');for await(const bytes of createReadStream(file))hash.update(bytes);return hash.digest('hex');}
const exists=async file=>{try{await fs.lstat(file);return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}};
const integer=(value,min,max,name)=>{const n=Number(value);if(!Number.isInteger(n)||n<min||n>max)throw Error(`Invalid ${name}`);return n;};
const tile=(lng,lat,z)=>{const n=2**z;return [Math.min(n-1,Math.max(0,Math.floor((lng+180)/360*n))),Math.min(n-1,Math.max(0,Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n)))];};
export function tileRanges(bounds,minzoom,maxzoom){
  if(!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite)||bounds[0]>=bounds[2]||bounds[1]>=bounds[3]||bounds[0]<-180||bounds[2]>180||bounds[1]<-85||bounds[3]>85)throw Error('Invalid display bounds');
  const ranges=[];
  for(let z=minzoom;z<=maxzoom;z++){
    const [x0,y1]=tile(bounds[0],bounds[1],z),[x1,y0]=tile(bounds[2],bounds[3],z);
    ranges.push({z,x0,x1,y0,y1,count:(x1-x0+1)*(y1-y0+1)});
  }
  return ranges;
}
function command(binary,args){const result=spawnSync(binary,args,{cwd:root,encoding:'utf8',timeout:600000,maxBuffer:1024*1024});if(result.error)throw result.error;if(result.status!==0)throw Error(result.stderr||result.stdout||`Map helper exited ${result.status}`);if(result.stdout)process.stdout.write(result.stdout);}

export async function buildMapBundle({input,out,sourcePin,minzoom=10,maxzoom=15,maxTiles=12000,maxAssetBytes=20*1024*1024,batchFeatures=10000,python='python3'}){
  if(!input||!out||!sourcePin)throw Error('Explicit input, new output directory and source pin are required');
  input=path.resolve(input);out=path.resolve(out);
  if(await exists(out))throw Error('Refusing to overwrite an existing immutable map directory');
  if(out===input||input.startsWith(out+path.sep))throw Error('Output cannot contain the source candidate');
  minzoom=integer(minzoom,0,15,'minzoom');maxzoom=integer(maxzoom,minzoom,15,'maxzoom');maxTiles=integer(maxTiles,1,100000,'maxTiles');maxAssetBytes=integer(maxAssetBytes,1024,100*1024*1024,'maxAssetBytes');batchFeatures=integer(batchFeatures,1,10000,'batchFeatures');
  const metadata=JSON.parse(await fs.readFile(path.join(input,'source.json'),'utf8')),pin=JSON.parse(await fs.readFile(sourcePin,'utf8'));
  if(!/^[a-f0-9]{64}$/.test(metadata.sha256)||metadata.sha256!==pin.sha256||!metadata.source||metadata.source!==pin.url||/latest/i.test(metadata.source))throw Error('Candidate must match an exact pinned source URL and SHA-256');
  const bounds=metadata.displayBounds;
  const ranges=tileRanges(bounds,minzoom,maxzoom),tileCount=ranges.reduce((n,r)=>n+r.count,0);
  if(tileCount>maxTiles)throw Error(`Tile budget exceeded before writing: ${tileCount} > ${maxTiles}`);
  const inputHashes={};for(const name of ['layers.json','graph.json','places.json','source.json'])inputHashes[name]=await hashFile(path.join(input,name));
  await fs.mkdir(path.dirname(out),{recursive:true});
  // Cooperative builders use an exclusive lock; no default points at accra-v1.
  // Only a fully prepared sibling directory is renamed into the final prefix.
  const lockPath=out+'.lock',lock=await fs.open(lockPath,'wx');
  let stage,published=false;
  try{
    if(await exists(out))throw Error('Output appeared while acquiring the immutable map lock');
    await lock.writeFile(JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()})+'\n');
    stage=await fs.mkdtemp(path.join(path.dirname(out),'.'+path.basename(out)+'.staging-'));
    const integrity={};
    async function asset(name,bytes){if(bytes.length>maxAssetBytes)throw Error(`Asset exceeds configured byte budget: ${name}`);const file=path.join(stage,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,bytes);integrity[name]={bytes:bytes.length,sha256:digest(bytes)};}
    command(python,[path.join(root,'scripts/maps/archive-layers.py'),path.join(input,'layers.json'),stage]);
    const sourceIndex=JSON.parse(await fs.readFile(path.join(stage,'.source-index.json'),'utf8'));
    if(metadata.accountingCounts&&!isDeepStrictEqual(metadata.accountingCounts,sourceIndex.accountingCounts))throw Error('Source accounting counts do not match archived features');
    const downloads=sourceIndex.archives.map(row=>row.file),fragmentRoot=path.join(stage,'.tile-fragments'),directories=new Set();
    for(const archive of sourceIndex.archives){
      const packed=await fs.readFile(path.join(stage,archive.file));
      if(packed.length>maxAssetBytes)throw Error('Asset exceeds configured byte budget: '+archive.file);
      integrity[archive.file]={bytes:packed.length,sha256:digest(packed)};
      const features=JSON.parse(gunzipSync(packed)).features;
      for(let start=0;start<features.length;start+=batchFeatures){
        const index=geojsonvt({type:'FeatureCollection',features:features.slice(start,start+batchFeatures)},{maxZoom:maxzoom,indexMaxZoom:Math.min(12,maxzoom),tolerance:1,extent:8192,buffer:128});
        for(const r of ranges){
          if(r.z<14&&['building','poi'].includes(archive.layer)||r.z<12&&archive.layer==='road')continue;
          for(let x=r.x0;x<=r.x1;x++)for(let y=r.y0;y<=r.y1;y++){
            const value=index.getTile(r.z,x,y);if(!value?.features.length)continue;
            const dir=path.join(fragmentRoot,String(r.z),String(x));
            if(!directories.has(dir)){await fs.mkdir(dir,{recursive:true});directories.add(dir);}
            await fs.appendFile(path.join(dir,y+'.jsonl'),JSON.stringify({layer:archive.layer,features:value.features})+'\n');
          }
        }
      }
      console.log('Tiled source archive:',archive.file);
    }
    let count=0,tileBytes=0,maxFragmentBytes=0;
    for(const r of ranges){
      for(let x=r.x0;x<=r.x1;x++)for(let y=r.y0;y<=r.y1;y++){
        const data={},fragment=path.join(fragmentRoot,String(r.z),String(x),y+'.jsonl');
        if(await exists(fragment)){
          const size=(await fs.stat(fragment)).size;maxFragmentBytes=Math.max(maxFragmentBytes,size);
          if(size>maxAssetBytes*8)throw Error('Tile fragment memory budget exceeded');
          for(const line of (await fs.readFile(fragment,'utf8')).trimEnd().split('\n')){
            const part=JSON.parse(line);data[part.layer]??={features:[]};
            for(const feature of part.features)data[part.layer].features.push(feature);
          }
        }
        const bytes=vtpbf.fromGeojsonVt(data,{extent:8192,version:2});await asset(`${r.z}/${x}/${y}.pbf`,bytes);count++;tileBytes+=bytes.length;
      }
      console.log(`Zoom ${r.z}: ${count} tiles, ${(tileBytes/1e6).toFixed(1)} MB`);
    }
    await fs.rm(fragmentRoot,{recursive:true,force:true});await fs.rm(path.join(stage,'.source-index.json'));
    await asset('downloads.json',Buffer.from(JSON.stringify(downloads)+'\n'));
    await asset('places.json',await fs.readFile(path.join(input,'places.json')));
    await asset('source.json',await fs.readFile(path.join(input,'source.json')));
    // Compaction mutates only this private copy; the source graph/provenance is
    // retained for the native-edge audit. Only the packed runtime graph ships.
    await fs.copyFile(path.join(input,'graph.json'),path.join(stage,'graph.json'));
    command(python,[path.join(root,'scripts/maps/compact-graph.py'),path.join(stage,'graph.json')]);
    const compactedSha256=await hashFile(path.join(stage,'graph.json'));
    command(process.execPath,[path.join(root,'scripts/maps/pack-graph.mjs'),stage]);
    command(process.execPath,[path.join(root,'scripts/maps/build-street-search.mjs'),stage]);
    await fs.rm(path.join(stage,'graph.json'));
    for(const name of ['graph.bin','streets.json'])await asset(name,await fs.readFile(path.join(stage,name)));
    const bytes=await fs.readFile(path.join(stage,'graph.bin')),graph=readRoadGraph(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
    for(const [name,hash] of Object.entries(inputHashes))if(await hashFile(path.join(input,name))!==hash)throw Error('Source changed during build: '+name);
    const recipeFiles=['scripts/maps/build-tiles.mjs','scripts/maps/archive-layers.py','scripts/city/json_layers.py','scripts/maps/compact-graph.py','scripts/maps/pack-graph.mjs','scripts/maps/build-street-search.mjs'],recipeSha256={};
    for(const file of recipeFiles)recipeSha256[file]=await hashFile(path.join(root,file));
    const inventory=Buffer.from(JSON.stringify(integrity,null,2)+'\n');await fs.writeFile(path.join(stage,'integrity.json'),inventory);
    const manifest={version:2,status:'prepared-not-activated',mapActivationAccepted:false,bundleId:path.basename(out),source:metadata.source,sourceSha256:metadata.sha256,sourceDataThrough:pin.providerDataThrough||null,bounds,regionBounds:metadata.regionBounds,coverageBounds:metadata.coverageBounds||metadata.regionBounds,legacySupport:metadata.legacySupport||null,accountingCounts:metadata.accountingCounts||null,graphBounds:graph.bounds,minzoom,maxzoom,tiles:count,bytes:tileBytes,layers:sourceIndex.layers,batchFeatureLimit:batchFeatures,maxFragmentBytes,sourceDecoderPeakBufferCharacters:sourceIndex.decoderPeakBufferCharacters,graph:{nodes:graph.nodeData.length/2,edges:graph.edgeData.length/6,restrictions:graph.restrictions.length,compactedSha256},inputSha256:inputHashes,recipeSha256,integrity:{file:'integrity.json',sha256:digest(inventory),files:Object.keys(integrity).length},attribution:'© OpenStreetMap contributors · ODbL 1.0',generatedAt:new Date().toISOString(),maxRssBytes:process.resourceUsage().maxRSS*1024,note:'Generated source bundle; geographic/reference, ownership migration, saved-life, full gameplay and device acceptance remain separate gates. Active URLs and map configuration are unchanged.'};
    await fs.writeFile(path.join(stage,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
    if(await exists(out))throw Error('Refusing to replace an output created during this build');
    await fs.rename(stage,out);published=true;return manifest;
  }finally{
    if(stage&&!published)await fs.rm(stage,{recursive:true,force:true});
    await lock.close();await fs.unlink(lockPath);
  }
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{input:{type:'string'},out:{type:'string'},'source-pin':{type:'string'},minzoom:{type:'string'},maxzoom:{type:'string'},'max-tiles':{type:'string'},'max-asset-bytes':{type:'string'},'batch-features':{type:'string'},python:{type:'string'}}});
  const manifest=await buildMapBundle({input:values.input,out:values.out,sourcePin:values['source-pin'],minzoom:values.minzoom??10,maxzoom:values.maxzoom??15,maxTiles:values['max-tiles']??12000,maxAssetBytes:values['max-asset-bytes']??20*1024*1024,batchFeatures:values['batch-features']??10000,python:values.python??'python3'});
  console.log(JSON.stringify({bundle:manifest.bundleId,tiles:manifest.tiles,bytes:manifest.bytes,maxRssBytes:manifest.maxRssBytes,mapActivationAccepted:false}));
}
