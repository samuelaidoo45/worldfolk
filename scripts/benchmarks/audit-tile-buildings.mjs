// Read-only contract check for the actual pinned tile release. No API/player
// state, regenerated map assets or network access. Pipe the report to .cache/.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {VectorTile} from '@mapbox/vector-tile';
import Pbf from 'pbf';
import {ACTIVE_MAP_RELEASE,mapIdentity} from '../../public/game/map-release.js';
import {NATIVE_TILE_BUFFER_FRACTION} from '../../public/game/native-tile-bounds.js';
const root='public'+ACTIVE_MAP_RELEASE.basePath,hash=crypto.createHash('sha256'),zooms=[];
let tiles=0,features=0,verticesOutside=0,maxBuffer=0;
for(let z=ACTIVE_MAP_RELEASE.minzoom;z<=ACTIVE_MAP_RELEASE.maxzoom;z++){
 const row={zoom:z,tiles:0,buildings:0,maxBufferFraction:0};
 for(const x of fs.readdirSync(root+'/'+z).sort())for(const file of fs.readdirSync(root+'/'+z+'/'+x).filter(f=>f.endsWith('.pbf')).sort()){
  const path=`${z}/${x}/${file}`,bytes=fs.readFileSync(root+'/'+path);
  hash.update(path+'\0').update(crypto.createHash('sha256').update(bytes).digest());
  const layer=new VectorTile(new Pbf(bytes)).layers.building;tiles++;row.tiles++;
  if(!layer)continue;
  for(let i=0;i<layer.length;i++){
   const f=layer.feature(i),[w,n,e,s]=f.bbox(),fraction=Math.max(0,-w,-n,e-layer.extent,s-layer.extent)/layer.extent;
   if(!Number.isFinite(fraction))throw Error('Non-finite building bounds: '+path);
   features++;row.buildings++;row.maxBufferFraction=Math.max(row.maxBufferFraction,fraction);maxBuffer=Math.max(maxBuffer,fraction);
   if(fraction>NATIVE_TILE_BUFFER_FRACTION)verticesOutside++;
  }
 }
 zooms.push(row);
}
console.log(JSON.stringify({schema:1,source:mapIdentity(),tileInventorySha256:hash.digest('hex'),tiles,buildingFeatures:features,maxBufferFraction:maxBuffer,allowedBufferFraction:NATIVE_TILE_BUFFER_FRACTION,outsideEnvelopes:verticesOutside,zooms,passed:verticesOutside===0,scope:'All building-feature bounds in every bundled tile, not current imagery or map completeness.'},null,2));
if(verticesOutside)process.exitCode=1;
