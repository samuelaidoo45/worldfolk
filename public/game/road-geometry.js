import {LOCAL_ROAD_IDS,localRoadMapFeatures,localRoadSpans,roadSpanRing} from './local-road-section.js';
import {roadPresentationSpans} from './road-presentation.js';
import {profiledRoadWidth} from './road-elevation.js';
import {roadSurface} from './surface-style.js';
import {roadFeatures} from './road-cache.js';
import {roadWidth} from './street-safety.js';
import {offsetMetres,bearingTo,projectOnSegment,distanceMetres} from './motion.js';
export function roadStrip(a,b,width){const angle=bearingTo(a,b)*Math.PI/180,east=Math.cos(angle)*width/2,north=-Math.sin(angle)*width/2;const ring=[offsetMetres(a,east,north),offsetMetres(b,east,north),offsetMetres(b,-east,-north),offsetMetres(a,-east,-north)];return [...ring,ring[0]]}
const classes=['motorway','trunk','primary','secondary','tertiary','street','street_limited','service','pedestrian','path'];
const markedClasses=new Set(['motorway','trunk','primary','secondary','tertiary','street','street_limited']);
function prepareRoadGeometry(features,position,includeMarkings){
 const surfaces=[],markings=[],seen=new Set();
 for(const f of features){
  let lastMark=null;
  const p=f.properties||{};
  if(!classes.includes(p.class)||['bridge','tunnel'].includes(p.structure)||Number(p.layer||0)!==0)continue;
  const lines=f.geometry?.type==='LineString'?[f.geometry.coordinates]:f.geometry?.type==='MultiLineString'?f.geometry.coordinates:[];
  for(const line of lines)for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i];
   if(distanceMetres(a,b)<.2||projectOnSegment(position,a,b).distance>350)continue;
   const id=[a,b].map(v=>v.map(n=>n.toFixed(6)).join(',')).sort().join(':');
   if(seen.has(id))continue;seen.add(id);
   const width=profiledRoadWidth(f.id,roadWidth(p.class)),path=['pedestrian','path'].includes(p.class),surface=roadSurface(p),unpaved=surface==='earth';
   for(const corridor of localRoadSpans(f.id,a,b,width))for(const span of roadPresentationSpans(f.id,corridor.a,corridor.b)){
    const suppressed=span.suppressGenericExtras||corridor.referenceBounded;
    for(const pavement of [true,false]){
     if(path&&!pavement||!path&&pavement&&suppressed)continue;
     surfaces.push({type:'Feature',properties:{pavement,surface:unpaved?'earth':surface==='grass'?'grass':pavement?'paving':'asphalt',color:surface==='grass'?'#8c9b70':unpaved?'#b09b7c':pavement?'#969893':'#343638'},geometry:{type:'Polygon',coordinates:[corridor.referenceBounded?roadSpanRing(corridor):roadStrip(span.a,span.b,width+(pavement&&!path?2:0))]}});
    }
    if(includeMarkings&&!suppressed&&!unpaved&&surface!=='grass'&&markedClasses.has(p.class)){
     const tail=lastMark?.geometry.coordinates.at(-1);
     if(tail&&tail[0]===span.a[0]&&tail[1]===span.a[1])lastMark.geometry.coordinates.push(span.b);
     else{lastMark={type:'Feature',properties:{roadMarking:true},geometry:{type:'LineString',coordinates:[span.a,span.b]}};markings.push(lastMark);}
    }else lastMark=null;
   }
  }
 }
 return {surfaces,markings};
}
export function roadPolygons(features,position){return roadPresentationGeometry(features,position).filter(f=>f.geometry.type==='Polygon');}
export function baseRoadPresentationGeometry(features,position){const {surfaces,markings}=prepareRoadGeometry(features,position,true);return [...surfaces,...markings];}
export function roadPresentationGeometry(features,position){const ids=features.filter(f=>LOCAL_ROAD_IDS.includes(String(f.id))).map(f=>f.id),prepared=localRoadMapFeatures(ids);return prepared?[...prepared,...baseRoadPresentationGeometry(features.filter(f=>!LOCAL_ROAD_IDS.includes(String(f.id))),position)]:baseRoadPresentationGeometry(features,position);}
export function createRoadGeometry(map){const source='worldfolk-road-surfaces';map.addSource(source,{type:'geojson',data:{type:'FeatureCollection',features:[]}});for(const pavement of [true,false])map.addLayer({id:pavement?'worldfolk-pavement':'worldfolk-asphalt',type:'fill',source,filter:['==',['get','pavement'],pavement],paint:{'fill-color':['get','color'],'fill-opacity':1}},'worldfolk-road-labels');map.addLayer({id:'worldfolk-road-surface-detail',type:'fill',source,minzoom:17,filter:['==',['geometry-type'],'Polygon'],paint:{'fill-pattern':['concat','worldfolk-',['get','surface']],'fill-opacity':.45}},'worldfolk-road-labels');let last=0,origin=null;return {update(position){if(performance.now()-last<2000||origin&&distanceMetres(position,origin)<15&&performance.now()-last<6000)return;last=performance.now();origin=[...position];map.getSource(source).setData({type:'FeatureCollection',features:roadPresentationGeometry(map.getSource('worldfolk-local-road-profiles')?roadFeatures(map).filter(f=>!LOCAL_ROAD_IDS.includes(String(f.id))):roadFeatures(map),position)})}}}
