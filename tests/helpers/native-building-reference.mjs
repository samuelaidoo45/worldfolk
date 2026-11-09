// Independent pre-tile-rejection selection, plus the same lazy geometry
// boundary as MapLibre's querySourceFeatures. Public bundled map data only.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {VectorTile} from '@mapbox/vector-tile';
import Pbf from 'pbf';
import {ACTIVE_MAP_RELEASE} from '../../public/game/map-release.js';
import {isCityLandmark} from '../../public/game/city-landmarks.js';
const root=new URL('../../public'+ACTIVE_MAP_RELEASE.basePath+'/',import.meta.url);
export function tileCoordinate([lng,lat],z){return {z,x:Math.floor((lng+180)/360*2**z),y:Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z)};}
export function loadBuildingTiles(position,z,spread=1){
 const centre=tileCoordinate(position,z),tiles=[];
 for(let dy=-spread;dy<=spread;dy++)for(let dx=-spread;dx<=spread;dx++){
  const tile={z,x:centre.x+dx,y:centre.y+dy},path=`${z}/${tile.x}/${tile.y}.pbf`,file=new URL(path,root);
  if(!fs.existsSync(file))continue;
  const bytes=fs.readFileSync(file),layer=new VectorTile(new Pbf(bytes)).layers.building;
  if(layer)tiles.push({tile,layer,path,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
 }
 return tiles;
}
export function lazyBuildings(tiles,stats={decodes:0}){
 return tiles.flatMap(({tile,layer})=>Array.from({length:layer.length},(_,i)=>{
  const f=layer.feature(i);let geometry;
  return {id:f.id,properties:f.properties,tile,get geometry(){if(!geometry){stats.decodes++;geometry=f.toGeoJSON(tile.x,tile.y,tile.z).geometry;}return geometry;}};
 }));
}
export function referenceNativeSnapshot(raw,position){
 const seen=new Set(),next=[],dx=90/(111320*Math.cos(position[1]*Math.PI/180)),dy=90/111320;
 for(const feature of raw){
  if(isCityLandmark(feature.id))continue;
  if(Number(feature.properties?.min_height||0)>1.5||String(feature.properties?.extrude)==='false')continue;
  const g=feature.geometry,parts=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:[];
  for(const rings of parts){
   const first=rings[0]?.[0];if(!first||rings[0].length<4)continue;
   let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
   for(const point of rings[0]){west=Math.min(west,point[0]);south=Math.min(south,point[1]);east=Math.max(east,point[0]);north=Math.max(north,point[1]);}
   if(west>position[0]+dx||east<position[0]-dx||south>position[1]+dy||north<position[1]-dy)continue;
   const key=`${feature.id||''}:${first[0].toFixed(6)}:${first[1].toFixed(6)}:${rings[0].length}`;
   if(seen.has(key))continue;seen.add(key);
   next.push({id:key,rings,bounds:[west,south,east,north],height:Number(feature.properties?.height||4.5)});
  }
 }
 return next;
}
