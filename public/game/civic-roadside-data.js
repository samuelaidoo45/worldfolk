import {VALCO_MAIN_TREE} from './valco-main-tree-data.js';
import {VALCO_ROADSIDE_UTILITY} from './valco-roadside-utility-data.js';
import {VALCO_MAIN_FORECOURT} from './valco-main-forecourt-data.js';
import {VALCO_SUPERMARKET_MAIN} from './valco-supermarket-main-data.js';
import {VALCO_SUPERMARKET_ENTRANCE as supermarketEntrance} from './valco-supermarket-entrance-data.js';
import {CIVIC_FINANCE_WEST_ENVIRONMENT,CIVIC_FINANCE_WEST_NATURE,CIVIC_FINANCE_GUARDHOUSE,CIVIC_FINANCE_NORTH_CANOPY,CIVIC_FINANCE_COMPOUND_WALL,CIVIC_FINANCE_BOUNDARY_NATURE,CIVIC_FINANCE_GUARD_BASE,CIVIC_FINANCE_POLE,CIVIC_FINANCE_GATE_FURNITURE} from './civic-roadside-map.js';
import {offsetMetres} from './motion.js';
import {MALAM_AWUDU_WALK} from './malam-awudu-data.js';
import {MALAM_AWUDU_BOUNDARY} from './malam-awudu-boundary-data.js';
import {KINBU_STARLETS} from './kinbu-starlets-data.js';
import {KINBU_NEIGHBOUR} from './kinbu-neighbour-data.js';
import {KINBU_BEND} from './kinbu-bend-data.js';
import {STARLETS_WEST_PASSAGE} from './starlets-west-passage-data.js';
import {STARLETS_JUNCTION} from './starlets-junction-data.js';
import {VALCO_CLOGSAG} from './valco-clogsag-data.js';
import {VALCO_PWD_LINK} from './valco-pwd-link-data.js';
import {CIVIC_FINANCE_CLOSE_SIGN,CIVIC_FINANCE_CLOSE_SHELTER,CIVIC_FINANCE_LOW,CIVIC_FINANCE_OPPOSITE,CIVIC_FINANCE_FRONTAGE,CIVIC_ROADSIDE_SURFACES,CIVIC_ROADSIDE_DRAINS,CIVIC_ROADSIDE_TREE,CIVIC_ROADSIDE_TURRET,CIVIC_SOUTH_FRONTAGE,CIVIC_PARKING_SHADES,CIVIC_INTERIOR_FRONTAGE,CIVIC_REAR_TREES,CIVIC_RAISED_WALKS,CIVIC_SOLAR_STREETLIGHTS,CIVIC_ACCESS_BOARDS,CIVIC_WEST_COMPOUND,CIVIC_WEST_STREET,CIVIC_WATER_TOWER,CIVIC_WEST_OFFICE,CIVIC_VALCO_COMPOUND,CIVIC_VALCO_ROADSIDE,CIVIC_VALCO_ROOF_ARRAY,CIVIC_VALCO_SOUTH_GROUND,CIVIC_VALCO_SOUTHWEST_ROADSIDE} from './civic-roadside-map.js';
export {CIVIC_ROADSIDE_SURFACES,CIVIC_ROADSIDE_DRAINS,CIVIC_ROADSIDE_TREE,CIVIC_ROADSIDE_TURRET,CIVIC_SOUTH_FRONTAGE,CIVIC_PARKING_SHADES,CIVIC_INTERIOR_FRONTAGE,CIVIC_REAR_TREES,CIVIC_RAISED_WALKS,CIVIC_SOLAR_STREETLIGHTS,CIVIC_ACCESS_BOARDS,CIVIC_WEST_COMPOUND,CIVIC_WEST_STREET,CIVIC_WATER_TOWER,CIVIC_WEST_OFFICE,CIVIC_VALCO_COMPOUND,CIVIC_VALCO_ROADSIDE,CIVIC_VALCO_ROOF_ARRAY,CIVIC_VALCO_SOUTH_GROUND,CIVIC_VALCO_SOUTHWEST_ROADSIDE};

const walkColliders=zone=>CIVIC_RAISED_WALKS.filter(w=>w.zone===zone).map(w=>({id:w.frame.id,rings:w.rings,minHeight:w.collisionMinHeight??0,height:w.collisionHeight??w.frame.height,noDoor:true,pedestrianSurface:true}));
const {kiosk,wall,shrub}=VALCO_CLOGSAG.forecourt;
const valcoClogsagColliders=[
 ...[kiosk,wall,shrub].map(({id,rings,height})=>({id,rings,height,noDoor:true})),
 ...VALCO_CLOGSAG.walks.map(({id,rings,elevation})=>({id,rings,minHeight:0,height:elevation,noDoor:true,pedestrianSurface:true})),
 {id:'valco-clogsag-rooftop-cover',rings:VALCO_CLOGSAG.head.cover.rings,minHeight:VALCO_CLOGSAG.head.cover.base,
  height:VALCO_CLOGSAG.head.cover.base+VALCO_CLOGSAG.head.cover.height,noDoor:true},
];
const valcoPwdLinkColliders=[VALCO_PWD_LINK.boundary,...VALCO_PWD_LINK.trees]
 .map(({id,rings,height})=>({id,rings,height:id===VALCO_PWD_LINK.boundary.id?height+.045:height*.4,noDoor:true}));
const westSouthColliders=[...VALCO_MAIN_TREE.colliders,...VALCO_ROADSIDE_UTILITY.colliders,...VALCO_SUPERMARKET_MAIN.colliders,...supermarketEntrance.posts,supermarketEntrance.roof,...supermarketEntrance.steps.map(step=>({id:step.id,rings:step.rings,minHeight:0,height:step.elevation,noDoor:true,pedestrianSurface:true})),...valcoClogsagColliders,...valcoPwdLinkColliders,...CIVIC_FINANCE_GATE_FURNITURE.colliders,...CIVIC_FINANCE_POLE.colliders,...CIVIC_FINANCE_GUARD_BASE.colliders,...CIVIC_FINANCE_NORTH_CANOPY.colliders,...CIVIC_FINANCE_GUARDHOUSE.colliders,...CIVIC_FINANCE_WEST_NATURE.colliders,...CIVIC_FINANCE_WEST_ENVIRONMENT.colliders,...CIVIC_FINANCE_CLOSE_SIGN.colliders,...CIVIC_FINANCE_CLOSE_SHELTER.colliders,CIVIC_FINANCE_CLOSE_SHELTER.roofCollider,...CIVIC_FINANCE_LOW.boundary.colliders,...CIVIC_FINANCE_LOW.plants.flatMap(p=>p.colliders),...CIVIC_FINANCE_OPPOSITE.colliders,...CIVIC_FINANCE_FRONTAGE.colliders,...CIVIC_WEST_OFFICE.colliders,...CIVIC_VALCO_COMPOUND.colliders,...walkColliders('west-south'),...CIVIC_VALCO_ROOF_ARRAY.colliders,...CIVIC_VALCO_SOUTH_GROUND.colliders,...CIVIC_VALCO_SOUTHWEST_ROADSIDE.colliders];
const {walk:kinbuApron,trees:kinbuTrees}=KINBU_NEIGHBOUR;
const kinbuNeighbourColliders=[
  {id:kinbuApron.id,rings:kinbuApron.rings,minHeight:0,height:kinbuApron.elevation,noDoor:true,pedestrianSurface:true},
  ...kinbuTrees.map(tree=>({id:tree.id,rings:tree.rings,minHeight:kinbuApron.elevation,height:tree.height*.40,noDoor:true}))
];
const bendColliders=[
  ...KINBU_BEND.walks.map(walk=>({id:walk.id,rings:walk.rings,minHeight:0,height:walk.elevation,noDoor:true,pedestrianSurface:true})),
  ...KINBU_BEND.fixtures.map(({id,rings,height})=>({id,rings,height,noDoor:true})),
  {...KINBU_BEND.treeSolid,minHeight:KINBU_BEND.walks[0].elevation,noDoor:true}
];
const westPassageWalk=STARLETS_WEST_PASSAGE.walk;
const westPassageColliders=[
  {id:westPassageWalk.id,rings:westPassageWalk.rings,minHeight:0,height:westPassageWalk.elevation,noDoor:true,pedestrianSurface:true},
  ...[...STARLETS_WEST_PASSAGE.fixtures,STARLETS_WEST_PASSAGE.treeSolid].map(({id,rings,height})=>({id,rings,height,noDoor:true})),
];
const junctionColliders=STARLETS_JUNCTION.walks.map(({id,rings,elevation})=>({id,rings,minHeight:0,height:elevation,noDoor:true,pedestrianSurface:true}));
let treeCollider;
export function civicRoadsideColliders(zone){
  if(zone==='finance')return [...CIVIC_FINANCE_COMPOUND_WALL.colliders,...CIVIC_FINANCE_BOUNDARY_NATURE.colliders,...walkColliders('finance')];
  if(zone==='west-south')return westSouthColliders;
  if(zone==='east-south'){
    const {id,rings,elevation}=KINBU_STARLETS.walk;
    return [{id,rings,minHeight:0,height:elevation,noDoor:true,pedestrianSurface:true}];
  }
  if(zone==='east-north')return [...kinbuNeighbourColliders,...bendColliders,...westPassageColliders,...interiorColliders(),...MALAM_AWUDU_BOUNDARY.colliders,{id:MALAM_AWUDU_WALK.id,rings:MALAM_AWUDU_WALK.rings,minHeight:0,height:MALAM_AWUDU_WALK.elevation,noDoor:true,pedestrianSurface:true}];
  if(zone!=='west-north')return [];
  if(!treeCollider){const t=CIVIC_ROADSIDE_TREE,r=t.trunkRadius;
    const ring=[[-r,-r],[r,-r],[r,r],[-r,r],[-r,-r]].map(([x,y])=>offsetMetres(t.position,x,y));
    const turret=CIVIC_ROADSIDE_TURRET,outline=Array.from({length:13},(_,i)=>offsetMetres(turret.position,Math.cos(i/12*Math.PI*2)*turret.radius,Math.sin(i/12*Math.PI*2)*turret.radius));
    const f={...CIVIC_SOUTH_FRONTAGE,...STARLETS_JUNCTION.southFence},dx=(f.b[0]-f.a[0])*110800,dy=(f.b[1]-f.a[1])*111320,len=Math.hypot(dx,dy),nx=-dy/len*.14,ny=dx/len*.14;
    const wall=[offsetMetres(f.a,nx,ny),offsetMetres(f.b,nx,ny),offsetMetres(f.b,-nx,-ny),offsetMetres(f.a,-nx,-ny),offsetMetres(f.a,nx,ny)];
    const pillars=f.posts.map((p,i)=>{const r=f.postWidth/2,outline=[[-r,-r],[r,-r],[r,r],[-r,r],[-r,-r]].map(([x,y])=>offsetMetres(p,x,y));return {id:'civic-south-office-pillar:'+i,rings:[outline],height:f.postHeight,noDoor:true};});
    treeCollider=[...junctionColliders,...CIVIC_WATER_TOWER.colliders,...walkColliders('west-north'),...CIVIC_SOLAR_STREETLIGHTS.flatMap(l=>l.colliders),...CIVIC_ACCESS_BOARDS.flatMap(b=>b.colliders),...CIVIC_WEST_STREET.plants.flatMap(p=>p.colliders),...CIVIC_WEST_COMPOUND.entrance.colliders,...CIVIC_WEST_COMPOUND.fence.colliders,...CIVIC_WEST_COMPOUND.plants.flatMap(p=>p.colliders),{id:CIVIC_WEST_COMPOUND.rail.id,rings:CIVIC_WEST_COMPOUND.rail.rings,height:CIVIC_WEST_COMPOUND.rail.height,noDoor:true},...pillars,{id:'civic-south-office-fence',rings:[wall],height:f.fenceHeight,noDoor:true},...civicParkingShadeColliders(),{id:'civic-roadside-tree',rings:[ring],height:t.height,noDoor:true},{id:'civic-roadside-stair-turret',rings:[outline],height:turret.height,noDoor:true}];
  }
  return treeCollider;
}

// A public-road photo stop; no ministry admission or official services implied.
export const CIVIC_ROADSIDE_WALK=[[-.196350,5.551355],[-.196251,5.5515475],[-.196152,5.551740]];
export const CIVIC_ROADSIDE_ACTIVITIES=[VALCO_MAIN_FORECOURT.activity,VALCO_CLOGSAG.watch,CIVIC_FINANCE_WEST_ENVIRONMENT.publicWatch,KINBU_NEIGHBOUR.activity,KINBU_BEND.activity,{id:'civic-south-office-photo',kind:'photo',label:'View the Starlets office frontage',position:CIVIC_SOUTH_FRONTAGE.photo,target:CIVIC_SOUTH_FRONTAGE.target,elevation:0,text:'The red piers, louvred windows and Hedge Pensions Trust sign follow August2024 imagery. The original map labels this plate Civil Service Polyclinic; present co-tenancy and public admission remain unverified. View it from the public pavement.'},{id:'civic-roadside-frontage-photo',kind:'photo',label:'Photograph the Starlets civic frontage',position:CIVIC_ROADSIDE_WALK[1],target:[-.19662,5.55163],elevation:CIVIC_RAISED_WALKS[0].frame.height,text:'The office courtyard, low screened annex and adjoining employment wing are reconstructed from August2024 street imagery. Current appearance and some map labels remain unverified. This is a public-road viewing stop.'}];

for(const board of CIVIC_ACCESS_BOARDS)CIVIC_ROADSIDE_ACTIVITIES.push({
  id:'civic-access-read:'+board.id,kind:'watch',label:'Read the roadside notice',
  position:board.readPosition,target:board.position,elevation:board.readElevation,
  text:'Roadside notice: '+board.lines.join('. ')+'. Continue exploring the public street; official compound admission is not provided here.'
});

export function civicParkingShadeColliders(){
  const square=(p,width)=>{const r=width/2;return [[-r,-r],[r,-r],[r,r],[-r,r],[-r,-r]].map(([x,y])=>offsetMetres(p,x,y));};
  return CIVIC_PARKING_SHADES.flatMap(s=>[{id:'civic-shade-roof:'+s.sourceId,rings:s.rings,minHeight:s.roofBottom,height:s.roofTop,noDoor:true},...s.posts.map((p,i)=>({id:'civic-shade-post:'+s.sourceId+':'+i,rings:[square(p,s.postWidth)],height:s.roofBottom,noDoor:true}))]);
}

export const CIVIC_INTERIOR_FRAME=CIVIC_INTERIOR_FRONTAGE.frame;
export const CIVIC_INTERIOR_NAVIGATION=CIVIC_INTERIOR_FRONTAGE.navigation;
export function civicInteriorPoint(x,z){const f=CIVIC_INTERIOR_FRAME,a=f.rotation*Math.PI/180;return offsetMetres(f.position,x*Math.cos(a)+z*Math.sin(a),x*Math.sin(a)-z*Math.cos(a));}
let interiorColliderCache;
function interiorColliders(){
 if(!interiorColliderCache){const f=CIVIC_INTERIOR_FRONTAGE;
  interiorColliderCache=[{id:'civic:'+f.sourceId,rings:f.bodyRings,height:f.wallHeight+f.roofRise,noDoor:true},{id:'civic-interior-roof',rings:f.roofRings,minHeight:f.wallHeight,height:f.roofTop,noDoor:true},...f.columns.map((c,i)=>({id:'civic-interior-column:'+i,rings:[Array.from({length:6},(_,j)=>{const a=j*Math.PI*2/5;return civicInteriorPoint(c.x+Math.sin(a)*f.columnBaseRadius,c.z+Math.cos(a)*f.columnBaseRadius);})],height:f.porchHeight+f.columnHeight,noDoor:true}))];
  interiorColliderCache.push(...CIVIC_REAR_TREES.map(t=>({id:'civic-rear-tree:'+t.id,rings:[Array.from({length:7},(_,i)=>{const a=i*Math.PI/3;return offsetMetres(t.position,Math.sin(a)*t.trunkRadius,-Math.cos(a)*t.trunkRadius);})],height:t.height*.75,noDoor:true})));
 }return interiorColliderCache;
}
CIVIC_ROADSIDE_ACTIVITIES.push({id:'interior-ministry-facade-photo',kind:'photo',label:'View the Interior Ministry colonnade',position:CIVIC_INTERIOR_FRONTAGE.photo,target:CIVIC_INTERIOR_FRONTAGE.target,elevation:0,text:'Grey columns and white balustrades follow a dated2017 facade photograph, also published by the Ministry in2019. July2026 photos show only parts of the compound. Dimensions and current full frontage remain unverified; no official service or public admission is implied.'});

CIVIC_ROADSIDE_ACTIVITIES.push({id:'civic-west-street-watch',kind:'watch',label:'Watch the tree-lined civic street',...CIVIC_WEST_STREET.photo,text:'Watch the public Starlets frontage from the concrete pavement. Fence, bare tree verge and palms follow August2024 street imagery; tree-covered extents, species and dimensions remain estimates. Official compound admission is not provided. Stop watching when you choose to continue.'});

CIVIC_ROADSIDE_ACTIVITIES.push({id:'starlets-west-office-photo',kind:'photo',label:'View the white and blue Starlets frontage',...CIVIC_WEST_OFFICE.photo,elevation:.035,text:'The four-storey white/blue facade, booth, kiosk and low red-roof shop follow August2024 imagery. Native map labels and dated shop signs do not establish current tenants. View the closed compounds from the public street; no official admission is provided.'});

CIVIC_ROADSIDE_ACTIVITIES.push({id:'valco-service-frontage-photo',kind:'photo',label:'View the Valco Drive service compound',...CIVIC_VALCO_COMPOUND.photo,elevation:0,text:'Low pale service wings, green fascia and the shade-tree entrance follow January2016 Street View and undated overhead roof context. Present condition, exact gates and individual tenants remain unverified. View from the road edge; no official service or public admission is provided.'});

CIVIC_ROADSIDE_ACTIVITIES.push({id:'valco-roadside-watch',kind:'watch',label:'Watch Valco Drive',...CIVIC_VALCO_ROADSIDE.photo,text:'Watch the public roadside from the paved apron. Interlocking ground, low kerb and covered drain follow January2016 street imagery and undated overhead context. Current extent, parking arrangements and drainage capacity are unverified. Stop watching whenever you choose; no private admission is provided.'});

CIVIC_ROADSIDE_ACTIVITIES.push({id:'valco-southwest-watch',kind:'watch',label:'Watch the southwestern Valco frontage',...CIVIC_VALCO_SOUTHWEST_ROADSIDE.photo,text:'Watch from the public paved apron beside the covered drain and pale lattice boundary. The reconstruction follows January2016 street imagery and canopy-obscured overhead context; extents and dimensions are estimated, current conditions unverified. Stop watching whenever you choose. No private admission, parking allocation or official service is provided.'});

CIVIC_ROADSIDE_ACTIVITIES.push({id:"finance-drive-frontage-watch",kind:"watch",label:"View the Finance Drive frontage",...CIVIC_FINANCE_FRONTAGE.photo,text:"View the low office wing and pale lattice boundary from the public footway. This reconstruction follows January2016 imagery; dimensions, cover positions and current conditions remain unverified. The visible shallow channel does not certify the below-road invert or drainage capacity. Stop watching whenever you choose. No private compound admission is provided."});

CIVIC_ROADSIDE_ACTIVITIES.push({id:"finance-low-frontage-watch",kind:"watch",label:"View the old Finance Drive frontage",...CIVIC_FINANCE_LOW.photo,text:"View the low gable,perforated boundary and forked shade tree from the public apron. January2016/undated estimates: the old PHARMACY inscription is not a current business or medical service. Tree position,slabs,roof appearance/current conditions unverified. Stop watching when you choose. No private admission."});
