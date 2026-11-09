import {STATE_FRAME,STATE_PLATES,STATE_GATE_WINGS,STATE_ROADS} from './state-house-map.js';
import {AICC_WALK} from './aicc-data.js';
import {offsetMetres,distanceMetres} from './motion.js';
export {STATE_PLATES,STATE_GATE_WINGS,STATE_ROADS};
// Local metres: +x runs SE; +z faces SW towards Castle Road.
export const STATE_HOUSE={id:'parliament-state-house',zone:'parliament-state-house',name:'State House · Parliament · Job 600',position:STATE_FRAME.position,rotation:Math.atan2(STATE_FRAME.axis[1],STATE_FRAME.axis[0])*180/Math.PI,width:330,depth:680,height:46,sourceIds:STATE_PLATES.map(p=>p.id)};
export const STATE_BUDGET={nearVertices:15000,mediumVertices:5000,draws:3,workerBytes:750000,colliders:10};
export function statePoint(x,z){const [a,b]=STATE_FRAME.axis;return offsetMetres(STATE_FRAME.position,a*x+b*z,b*x-a*z);}
export function stateLocal(p){const e=(p[0]-STATE_FRAME.position[0])*111320*Math.cos(STATE_FRAME.position[1]*Math.PI/180),n=(p[1]-STATE_FRAME.position[1])*111320,[a,b]=STATE_FRAME.axis;return[e*a+n*b,e*b-n*a];}
export const STATE_WALK=[AICC_WALK[0],statePoint(35,328.6),statePoint(65,328)];
export const STATE_PLACES=[{id:'state-house-visit',name:'State House',aliases:['Job 600','Job Six Hundred','State House Tower Block'],position:STATE_WALK[0],target:statePoint(18,-38)},{id:'parliament-house-visit',name:'Parliament House',aliases:['Parliament of Ghana','Ghana Parliament House'],position:STATE_WALK.at(-1),target:statePoint(99,3)}].map(p=>({...p,lng:p.position[0],lat:p.position[1],area:'Castle Road · State House precinct',type:'government',emoji:'🏛️',activities:['explore'],description:'View State House, the Job 600 skyline and Parliament from the Castle Road pavement. This exterior reconstruction does not grant admission to offices or the chamber.'}));
export const STATE_ACTIVITIES=[{id:'state-house-history',kind:'watch',label:'Discover the State House precinct',position:STATE_WALK[1],target:statePoint(18,-38),elevation:0,text:'The State House precinct contains distinct buildings: the tiled-roof colonnade, the Job 600 parliamentary office tower and the legislative chamber. The Parliament of Ghana describes Job 600 as office accommodation for Members of Parliament. This visit stays on the Castle Road viewing approach; official admission is separate.'},{id:'state-house-photo',kind:'photo',label:'Photograph the State House skyline',position:STATE_WALK[0],target:statePoint(16,-100),elevation:0},{id:'parliament-house-photo',kind:'photo',label:'Photograph Parliament House',position:STATE_WALK.at(-1),target:statePoint(99,3),elevation:0}];
export function stateArrival(p){const found=STATE_PLACES.find(s=>s.id===p?.id||[s.name,...s.aliases].some(n=>n.toLowerCase()===String(p?.name||'').toLowerCase()));return found?{position:[...found.position],target:found.target,cameraPitch:12,hint:'State House precinct · follow Castle Road between the AICC and civic viewpoints. E starts/stops the outdoor guide or photo pose. Offices and chamber interiors remain closed.'}:null;}
export const PARLIAMENT_NAV_FRAME={id:'parliament-front-steps',position:statePoint(98.8,4.8),rotation:STATE_HOUSE.rotation};
const surfaces=[];
function steps(start,end,width,low,high,count){const run=(end-start)/count;for(let i=0;i<count;i++)surfaces.push({x:0,z:start+(i+.5)*run,w:width,d:Math.abs(run),y:low+(high-low)*(i+1)/count,base:low,kind:'step'});}
steps(62.2,46.2,23,0,1.8,12);surfaces.push({x:0,z:44.7,w:23,d:3,y:1.8,base:0,kind:'platform'});steps(43.2,28.2,13,1.8,3.9,14);
export const PARLIAMENT_NAVIGATION={surfaces,solids:[]};
const shapes=STATE_PLATES.filter(p=>p.zone!=='gatehouse').map(p=>({id:'state-native-'+p.id,rings:p.rings,height:p.zone==='job-600'?46:p.zone==='parliament'?16:12,noDoor:true}));
for(const [i,rings]of STATE_GATE_WINGS.entries())shapes.push({id:'state-gate-wing-'+i,rings,height:4.4,noDoor:true});
const gate=STATE_PLATES.find(p=>p.zone==='gatehouse');shapes.push({id:'state-gate-roof',rings:gate.rings,minHeight:4.1,height:6.1,noDoor:true});
const [gx0,gz0,gx1,gz1]=gate.bounds,gx=(gx0+gx1)/2;shapes.push({id:'state-gate-security-grille',rings:[[[gx-3.2,gz1-.08],[gx+3.2,gz1-.08],[gx+3.2,gz1+.1],[gx-3.2,gz1+.1],[gx-3.2,gz1-.08]].map(([x,z])=>statePoint(x,z))],height:4.1,noDoor:true});
export function stateColliders(origin){return !origin||distanceMetres(origin,STATE_HOUSE.position)<530?shapes:[];}
