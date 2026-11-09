import {LOCAL_ROAD_IDS,localRoadMapFeatures} from './local-road-section.js';
import {CORRIDOR_WIDTHS} from './airport-corridor-data.js';
import {groundColour,unpavedRoad} from './surface-style.js';
import {setOverheadPlacesMode} from './overhead-map.js';
import {placeIconExpression} from './place-icons.js';
import {ACTIVE_MAP_RELEASE,mapDataRoot} from './map-release.js';
export function cityMapStyle(){
 const root=mapDataRoot(),source='accralife-streets',layer=(id,type,name,paint,extra={})=>({id,type,source,'source-layer':name,paint,...extra}),font=['Noto Sans Regular'];
 const roadWidth=['match',['to-string',['id']],...Array.from(CORRIDOR_WIDTHS).flat(),['match',['get','class'],'motorway',16,'trunk',14,'primary',11,'secondary',9,'tertiary',8,'service',5,7]],width=extra=>['interpolate',['exponential',2],['zoom'],12,['*',['+',roadWidth,extra],.0263],16,['*',['+',roadWidth,extra],.42],20,['*',['+',roadWidth,extra],6.72],24,['*',['+',roadWidth,extra],107.52]];
 const landColor=groundColour,normalRoad=['all',['!', ['in',['get','class'],['literal',['path','steps','pedestrian']]]],['!', ['in',['to-string',['id']],['literal',LOCAL_ROAD_IDS]]]];
 return {version:8,name:'Worldfolk · Accra OpenStreetMap',glyphs:location.origin+'/maps/fonts/{fontstack}/{range}.pbf',light:{anchor:'viewport',color:'#fff0d6',intensity:.4,position:[1.5,180,40]},sources:{'worldfolk-local-road-profiles':{type:'geojson',data:{type:'FeatureCollection',features:localRoadMapFeatures()}},[source]:{type:'vector',tiles:[new URL(root,location.origin).href+'/{z}/{x}/{y}.pbf'],minzoom:ACTIVE_MAP_RELEASE.minzoom,maxzoom:ACTIVE_MAP_RELEASE.maxzoom,bounds:[...ACTIVE_MAP_RELEASE.bounds],attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · <a href="/maps/README.html">Map data & licence</a>'}},layers:[
 {id:'worldfolk-background',type:'background',paint:{'background-color':'#aaa494'}},
 layer('worldfolk-ground-cover','fill','landuse',{'fill-color':landColor,'fill-opacity':1}),
 layer('worldfolk-water','fill','water',{'fill-color':'#57a7b9'}),layer('worldfolk-waterways','line','waterway',{'line-color':'#57a7b9','line-width':['interpolate',['linear'],['zoom'],10,1,16,4]}),
 layer('worldfolk-road-casing','line','road',{'line-color':['case',unpavedRoad,'#aaa494','#828786'],'line-width':width(2)},{layout:{'line-cap':'round','line-join':'round'},filter:normalRoad}),
 layer('worldfolk-roads','line','road',{'line-color':['case',unpavedRoad,'#a99982','#292e32'],'line-width':width(0)},{layout:{'line-cap':'round','line-join':'round'},filter:normalRoad}),
 {id:'worldfolk-local-road-profile-pavement',type:'fill',source:'worldfolk-local-road-profiles',filter:['==',['get','pavement'],true],paint:{'fill-color':'#969893','fill-opacity':1}},
 {id:'worldfolk-local-road-profile-asphalt',type:'fill',source:'worldfolk-local-road-profiles',filter:['==',['get','pavement'],false],paint:{'fill-color':'#343638','fill-opacity':1}},
 {id:'worldfolk-local-road-profile-markings',type:'line',source:'worldfolk-local-road-profiles',minzoom:17,filter:['==',['get','roadMarking'],true],paint:{'line-color':'#fff8df','line-width':['interpolate',['exponential',2],['zoom'],17,.6,21,3,24,24],'line-dasharray':[4,5],'line-opacity':1}},
 layer('worldfolk-paths','line','road',{'line-color':'#8d918b','line-width':['interpolate',['exponential',2],['zoom'],14,.21,18,3.36,22,53.76]},{filter:['in',['get','class'],['literal',['path','steps','pedestrian']]]}),
 layer('worldfolk-road-labels','symbol','road',{'text-color':'#f8f3e8','text-halo-color':'#333b3c','text-halo-width':1.2},{minzoom:14,maxzoom:20,layout:{'symbol-placement':'point','text-pitch-alignment':'viewport','text-rotation-alignment':'viewport','text-field':['get','name'],'text-font':font,'text-size':12,'text-max-angle':30}}),
 layer('worldfolk-poi-dots','circle','poi',{'circle-radius':0,'circle-color':'#248361','circle-stroke-color':'#fff6df','circle-stroke-width':1},{minzoom:15}),
 layer('worldfolk-poi-labels','symbol','poi',{'text-color':'#163f39','text-halo-color':'#f6f3e8','text-halo-width':1.5},{minzoom:14,layout:{'icon-image':placeIconExpression(),'icon-optional':false,'icon-size':.8,'icon-padding':6,'icon-pitch-alignment':'viewport','icon-rotation-alignment':'viewport','text-optional':true,'text-field':['get','name'],'text-font':font,'text-size':12,'text-offset':[0,1],'text-anchor':'top','text-max-width':12}}),
 layer('worldfolk-place-labels','symbol','place',{'text-color':'#354947','text-halo-color':'#f6f3e8','text-halo-width':2},{layout:{'icon-image':placeIconExpression(),'icon-size':.8,'icon-optional':false,'icon-padding':8,'icon-pitch-alignment':'viewport','text-optional':true,'text-anchor':'top','text-offset':[0,1.1],'text-field':['get','name'],'text-font':font,'text-size':['interpolate',['linear'],['zoom'],10,12,15,18]}})
 ]};
}

export function setMapPresentation(map,overhead){
 setOverheadPlacesMode(map,overhead);
 if(map.getLayer('worldfolk-poi-dots'))map.setLayoutProperty('worldfolk-poi-dots','visibility',overhead?'none':'visible');
 if(map.getLayer('worldfolk-poi-labels')){map.setLayoutProperty('worldfolk-poi-labels','icon-size',overhead?.85:.8);map.setLayoutProperty('worldfolk-poi-labels','text-offset',overhead?[0,1.6]:[0,1]);}
 for(const id of ['worldfolk-overhead-shadow','worldfolk-overhead-buildings','worldfolk-overhead-markings','worldfolk-map-places'])if(map.getLayer(id))map.setLayoutProperty(id,'visibility',overhead?'visible':'none');
 if(map.getLayer('worldfolk-road-labels')){
  map.setLayoutProperty('worldfolk-road-labels','symbol-placement',overhead?'line':'point');
  map.setLayoutProperty('worldfolk-road-labels','text-rotation-alignment',overhead?'map':'viewport');
  map.setLayoutProperty('worldfolk-road-labels','symbol-spacing',overhead?420:250);
  map.setLayoutProperty('worldfolk-road-labels','text-size',overhead?11:12);
  map.setLayoutProperty('worldfolk-road-labels','text-padding',overhead?20:2);
 }
 const paint=(id,key,value)=>{if(map.getLayer(id))map.setPaintProperty(id,key,value)};
 paint('worldfolk-background','background-color',overhead?'#e9e5dc':'#aaa494');
 paint('worldfolk-ground-cover','fill-color',overhead?['match',['get','class'],['park','grass','garden'],'#b9d2a4','pitch','#94bc8d','wood','#93b48e','scrub','#c5d1ad','agriculture','#d3d5a5','water','#80bfcb','sand','#ecdfbc','parking','#cbd0cc','industrial','#dbdcd5','commercial','#e4e1d9','#e9e5dc']:groundColour);
 paint('worldfolk-local-road-profile-pavement','fill-color',overhead?'#fcfaf2':'#969893');paint('worldfolk-local-road-profile-asphalt','fill-color',overhead?'#4c5961':'#343638');
 paint('worldfolk-roads','line-color',overhead?['case',unpavedRoad,'#c1ac8d','#4c5961']:['case',unpavedRoad,'#a99982','#292e32']);
 paint('worldfolk-road-casing','line-color',overhead?'#fcfaf2':'#828786');
 paint('worldfolk-road-labels','text-color',overhead?'#ffffff':'#f8f3e8');paint('worldfolk-road-labels','text-halo-color',overhead?'#4c5961':'#333b3c');
 paint('worldfolk-paths','line-color',overhead?'#b2ab96':'#8d918b');
 paint('worldfolk-waterways','line-color',overhead?'#7fbfcb':'#57a7b9');
 paint('worldfolk-water','fill-color',overhead?'#7fbfcb':'#57a7b9');
 for(const id of ['worldfolk-ground-texture','worldfolk-asphalt-texture','worldfolk-road-surface-detail','worldfolk-local-road-profile-detail'])if(map.getLayer(id))map.setLayoutProperty(id,'visibility',overhead?'none':'visible');
}
