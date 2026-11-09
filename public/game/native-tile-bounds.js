import {ACTIVE_MAP_RELEASE,LEGACY_MAP_SOURCE_SHA256} from './map-release.js';

// The bundled tile builder clips to extent 8192 + buffer 128 (1/64).
// Use twice that margin. The offline tile audit verifies the actual release;
// a tile envelope is only a conservative rejection, never a replacement shape.
export const NATIVE_TILE_BUFFER_FRACTION=1/32;
const MAX_CACHED_TILES=96,cache=new Map();
const latitude=y=>Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI;
export function bundledTileBounds(tile,release=ACTIVE_MAP_RELEASE){
 // A new source must pass the clipping audit before it gains this shortcut.
 // Fail open to the full geometry path when a release has not been audited.
 if(release?.id!=='accra-v1'||release?.sourceSha256!==LEGACY_MAP_SOURCE_SHA256)return null;
 if(!tile||![tile.z,tile.x,tile.y].every(Number.isInteger)||tile.z<ACTIVE_MAP_RELEASE.minzoom||tile.z>ACTIVE_MAP_RELEASE.maxzoom||tile.x<0||tile.y<0||tile.x>=2**tile.z||tile.y>=2**tile.z)return null;
 const key=`${tile.z}/${tile.x}/${tile.y}`;let bounds=cache.get(key);
 if(!bounds){
  const n=2**tile.z,p=NATIVE_TILE_BUFFER_FRACTION;
  bounds=[(tile.x-p)/n*360-180,latitude((tile.y+1+p)/n),(tile.x+1+p)/n*360-180,latitude((tile.y-p)/n)];
  if(cache.size>=MAX_CACHED_TILES)cache.delete(cache.keys().next().value);
  cache.set(key,bounds);
 }
 return bounds;
}
export function bundledTileQuery(position,radius,release=ACTIVE_MAP_RELEASE){
 const dy=radius/111320+1e-10,dx=dy/Math.max(1e-6,Math.abs(Math.cos(position[1]*Math.PI/180)));
 const west=position[0]-dx,east=position[0]+dx,south=position[1]-dy,north=position[1]+dy,decisions=new WeakMap();
 return tile=>{
  if(!tile||typeof tile!=='object')return true;
  const cached=decisions.get(tile);if(cached!==undefined)return cached;
  const b=bundledTileBounds(tile,release),near=!b||b[0]<=east&&b[2]>=west&&b[1]<=north&&b[3]>=south;
  decisions.set(tile,near);return near;
 };
}
