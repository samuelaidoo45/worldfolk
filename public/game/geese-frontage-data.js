import {GEESE_FRAME,GEESE_FENCE,GEESE_WALK,GEESE_TREES,GEESE_FENCE_SPANS} from './geese-frontage-map.js';
import {offsetMetres,projectOnSegment} from './motion.js';
export {GEESE_WALK};
// Public roadside only. The unverified leisure parcel is NOT the memorial park.
export const GEESE_FRONTAGE={id:'geese-park-frontage',zone:'geese-park-frontage',name:'Geese Park · Castle Drive frontage',position:GEESE_FRAME.position,width:170,depth:100,height:10,rotation:0,sourceIds:[]};
// Acceptance budgets are package-specific; no new actors, lights or animation.
export const GEESE_BUDGET={nearVertices:6000,mediumVertices:1200,draws:4,colliders:12,npcs:0,workerBytes:160000};
export function geesePoint(x,z){const [a,b]=GEESE_FRAME.axis;return offsetMetres(GEESE_FRAME.position,a*x+b*z,b*x-a*z);}
export const GEESE_PLACE={id:'geese-park-frontage-visit',name:'Geese Park',aliases:['Accra Recreation and Leisure Park','Accra Leisure and Recreational Park'],lng:GEESE_WALK[2][0],lat:GEESE_WALK[2][1],area:'Castle Drive · Osu',type:'park',emoji:'🌳',activities:['explore'],description:'Visit the grey entrance and name plaque from the tree-lined Castle Drive pavement, west of the separate Asomdwe memorial. The leisure interior remains closed in this reconstruction.'};
export const GEESE_ACTIVITIES=[{id:'geese-frontage-history',kind:'watch',label:'Discover Geese Park',position:GEESE_WALK[2],target:geesePoint(-36.375,9.2),elevation:0,text:'The entrance plaque names this Accra Leisure and Recreational Park, also called Geese Park. The leisure site is separate from the Atta Mills memorial to the east. View the entrance and shaded approach from Castle Drive; this visit stays outside the closed gate.'},{id:'geese-frontage-photo',kind:'photo',label:'Photograph the Geese Park entrance',position:geesePoint(-25,6.7),target:geesePoint(-30,9.2),elevation:0}];
export function geeseArrival(place){if(place?.id!==GEESE_PLACE.id&&![GEESE_PLACE.name,...GEESE_PLACE.aliases].some(n=>n.toLowerCase()===String(place?.name||'').toLowerCase()))return null;return {position:[...GEESE_WALK[2]],target:GEESE_ACTIVITIES[0].target,cameraPitch:12,hint:'Geese Park entrance · E starts/stops the guide or photo pose. Explore the roadside approach and return along the pavement; the gate remains closed.'};}
const {a,b,height}=GEESE_FENCE,dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,len=Math.hypot(dx,dy),nx=-dy/len*.055,ny=dx/len*.055;
const shapes=GEESE_TREES.map((t,i)=>({id:'geese-frontage-tree-'+i,rings:[[[-.18,-.18],[.18,-.18],[.18,.18],[-.18,.18],[-.18,-.18]].map(([x,y])=>offsetMetres(t.position,x,y))],height:t.height,noDoor:true}));
for(const [i,[start,end]] of GEESE_FENCE_SPANS.entries()){const a=geesePoint(start,9.2),b=geesePoint(end,9.2);shapes.push({id:'geese-frontage-fence-'+i,rings:[[offsetMetres(a,nx,ny),offsetMetres(b,nx,ny),offsetMetres(b,-nx,-ny),offsetMetres(a,-nx,-ny),offsetMetres(a,nx,ny)]],height,noDoor:true});}
// Cached fence/trunk colliders, filtered locally; no survey/clipping in the loop.
export function geeseColliders(origin){if(!origin||projectOnSegment(origin,a,b).distance<105)return shapes;return [];}
