// One build-selected release for tiles, routing, search and movement bounds.
// Changing this requires an audited immutable bundle and saved-life migration.
// Request parameters/config never choose the server's release.
export const LEGACY_MAP_SOURCE_SHA256='0b4f9f78d1fa2d1f8bb7c1772c7bfc139a00a0cf9c92bed15f7b367346052a1c';
export const ACTIVE_MAP_RELEASE=Object.freeze({
  id:'accra-v1',
  basePath:'/maps/accra-v1',
  sourceSha256:LEGACY_MAP_SOURCE_SHA256,
  bounds:Object.freeze([-.40,5.40,.12,5.83]),
  minzoom:10,
  maxzoom:15,
});
export const MAP_RELEASE_MESSAGE='The city map was updated. Reload to continue from your saved place.';
export function mapIdentity(release=ACTIVE_MAP_RELEASE){
  return {id:release.id,sourceSha256:release.sourceSha256};
}
export function mapReleaseCompatible(identity,release=ACTIVE_MAP_RELEASE){
  // Existing v1 clients/saved socket attachments predate the handshake. Keep
  // them working only against the exact legacy release, never a future region.
  if(identity?.id==null&&identity?.sourceSha256==null)return release.id==='accra-v1'&&release.sourceSha256===LEGACY_MAP_SOURCE_SHA256;
  return identity?.id===release.id&&identity?.sourceSha256===release.sourceSha256;
}
export function mapReleaseError(){
  return Object.assign(new Error(MAP_RELEASE_MESSAGE),{code:'MAP_RELEASE_MISMATCH',status:409});
}
export function assertMapRelease(identity,release=ACTIVE_MAP_RELEASE){
  if(!mapReleaseCompatible(identity,release))throw mapReleaseError();
}
export function mapReleaseHeaders(){
  return {'X-World-Map':ACTIVE_MAP_RELEASE.id,'X-World-Map-Source':ACTIVE_MAP_RELEASE.sourceSha256};
}
export function readMapReleaseHeaders(headers){
  return {id:headers.get('X-World-Map'),sourceSha256:headers.get('X-World-Map-Source')};
}
export function mapDataRoot(config=typeof window==='undefined'?null:window.ACCRALIFE_CONFIG){
  if(config?.mapData!=null&&config.mapData!==ACTIVE_MAP_RELEASE.basePath)throw mapReleaseError();
  return ACTIVE_MAP_RELEASE.basePath;
}
export function mapAssetPath(name){
  if(!['graph.bin','places.json','streets.json'].includes(name))throw Error('Unknown map asset');
  return ACTIVE_MAP_RELEASE.basePath+'/'+name;
}
