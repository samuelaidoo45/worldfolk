import {AICC_FRAME,AICC_NATIVE,AICC_MASSES,AICC_ROADS,AICC_LAWNS,AICC_WALL_RINGS} from './aicc-map.js';
import {distanceMetres,offsetMetres,projectOnSegment} from './motion.js';
export {AICC_MASSES,AICC_ROADS,AICC_LAWNS};
// Metres: +x follows the SE facade; +z points SW into the main hall.
export const AICC={id:'accra-conference-centre',zone:'accra-conference-centre',name:'Accra International Conference Centre',position:AICC_FRAME.position,rotation:Math.atan2(AICC_FRAME.axis[1],AICC_FRAME.axis[0])*180/Math.PI,width:110,depth:220,height:22,sourceId:AICC_NATIVE.id,sourceIds:[AICC_NATIVE.id],rings:AICC_NATIVE.geometry.coordinates};
export const AICC_BUDGET={nearVertices:12000,mediumVertices:3500,draws:6,workerBytes:450000,colliders:12};
export function aiccPoint(x,z){const [a,b]=AICC_FRAME.axis;return offsetMetres(AICC.position,a*x+b*z,b*x-a*z);}
export function aiccLocal(p){const e=(p[0]-AICC.position[0])*111320*Math.cos(AICC.position[1]*Math.PI/180),n=(p[1]-AICC.position[1])*111320,[a,b]=AICC_FRAME.axis;return[e*a+n*b,e*b-n*a];}
export const AICC_PILLARS=[[-3.8,-71.7],[9.9,-71.7],[-3.8,-58.7],[9.9,-58.7]];
export const AICC_STAIRS={x:3.1,start:-55.1,end:-48.5,width:12.7,steps:12,height:2.4};
export const AICC_NAVIGATION={surfaces:Array.from({length:AICC_STAIRS.steps},(_,i)=>({x:AICC_STAIRS.x,z:AICC_STAIRS.start+(i+.5)*(AICC_STAIRS.end-AICC_STAIRS.start)/AICC_STAIRS.steps,w:AICC_STAIRS.width,d:(AICC_STAIRS.end-AICC_STAIRS.start)/AICC_STAIRS.steps,y:(i+1)*.2,kind:'step',base:0})),solids:[]};
export const AICC_WALK=[[-9,-130],[-9,-115],[-9,-100],[-9,-86]].map(p=>aiccPoint(...p));
export const AICC_PLACE={id:'accra-conference-centre-visit',name:AICC.name,aliases:['AICC','Accra International Conference Center'],lng:AICC_WALK[0][0],lat:AICC_WALK[0][1],area:'Castle Road · Independence precinct north',type:'conference_centre',emoji:'🏛️',activities:['explore'],description:'View the twin glazed towers, stepped windows and projecting entrance canopy from the Castle Road approach. This visit is exterior-only; event admission and renovated interiors are not modelled.'};
export const AICC_ACTIVITIES=[{id:'aicc-history',kind:'watch',label:'Discover the conference centre',position:AICC_WALK[1],target:aiccPoint(3,-32),elevation:0,text:'Built for the 1991 Non-Aligned Movement ministerial meeting, AICC has hosted conferences and cultural events. Renovations prompted a March 2026 closure; an October report recorded a temporary reopening for a congress. This game visit explores its exterior without assuming general admission.'},{id:'aicc-photo',kind:'photo',label:'Photograph the conference centre',position:AICC_WALK.at(-1),target:aiccPoint(3,-32),elevation:0}];
export function aiccArrival(p){if(p?.id!==AICC_PLACE.id&&p?.id!==AICC.id&&![AICC_PLACE.name,...AICC_PLACE.aliases].some(n=>n.toLowerCase()===String(p?.name||'').toLowerCase()))return null;return{position:[...AICC_WALK[0]],target:aiccPoint(3,-32),cameraPitch:12,hint:'AICC exterior · E starts/stops the history guide or photo pose. Follow the viewing path; the halls are not open in this reconstruction.'};}
const rectangle=(x,z,w,d)=>[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],[x-w/2,z-d/2]].map(p=>aiccPoint(...p));
const shapes=AICC_WALL_RINGS.map((rings,i)=>({id:'aicc-wall-'+i,rings,height:22.4,noDoor:true}));
for(const lawn of AICC_LAWNS)shapes.push({id:'aicc-lawn-'+lawn.id,rings:lawn.rings,height:2.4,noDoor:true});
for(const [i,p]of AICC_PILLARS.entries())shapes.push({id:'aicc-portico-post-'+i,rings:[rectangle(...p,.5,.5)],height:4.5,noDoor:true});
for(const m of AICC_MASSES.filter(m=>m.zone==='portico'))shapes.push({id:'aicc-canopy',rings:m.rings,height:4.5,minHeight:4.2,noDoor:true});
export function aiccColliders(origin){return !origin||distanceMetres(origin,AICC.position)<200?shapes:[];}
export function aiccRoadDistance(position){return Math.min(...AICC_ROADS.filter(r=>r.geometry.type==='LineString').flatMap(r=>r.geometry.coordinates.slice(1).map((q,i)=>projectOnSegment(position,r.geometry.coordinates[i],q).distance)));}
