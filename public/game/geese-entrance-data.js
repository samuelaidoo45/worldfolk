import {GEESE_GATE_FRAME} from './geese-frontage-map.js';
import {offsetMetres,distanceMetres} from './motion.js';
export {GEESE_GATE_FRAME};
// Original local metre frame: +x follows Castle Drive east, +z enters the park.
// Alignment is provisional; there is no claimed surveyed parcel or public gate access.
export const GEESE_ENTRANCE={id:'geese-park-entrance',zone:'geese-park-entrance',name:'Geese Park · entrance',position:GEESE_GATE_FRAME.position,width:22,depth:18,height:4.3,rotation:0,sourceIds:[]};
export const GEESE_ENTRANCE_BUDGET={nearVertices:2000,mediumVertices:700,draws:3,workerBytes:240000,colliders:5};
export function geeseGatePoint(x,z){const [a,b]=GEESE_GATE_FRAME.axis;return offsetMetres(GEESE_GATE_FRAME.position,a*x+b*z,b*x-a*z);}
export const GEESE_GATE_PARTS={pillars:[{x:-3.7,z:0,w:.7,d:.8,h:4.1},{x:3.7,z:0,w:.7,d:.8,h:4.1}],gate:{x:0,z:0,w:6.7,d:.12,h:2.45},plaque:{x:-6.375,z:0,w:4.65,d:.4,h:2.6},booth:{x:6.45,z:1.8,w:4.5,d:3.6,h:2.8}};
const rectangle=({x,z,w,d})=>[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],[x-w/2,z-d/2]].map(p=>geeseGatePoint(...p));
const shapes=[...GEESE_GATE_PARTS.pillars,GEESE_GATE_PARTS.gate,GEESE_GATE_PARTS.plaque,GEESE_GATE_PARTS.booth].map((part,i)=>({id:'geese-entrance-'+i,rings:[rectangle(part)],height:part.h,noDoor:true}));
export function geeseEntranceColliders(origin){return !origin||distanceMetres(origin,GEESE_ENTRANCE.position)<100?shapes:[];}
