import {OSU_CASTLE_NATIVE,OSU_CASTLE_MASSES,OSU_CASTLE_ROADS} from './osu-castle-map.js';
import {distanceMetres,projectOnSegment} from './motion.js';
import {areaInside} from './mahama-neighbourhood-data.js';
import {roadWidth} from './street-safety.js';
export {OSU_CASTLE_NATIVE,OSU_CASTLE_MASSES};
// Stable legacy model/destination identities; local axes: x east, z south, metres.
export const OSU_CASTLE={id:'osu-castle',name:'Osu Castle',zone:'osu-castle',model:'osu-castle',sourceId:17553027,sourceIds:OSU_CASTLE_NATIVE.map(f=>f.id),position:[-.18281936645507812,5.54679390529855],width:320,depth:82,height:14,rotation:0,rings:OSU_CASTLE_NATIVE.find(f=>f.id===17553027).geometry.coordinates};
export const OSU_CASTLE_WALK=[[-.18319,5.547205],[-.183045,5.547205],[-.18287,5.547205],[-.18278,5.547205]];
export const OSU_CASTLE_PLACE={id:'g_-1828_55468',name:'Osu Castle',aliases:['Christiansborg Castle','Fort Christiansborg'],lng:OSU_CASTLE.position[0],lat:OSU_CASTLE.position[1],area:'Castle Drive · Osu coast',type:'castle',category:'historic',emoji:'🏛️',description:'Explore the white coastal fort from the Castle Drive viewing approach. Photograph the courtyard wings and hear its history. Interior access is not included.',activities:['explore','stroll']};
export const OSU_CASTLE_ACTIVITIES=[
 {id:'osu-castle-history',kind:'watch',label:'Hear the story of Osu Castle',position:OSU_CASTLE_WALK[0],target:OSU_CASTLE.position,text:'Osu Castle, also called Christiansborg, is a coastal fort with a history of trade, enslavement and government. The Ghana Tourism Authority describes its later use as a seat of government and the 2017 museum project. This game visit stays outside; real visitor access depends on local arrangements.'},
 {id:'osu-castle-photo',kind:'photo',label:'Photograph Osu Castle',position:OSU_CASTLE_WALK.at(-1),target:OSU_CASTLE.position},
].map(a=>({...a,elevation:0}));
export function osuCastleArrival(p){if(p?.id!==OSU_CASTLE_PLACE.id&&p?.id!==OSU_CASTLE.id&&![OSU_CASTLE_PLACE.name,...OSU_CASTLE_PLACE.aliases].some(n=>n.toLowerCase()===String(p?.name||'').toLowerCase()))return null;return {position:[...OSU_CASTLE_WALK[0]],target:OSU_CASTLE.position,cameraPitch:10,hint:'Osu Castle · follow Castle Drive to the exterior viewpoint. E starts and stops photography or the history guide. Castle interiors remain closed.'};}
const colliders=OSU_CASTLE_NATIVE.map(f=>({id:'osu-castle:'+f.id,rings:f.geometry.coordinates,height:f.id===17553027?14:7.2,noDoor:true}));
export const osuCastleColliders=()=>colliders;
export const osuCastleClear=(p,r=.32)=>!OSU_CASTLE_NATIVE.some(f=>areaInside(p,f.geometry.coordinates)||f.geometry.coordinates.some(ring=>ring.slice(1).some((b,i)=>projectOnSegment(p,ring[i],b).distance<r)))&&!OSU_CASTLE_ROADS.some(f=>f.geometry.type==='LineString'&&f.geometry.coordinates.slice(1).some((b,i)=>projectOnSegment(p,f.geometry.coordinates[i],b).distance<roadWidth(f.properties.class)/2+r));
// Two stable visitors on the road's northern verge; never a crowd inside walls.
export function osuCastlePeople(seconds,position){if(distanceMetres(position,OSU_CASTLE.position)>130)return null;return [0,1].map(i=>({id:'osu-castle-visitor-'+i,name:i?'Adjoa':'Kofi',position:[-.18302+i*.00008+Math.sin(seconds*.16+i)*.000006,5.547225],heading:180,elevation:0,action:i?'photo':'idle',walking:false}));}
