import {prepareFinanceGateFurniture} from './civic-finance-gate-furniture.mjs';
import {prepareFinancePole} from './civic-finance-pole.mjs';
import {prepareFinanceGuardBase} from './civic-finance-guard-base.mjs';
import {prepareFinanceCoverRelief} from './civic-finance-cover-relief.mjs';
import {prepareFinanceBoundaryNature} from './civic-finance-boundary-nature.mjs';
import {prepareFinanceBoundaryGround} from './civic-finance-boundary-ground.mjs';
import {prepareFinanceCompoundWall} from './civic-finance-compound-wall.mjs';
import {prepareFinanceNorthCanopy} from './civic-finance-north-canopy.mjs';
import {prepareFinanceGuardhouse} from './civic-finance-guardhouse.mjs';
import {prepareFinanceCloseGround} from './civic-close-ground.mjs';
import {prepareFinanceWesternNature} from './civic-west-nature.mjs';
import {prepareFinanceWesternEnvironment} from './civic-west-environment.mjs';
import {prepareCivicNativeRoofContext} from './civic-native-roof-context.mjs';
import {prepareNativeSteppedFlatRoof} from './civic-native-stepped-flat.mjs';
import {prepareFinanceWestFacades} from './civic-finance-west-facades.mjs';
import {prepareFinanceCloseSign} from './civic-close-street-sign.mjs';
import {prepareCloseShelter} from './civic-close-shelter.mjs';
import {prepareCloseScreenOffice} from './civic-close-screen-office.mjs';
import {prepareLowFrontage} from './civic-low-frontage.mjs';
import {prepareOppositeOffice} from './civic-opposite-office.mjs';
import {prepareFinanceFrontage} from './civic-finance-frontage.mjs';
import {prepareNativeHipRoof,prepareNativeGableRoof,prepareNativeMonoRoof,prepareNativeFlatRoof,prepareNativeSectionedRoof} from './native-hip-roof.mjs';
import {prepareCivicSolarLamp,prepareCivicAccessBoard,prepareCivicCompoundSign,prepareCivicUtilityPole} from './civic-street-geometry.mjs';
import {prepareCivicPavement,prepareCivicPlants} from './civic-frontage-geometry.mjs';
import {prepareCivicEntrance,prepareCivicFence} from './civic-entrance-geometry.mjs';
import {prepareCivicCourtMarkings} from './civic-court-geometry.mjs';
import {prepareCivicWaterTower} from './civic-water-tower.mjs';
import {prepareCivicRoofArray} from './civic-roof-equipment.mjs';
import {prepareCivicBarGate} from './civic-bar-gate.mjs';
import {prepareCivicLatticeBoundary} from './civic-lattice-boundary.mjs';
import {prepareCivicRoadsideDrain} from './civic-roadside-drain.mjs';
import {prepareCivicWestOffice} from './civic-west-office.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {CIVIC_BUILDINGS,CIVIC_ROADS} from '../../public/game/independence-neighbourhood-map.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';

const root=new URL('../../',import.meta.url);
const survey=JSON.parse(readFileSync(new URL('docs/realism/osu-civic-roadside-survey.json',root)));
function strip(a,b,width){
  const dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,len=Math.hypot(dx,dy);
  if(len<.01)throw Error('Degenerate frontage strip');
  const nx=-dy/len*width/2,ny=dx/len*width/2;
  return [offsetMetres(a,nx,ny),offsetMetres(b,nx,ny),offsetMetres(b,-nx,-ny),offsetMetres(a,-nx,-ny),offsetMetres(a,nx,ny)];
}
// Bake small local ground patches only. Exact native plates/holes are exclusions;
// nothing is clipped or surveyed in the gameplay frame loop.
const obstacles=[...CIVIC_BUILDINGS.map(b=>b.rings),...CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((b,i)=>[strip(r.coordinates[i],b,roadWidth(r.class)+.4)]))];
const squareMetres=rings=>Math.abs(rings[0].slice(1).reduce((sum,p,i)=>sum+(rings[0][i][0]-rings[0][0][0])*(p[1]-rings[0][0][1])-(p[0]-rings[0][0][0])*(rings[0][i][1]-rings[0][0][1]),0)/2)*110800*111320;
const surfaces=survey.surfaces.flatMap(s=>pc.difference([strip(s.a,s.b,s.width)],...obstacles).filter(rings=>squareMetres(rings)>=2).map((rings,i)=>({id:s.id+'-'+i,kind:s.kind,rings})));
const tree=survey.exteriorTree;
if(CIVIC_BUILDINGS.some(b=>areaInside(tree.position,b.rings)))throw Error('Tree trunk inside native building');
const t=survey.stairTurret,b=CIVIC_BUILDINGS.find(b=>b.id===t.sourceId),a=b.rings[0][t.faceIndex],end=b.rings[0][t.faceIndex+1];
const mid=a.map((v,k)=>(v+end[k])/2),dx=(end[0]-a[0])*110800,dy=(end[1]-a[1])*111320,length=Math.hypot(dx,dy);
let nx=-dy/length,ny=dx/length;if(areaInside(offsetMetres(mid,nx,ny),b.rings)){nx=-nx;ny=-ny;}
const turret={...t,position:offsetMetres(mid,-nx*t.centerInset,-ny*t.centerInset)};
const southSeed=survey.southFrontage,southBuilding=CIVIC_BUILDINGS.find(b=>b.id===southSeed.sourceId),southRing=southBuilding.rings[0];
const SA=southRing[southSeed.frontEdgeIndex],SB=southRing[southSeed.frontEdgeIndex+1],sdx=(SB[0]-SA[0])*110800,sdy=(SB[1]-SA[1])*111320,slen=Math.hypot(sdx,sdy);
let sx=-sdy/slen,sy=sdx/slen;const smid=SA.map((v,k)=>(v+SB[k])/2);if(areaInside(offsetMetres(smid,sx,sy),southBuilding.rings)){sx=-sx;sy=-sy;}
const south={...southSeed,a:offsetMetres(SA,sx*southSeed.outset,sy*southSeed.outset),b:offsetMetres(SB,sx*southSeed.outset,sy*southSeed.outset),normal:[sx,sy]};
const along=(t,out)=>offsetMetres(SA.map((v,k)=>v+(SB[k]-v)*t),sx*out,sy*out);
south.posts=southSeed.postFractions.map(t=>along(t,southSeed.outset));
south.photo=along(southSeed.publicPhotoFraction,southSeed.outset+1.8);south.target=along(.5,-1);south.gate=along(southSeed.gateFraction,southSeed.outset);
for(const [id,out,width]of [['south-public-path',southSeed.outset+1.8,southSeed.publicPathWidth],['south-inner-apron',2.5,3]]){
  const rings=pc.difference([strip(along(0,out),along(1,out),width)],...obstacles);
  for(const [i,polygon]of rings.entries())if(squareMetres(polygon)>=2)surfaces.push({id:id+'-'+i,kind:'paving',rings:polygon});
}
const shades=CIVIC_BUILDINGS.filter(b=>b.family==='civic-parking-shade').map(b=>{
  const r=b.rings[0],count=Math.max(2,Math.ceil(Math.hypot((r[1][0]-r[0][0])*110800,(r[1][1]-r[0][1])*111320)/9)),posts=[];
  for(const v of [.06,.94])for(let j=0;j<=count;j++){
    const u=.04+.92*j/count,A=r[0].map((n,k)=>n+(r[1][k]-n)*u),B=r[3].map((n,k)=>n+(r[2][k]-n)*u);posts.push(A.map((n,k)=>n+(B[k]-n)*v));
  }
  return {sourceId:b.id,rings:b.rings,roofBottom:b.wallHeight,roofTop:b.wallHeight+b.roofRise,posts,postWidth:.16};
});
// A native-contour recess allows the photographed colonnade to have real depth.
// All placement is an explicit estimate; a navigable model is not public admission.
const interiorSeed=survey.interiorFrontage,interiorBuilding=CIVIC_BUILDINGS.find(b=>b.id===interiorSeed.sourceId),ir=interiorBuilding.rings[0];
let IA=ir[interiorSeed.frontEdgeIndex],IB=ir[interiorSeed.frontEdgeIndex+1];
let idx=(IB[0]-IA[0])*110800,idy=(IB[1]-IA[1])*111320,ilen=Math.hypot(idx,idy),inward=[idy/ilen,-idx/ilen];
if(!areaInside(offsetMetres(IA.map((v,k)=>(v+IB[k])/2),...inward),interiorBuilding.rings)){
 [IA,IB]=[IB,IA];idx=-idx;idy=-idy;inward=[-inward[0],-inward[1]];
}
const inner=(u,v)=>offsetMetres(IA.map((n,k)=>n+(IB[k]-n)*u),inward[0]*v,inward[1]*v);
const cut=[inner(-.002,-.05),inner(1.002,-.05),inner(1.002,interiorSeed.recess),inner(-.002,interiorSeed.recess),inner(-.002,-.05)];
const body=pc.difference(interiorBuilding.rings,[cut]);if(body.length!==1)throw Error('Interior recess must retain one native body');
const frame={id:'interior-ministry-veranda',name:'Interior Ministry estimated veranda',position:inner(.5,0),rotation:Math.atan2(idy,idx)*180/Math.PI,width:ilen+3,depth:9,height:interiorBuilding.wallHeight};
const navigation={surfaces:[{x:0,z:interiorSeed.recess/2,w:ilen-.4,d:interiorSeed.recess,y:interiorSeed.porchHeight,base:0,kind:'platform'}],solids:[]};
for(let i=0;i<interiorSeed.stairCount;i++)navigation.surfaces.push({x:0,z:-interiorSeed.stairRun+(i+.5)*interiorSeed.stairRun/interiorSeed.stairCount,w:interiorSeed.entryWidth,d:interiorSeed.stairRun/interiorSeed.stairCount,y:interiorSeed.porchHeight*(i+1)/interiorSeed.stairCount,base:0,kind:'step'});
for(const side of [-1,1])navigation.solids.push({x:side*(ilen+interiorSeed.entryWidth)/4,z:interiorSeed.frontInset,w:(ilen-interiorSeed.entryWidth)/2,d:.16,base:interiorSeed.porchHeight,top:interiorSeed.porchHeight+interiorSeed.railHeight});
const columns=interiorSeed.columnPairFractions.flatMap(t=>[-1,1].map(side=>({x:(t-.5)*ilen+side*interiorSeed.pairSeparation/2,z:interiorSeed.frontInset})));
if(columns.length!==interiorSeed.columnCount)throw Error('Interior paired-column count mismatch');
const interior={...interiorSeed,wallHeight:interiorBuilding.wallHeight,roofRise:interiorBuilding.roofRise,roofTop:interiorBuilding.wallHeight+.1+interiorBuilding.roofRise,frame,length:ilen,bodyRings:body[0],roofRings:interiorBuilding.rings,columns,navigation,photo:inner(.5,-9),target:inner(.5,1),inward};
// Shared frame uses the same geographic point convention as precinct navigation.
for(const s of navigation.surfaces){const a=frame.rotation*Math.PI/180,x=s.x,z=s.z;const center=offsetMetres(frame.position,x*Math.cos(a)+z*Math.sin(a),x*Math.sin(a)-z*Math.cos(a));if(s.kind==='platform'&&!areaInside(center,interiorBuilding.rings))throw Error('Veranda outside native contour');}
const apron=pc.difference([strip(inner(0,-4.5),inner(1,-4.5),9)],...obstacles);
for(const [i,rings]of apron.entries())if(squareMetres(rings)>=2)surfaces.push({id:'interior-front-earth-'+i,zone:'east-north',kind:'earth',rings});
const rear=survey.rearBlock;
const rearPaths=rear.pathSeeds.flatMap(s=>{const joined=pc.union(...s.coordinates.slice(1).map((p,i)=>[strip(s.coordinates[i],p,s.width)]));return pc.difference(joined,...obstacles).filter(r=>squareMetres(r)>=.5).map((rings,i)=>({id:s.id+'-'+i,zone:s.zone,kind:s.kind,rings}));});
for(const s of rear.surfaceSeeds){
 const cutouts=[...obstacles,...surfaces.map(s=>s.rings),...rearPaths.map(s=>s.rings)];
 for(const [i,rings]of pc.difference(s.rings,...cutouts).entries())if(squareMetres(rings)>=1)surfaces.push({id:s.id+'-'+i,zone:s.zone,kind:s.kind,rings});
}
surfaces.push(...rearPaths);
const rearTrees=rear.trees;
for(const tree of rearTrees){
 if(CIVIC_BUILDINGS.some(b=>areaInside(tree.position,b.rings)))throw Error('Rear tree trunk inside native building: '+tree.id);
 if(CIVIC_ROADS.some(r=>r.coordinates.slice(1).some((p,i)=>areaInside(tree.position,[strip(r.coordinates[i],p,roadWidth(r.class)+.8)]))))throw Error('Rear tree trunk inside road: '+tree.id);
}
// Native roof observations use exact ridge planes instead of height samples on
// generic triangles. The clipping/closure work stays in this offline builder.
const rearRoofContext=prepareCivicNativeRoofContext(survey.financeCloseRearRoofContext.roofs,CIVIC_BUILDINGS);
// Supersede the earlier uniform roof context only where the closer dated view
// binds a high northern spur and low crossbar. Keep its original native owner
// and roof-context lineage, with per-section body/collision tops.
const westBodySeed=survey.financeWesternBodies;
const westStep=prepareNativeSteppedFlatRoof(CIVIC_BUILDINGS.find(b=>b.id===westBodySeed.step.sourceId),westBodySeed.step);
const oldStepContext=rearRoofContext.roofs.find(r=>r.sourceId===westStep.sourceId);
if(!oldStepContext)throw Error('Western stepped body lost its earlier native roof lineage');
rearRoofContext.roofs=rearRoofContext.roofs.map(r=>r.sourceId===westStep.sourceId?{...r,...westStep,
 contextId:r.contextId,previousUniformContextSuperseded:true,collisionTopMetres:westStep.wallHeight+.1,
 referenceIds:[...new Set([...r.referenceIds,...westStep.referenceIds])].sort()}:r);
rearRoofContext.counts.surfaceTriangles=rearRoofContext.roofs.reduce((n,r)=>n+r.surfaceTriangles.length,0);
rearRoofContext.counts.capTriangles=rearRoofContext.roofs.reduce((n,r)=>n+r.capTriangles.length,0);
rearRoofContext.counts.rawTriangleVertices=3*(rearRoofContext.counts.surfaceTriangles+rearRoofContext.counts.capTriangles);
if(rearRoofContext.counts.rawTriangleVertices>768)throw Error('Roof context aggregate allowance exceeded');
const westFacades=prepareFinanceWestFacades(westBodySeed.facades,CIVIC_BUILDINGS);
const rearRoofIds=new Set(rearRoofContext.sourceIds);
const preparedRoofs=CIVIC_BUILDINGS.filter(b=>(b.preparedHip||b.preparedRoof)&&!rearRoofIds.has(b.id)).map(b=>{
 if(b.roofSections)return prepareNativeSectionedRoof(b);
 if(b.roof==='hip')return prepareNativeHipRoof(b);
 if(b.roof==='gable')return prepareNativeGableRoof(b);
 if(b.roof==='mono')return prepareNativeMonoRoof(b);
 if(b.roof==='flat')return prepareNativeFlatRoof(b);
 throw Error('Unsupported observed native roof: '+b.id+' / '+b.roof);
});
preparedRoofs.push(...rearRoofContext.roofs);
const west=survey.westCompound;
const street=survey.westStreet;
const entrance=prepareCivicEntrance({...west.entrance,position:offsetMetres(turret.position,nx*west.entrance.outwardFromTurret,ny*west.entrance.outwardFromTurret),heading:Math.atan2(nx,ny)*180/Math.PI});
preparedRoofs.push(prepareNativeGableRoof(CIVIC_BUILDINGS.find(b=>b.id===west.annex.sourceId)));
// Preserve the source/native mismatch instead of moving a road to fit a photo.
// The bare verge is safe to construct; the curved paved apron is held below.
const corner=survey.cornerReview;
const cornerPaving=pc.difference(corner.pavingTraceRings,...obstacles);
const areaTotal=polygons=>polygons.reduce((n,r)=>n+squareMetres(r),0);
const cornerReview={referenceId:corner.referenceId,pavingTraceAreaM2:areaTotal([corner.pavingTraceRings]),pavingRetainedAreaM2:areaTotal(cornerPaving),pavingRendered:false,reason:corner.pavingStatus};
if(cornerReview.pavingRetainedAreaM2>1)throw Error('Re-review held corner paving: native clearance changed');
const verge=corner.bareVerge;
for(const [i,rings]of pc.difference(verge.rings,...obstacles,...surfaces.map(s=>s.rings)).entries()){
 if(squareMetres(rings)>=1)surfaces.push({id:verge.id+'-'+i,kind:verge.kind,zone:verge.zone,rings,referenceId:corner.referenceId,dimensionsEstimated:true});
}
const baseWalkRings=new Map(survey.raisedPavements.surfaceIds.map(id=>[id,surfaces.find(s=>s.id===id).rings]));
const turnSegments=west.path.coordinates.slice(1).map((p,i)=>strip(west.path.coordinates[i],p,west.path.width));
// Fill the outer wedges at bends. Merely unioning square-ended strips leaves
// tooth-like notches between their offset edges even though centres connect.
const turnJoins=west.path.coordinates.slice(1,-1).flatMap((p,i)=>[
 [[p,turnSegments[i][1],turnSegments[i+1][0],p]],
 [[p,turnSegments[i][2],turnSegments[i+1][3],p]]
]);
const turn=pc.difference(pc.union(...turnSegments.map(r=>[r]),...turnJoins),...obstacles);
const westWalk=surfaces.find(s=>s.id===west.path.connectTo),joined=pc.union(westWalk.rings,...turn);
if(joined.length!==1)throw Error('Western return pavement must remain connected to the public run');
westWalk.rings=joined[0];
const partitioned=surfaces.flatMap(s=>s===westWalk?[s]:pc.difference(s.rings,westWalk.rings).map((rings,i)=>({...s,id:i?s.id+'-cut-'+i:s.id,rings})));
surfaces.splice(0,surfaces.length,...partitioned);
const streetSegments=street.walk.coordinates.slice(1).map((p,i)=>strip(street.walk.coordinates[i],p,street.walk.width));
const streetJoins=street.walk.coordinates.slice(1,-1).flatMap((p,i)=>[
 [[p,streetSegments[i][1],streetSegments[i+1][0],p]],[[p,streetSegments[i][2],streetSegments[i+1][3],p]]
]);
const streetWalks=pc.difference(pc.union(...streetSegments.map(r=>[r]),...streetJoins),...obstacles,...surfaces.map(s=>s.rings)).filter(r=>squareMetres(r)>=1).map((rings,i)=>({id:street.walk.id+'-'+i,zone:'west-north',kind:'paving',rings,referenceId:street.referenceId,dimensionsEstimated:true}));
if(streetWalks.length!==1)throw Error('Western concrete street path must remain one connected piece');
surfaces.push(...streetWalks);
for(const [i,rings]of pc.difference(street.verge.rings,...obstacles,...surfaces.map(s=>s.rings)).entries())if(squareMetres(rings)>=1)surfaces.push({id:street.verge.id+'-'+i,kind:'earth',zone:'west-north',rings,referenceId:street.referenceId,dimensionsEstimated:true});
const entranceAngle=entrance.heading*Math.PI/180,apronSeed=west.entranceGround;
const entranceApron=[apronSeed.outlineLocalMetres.map(([x,z])=>offsetMetres(entrance.position,x*Math.cos(entranceAngle)+z*Math.sin(entranceAngle),-x*Math.sin(entranceAngle)+z*Math.cos(entranceAngle)))];
for(const [i,rings]of pc.difference(entranceApron,...obstacles,...surfaces.map(s=>s.rings)).entries())if(squareMetres(rings)>=1)surfaces.push({id:apronSeed.id+'-'+i,kind:'earth',zone:'west-north',rings,referenceId:entrance.referenceId,dimensionsEstimated:true});
for(const [i,rings]of pc.difference(west.plantingGround.rings,...obstacles,...surfaces.map(s=>s.rings)).entries())if(squareMetres(rings)>=1)surfaces.push({id:west.plantingGround.id+'-'+i,kind:'grass',zone:'west-north',rings,referenceId:west.referenceId,dimensionsEstimated:true});
const raisedWalks=survey.raisedPavements.surfaceIds.map(id=>prepareCivicPavement(surfaces.find(s=>s.id===id),survey.surfaces.find(p=>id===p.id+'-0'),survey.raisedPavements.height,id===west.path.connectTo?west.referenceId:survey.raisedPavements.referenceId,baseWalkRings.get(id)));
raisedWalks.push(...streetWalks.map(s=>prepareCivicPavement(s,{...street.walk,a:street.walk.coordinates[0],b:street.walk.coordinates.at(-1)},street.walk.height,street.referenceId)));
const westPlants=prepareCivicPlants(west.plants);
const streetPlants=prepareCivicPlants(street.plants);
for(const plant of [...westPlants,...streetPlants])for(const c of plant.colliders){if(obstacles.some(p=>pc.intersection(c.rings,p).length)||raisedWalks.some(w=>pc.intersection(c.rings,w.rings).length))throw Error('Plant stem inside native road/building or public pavement: '+c.id);}
const rail={...west.rail,rings:[strip(west.rail.a,west.rail.b,west.rail.width)]};
const fenceSeed=west.fence,fenceBuilding=CIVIC_BUILDINGS.find(b=>b.id===fenceSeed.sourceId),FA=fenceBuilding.rings[0][fenceSeed.faceIndex],FB=fenceBuilding.rings[0][fenceSeed.faceIndex+1];
const fx=(FB[0]-FA[0])*110800,fy=(FB[1]-FA[1])*111320,fl=Math.hypot(fx,fy),fm=FA.map((v,k)=>(v+FB[k])/2);let fn=[-fy/fl,fx/fl];if(areaInside(offsetMetres(fm,...fn),fenceBuilding.rings))fn=fn.map(v=>-v);
const fencePoint=f=>offsetMetres(FA.map((v,k)=>v+(FB[k]-v)*f),fn[0]*fenceSeed.outset,fn[1]*fenceSeed.outset);
const fence=prepareCivicFence({...fenceSeed,a:fenceSeed.coordinates?.[0]||fencePoint(fenceSeed.fractions[0]),b:fenceSeed.coordinates?.at(-1)||fencePoint(fenceSeed.fractions[1])});
for(const element of [entrance,fence])for(const collider of element.colliders){
 if(raisedWalks.some(w=>pc.intersection(collider.rings,w.rings).length)||obstacles.slice(CIVIC_BUILDINGS.length).some(r=>pc.intersection(collider.rings,r).length))throw Error('Entrance/fence overlaps public paving or native road: '+collider.id);
 if(CIVIC_BUILDINGS.some(b=>pc.intersection(collider.rings,b.rings).length))throw Error('Entrance/fence overlaps native building: '+collider.id);
}
const westCompound={referenceId:west.referenceId,annex:west.annex,path:west.path,plants:westPlants,rail,entrance,fence};
const westStreet={referenceId:street.referenceId,walk:street.walk,plants:streetPlants,photo:street.photo,dimensionsEstimated:true,currentConditionAccepted:false};
const solarLamps=survey.solarStreetlights.map(prepareCivicSolarLamp);
for(const lamp of solarLamps)if(CIVIC_BUILDINGS.some(b=>areaInside(lamp.position,b.rings))||obstacles.slice(CIVIC_BUILDINGS.length).some(r=>areaInside(lamp.position,r)))throw Error('Solar pole inside native road/building: '+lamp.id);
const accessBoards=survey.accessBoards.map(prepareCivicAccessBoard);
for(const board of accessBoards)if(obstacles.some(r=>areaInside(board.position,r)))throw Error('Access board pole inside native road/building: '+board.id);
const courtSeed=survey.northCourt;
const courtSurfaces=pc.difference(courtSeed.rings,...obstacles,...surfaces.map(s=>s.rings)).filter(r=>squareMetres(r)>=1).map((rings,i)=>({id:courtSeed.id+'-'+i,kind:'paving',materialKind:'asphalt',color:'#a4a597',zone:courtSeed.zone,rings,referenceId:courtSeed.referenceId,dimensionsEstimated:true}));
surfaces.push(...courtSurfaces);
const northCourt={...prepareCivicCourtMarkings(courtSeed,courtSurfaces),surfaceIds:courtSurfaces.map(s=>s.id),sourceAreaM2:areaTotal([courtSeed.rings]),retainedAreaM2:areaTotal(courtSurfaces.map(s=>s.rings)),lowerRowStatus:courtSeed.lowerRowStatus};
const towerSeed=survey.waterTower;
const waterTower=prepareCivicWaterTower({...towerSeed,position:offsetMetres(turret.position,dx/length*towerSeed.tangentFromTurret+nx*towerSeed.outwardFromTurret,dy/length*towerSeed.tangentFromTurret+ny*towerSeed.outwardFromTurret),axis:[dx/length,dy/length],normal:[nx,ny]});
for(const c of waterTower.colliders){
 if(obstacles.some(p=>pc.intersection(c.rings,p).length)||raisedWalks.some(w=>pc.intersection(c.rings,w.rings).length))throw Error('Water tower overlaps a native record or public paving: '+c.id);
 if(entrance.colliders.some(p=>pc.intersection(c.rings,p.rings).length&&c.minHeight<p.height&&c.height>p.minHeight))throw Error('Water tower overlaps entrance booth: '+c.id);
}
// The dated source shows bare earth around the feet, not lawn or a raised slab.
// Partition the authored grass before adding the small native-clipped patch.
const towerGroundPoint=(x,z)=>offsetMetres(waterTower.position,waterTower.axis[0]*x+waterTower.normal[0]*z,waterTower.axis[1]*x+waterTower.normal[1]*z);
const halfGroundWidth=towerSeed.frameWidth/2+towerSeed.groundMargin,halfGroundDepth=towerSeed.frameDepth/2+towerSeed.groundMargin;
const towerGroundRing=[towerGroundPoint(-halfGroundWidth,-halfGroundDepth),towerGroundPoint(halfGroundWidth,-halfGroundDepth),towerGroundPoint(halfGroundWidth,halfGroundDepth),towerGroundPoint(-halfGroundWidth,halfGroundDepth),towerGroundPoint(-halfGroundWidth,-halfGroundDepth)];
const towerGround=pc.difference([towerGroundRing],...obstacles,...surfaces.filter(s=>s.kind!=='grass').map(s=>s.rings)).filter(r=>squareMetres(r)>=.1);
const partitionedTowerGround=surfaces.flatMap(s=>s.kind!=='grass'?[s]:pc.difference(s.rings,...towerGround).map((rings,i)=>({...s,id:i?s.id+'-tower-cut-'+i:s.id,rings})));
surfaces.splice(0,surfaces.length,...partitionedTowerGround,...towerGround.map((rings,i)=>({id:towerSeed.id+'-earth-'+i,zone:towerSeed.zone,kind:'earth',rings,referenceId:towerSeed.referenceId,dimensionsEstimated:true})));
const officeSeed=survey.westOffice,westOffice=prepareCivicWestOffice(officeSeed,CIVIC_BUILDINGS.find(b=>b.id===officeSeed.sourceId));
for(const seed of [officeSeed.ground,officeSeed.verge]){
 const ring=strip(seed.a,seed.b,seed.width);
 for(const [i,rings]of pc.difference([ring],...obstacles,...surfaces.map(s=>s.rings)).entries())if(squareMetres(rings)>=.1)surfaces.push({id:officeSeed.id+'-'+seed.kind+'-'+i,zone:officeSeed.zone,kind:seed.kind,rings,referenceId:officeSeed.referenceId,dimensionsEstimated:true});
}
for(const c of westOffice.colliders)if(obstacles.some(p=>pc.intersection(c.rings,p).length))throw Error('Western office detail overlaps native building/road: '+c.id);
const valcoSeed=survey.valcoCompound,valcoPlants=prepareCivicPlants([valcoSeed.tree]);
const boothReviewFile='docs/realism/valco-pwd-booth-review.json';
const boothReview=JSON.parse(readFileSync(new URL(boothReviewFile,root)));
const booth=boothReview.booth;
const boothFront=booth.front;
const boothHeading=booth.intoCompound*Math.PI/180;
const boothBack=boothFront.map(p=>offsetMetres(p,Math.sin(boothHeading)*booth.depth,Math.cos(boothHeading)*booth.depth));
const boothRing=[...boothFront,...boothBack.slice().reverse(),boothFront[0]];
const boothSolid={id:valcoSeed.id+':gate-booth',rings:[boothRing],height:booth.wallHeight+booth.rise,noDoor:true};
const gateBooth={...booth,solid:boothSolid};
const treeBed=[Array.from({length:13},(_,i)=>offsetMetres(valcoSeed.tree.position,Math.sin(i*Math.PI/6)*valcoSeed.tree.bedRadius,Math.cos(i*Math.PI/6)*valcoSeed.tree.bedRadius))];
const valcoPaving=pc.difference(valcoSeed.groundRings,treeBed,boothSolid.rings,...obstacles,...surfaces.map(s=>s.rings)).filter(r=>squareMetres(r)>=.1);
for(const [i,rings]of valcoPaving.entries())surfaces.push({id:valcoSeed.id+'-paving-'+i,zone:valcoSeed.zone,kind:'paving',materialKind:valcoSeed.materialKind,color:valcoSeed.groundColour,rings,referenceId:valcoSeed.referenceId,dimensionsEstimated:true});
for(const [i,rings]of pc.difference(treeBed,...obstacles,...surfaces.map(s=>s.rings)).entries())if(squareMetres(rings)>=.1)surfaces.push({id:valcoSeed.id+'-earth-'+i,zone:valcoSeed.zone,kind:'earth',rings,referenceId:valcoSeed.referenceId,dimensionsEstimated:true});
for(const plant of valcoPlants)for(const c of plant.colliders)if(obstacles.some(p=>pc.intersection(c.rings,p).length))throw Error('Valco tree trunk overlaps native record or road: '+c.id);
const gateSurveyFile='docs/realism/valco-pwd-gate-review.json';
const gateSurvey=JSON.parse(readFileSync(new URL(gateSurveyFile,root)));
const boundarySeed=valcoSeed.boundary;
const treeObstacles=valcoPlants.flatMap(plant=>plant.colliders.map(collider=>collider.rings));
function prepareValcoGate(role,fit,wallLengths){
 const angle=fit.heading*Math.PI/180,normal=[Math.sin(angle),Math.cos(angle)],axis=[-normal[1],normal[0]];
 const at=(u,v)=>offsetMetres(fit.position,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
 const id=valcoSeed.id+(role==='in'?'':':out');
 const walls=[],gateLeaves=[],gatePosts=[];
 for(const [i,side] of [-1,1].entries()){
  const halfWidth=fit.width/2,hinge=at(side*halfWidth,0),swing=boundarySeed.leafAngle*Math.PI/180;
  const length=halfWidth-.25,leafEnd=at(side*(halfWidth-length*Math.cos(swing)),length*Math.sin(swing));
  if(wallLengths[i]>0){
   const wallEnd=at(side*(halfWidth+wallLengths[i]),0);
   const wall={id:id+':wall:'+side,a:hinge,b:wallEnd,minHeight:0,height:boundarySeed.wallHeight,noDoor:true};
   const parts=pc.difference([strip(hinge,wallEnd,boundarySeed.wallWidth)],...obstacles,...treeObstacles);
   for(const [j,rings] of parts.entries())if(squareMetres(rings)>=.1)walls.push({...wall,id:wall.id+':clipped:'+j,rings});
  }
  gateLeaves.push({id:id+':gate:'+side,a:hinge,b:leafEnd,rings:[strip(hinge,leafEnd,.045)],minHeight:boundarySeed.gateBase,height:boundarySeed.gateHeight,noDoor:true});
  const r=boundarySeed.postWidth/2;
  gatePosts.push({id:id+':pier:'+side,position:hinge,rings:[strip(at(side*halfWidth-r,0),at(side*halfWidth+r,0),boundarySeed.postWidth)],minHeight:0,height:boundarySeed.postHeight,noDoor:true});
 }
 const colliders=[...walls,...gateLeaves,...gatePosts];
 for(const c of colliders)if([...obstacles,...treeObstacles].some(p=>pc.intersection(c.rings,p).length))throw Error('Valco boundary overlaps native record, road or tree: '+c.id);
 return {...boundarySeed,role,position:fit.position,heading:fit.heading,gateWidth:fit.width,walls,gateLeaves,gatePosts,colliders};
}
const boundary=prepareValcoGate('in',gateSurvey.inbound,[boundarySeed.wallLength,0]);
const exitBoundary=prepareValcoGate('out',gateSurvey.outbound,[0,3.8]);
const [inNorth,outSouth]=[boundary.gatePosts[1].position,exitBoundary.gatePosts[0].position];
const pedestrianNorth=boothReview.pedestrian.to;
const pierRing=strip(offsetMetres(pedestrianNorth,-.16,-.01),offsetMetres(pedestrianNorth,.16,.01),.32);
const pedestrianPier={id:valcoSeed.id+':foot-pier',position:pedestrianNorth,rings:[pierRing],height:boundarySeed.postHeight,noDoor:true};
const pedestrianLeaf={id:valcoSeed.id+':foot-gate',a:inNorth,b:pedestrianNorth,minHeight:.08,height:1.32,
 rings:[strip(inNorth,pedestrianNorth,.045)],noDoor:true};
const additions=[boothSolid,pedestrianPier,pedestrianLeaf];
for(const c of additions)if([...obstacles,...treeObstacles].some(p=>pc.intersection(c.rings,p).length))throw Error('Valco entrance detail overlaps native ground obstacle: '+c.id);
if([...boundary.colliders,...exitBoundary.colliders].some(c=>pc.intersection(c.rings,boothSolid.rings).length))throw Error('Valco booth blocks the retained driveway');
const screen={id:valcoSeed.id+':inter-gate-screen',a:pedestrianNorth,b:outSouth,minHeight:0,height:boundarySeed.wallHeight,noDoor:true};
for(const [i,rings] of pc.difference([strip(pedestrianNorth,outSouth,boundarySeed.wallWidth)],...obstacles,...treeObstacles).entries()){
 if(squareMetres(rings)<.1)continue;
 const piece={...screen,id:screen.id+':'+i,rings};
 boundary.walls.push(piece);
 boundary.colliders.push(piece);
}
const turfEdge=[pedestrianNorth,outSouth].map(p=>offsetMetres(p,-1.1,.32));
const lawnPieces=pc.difference([[pedestrianNorth,outSouth,turfEdge[1],turfEdge[0],pedestrianNorth]],...obstacles,...treeObstacles,...surfaces.map(s=>s.rings));
for(const [i,rings] of lawnPieces.entries())if(squareMetres(rings)>.2){
 surfaces.push({id:valcoSeed.id+'-gate-lawn-'+i,zone:valcoSeed.zone,kind:'grass',color:'#7d8057',rings,
  referenceId:'valco-pwd-gate-north-southeast',dimensionsEstimated:true,floorHeight:.018});
}
// Bind the photographed wall unit to its native face offline. The full cage
// envelope is shared with collision, with a genuine vertical gap below it.
const valcoFacades=valcoSeed.facades.map(f=>{
 if(!f.frontage)return f;
 const seed=f.frontage,building=CIVIC_BUILDINGS.find(b=>b.id===f.sourceId),r=building.rings[0],a=r[seed.faceIndex],b=r[seed.faceIndex+1];
 const dx=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(b[1]-a[1])*111320,length=Math.hypot(dx,dy),axis=[dx/length,dy/length],mid=a.map((v,k)=>(v+b[k])/2);
 let normal=[-axis[1],axis[0]];if(areaInside(offsetMetres(mid,...normal),building.rings))normal=normal.map(v=>-v);
 const at=(u,out)=>offsetMetres(a,axis[0]*u+normal[0]*out,axis[1]*u+normal[1]*out);
 const mounts=(seed.units||[seed]).map(mount=>{
  const width=mount.cageWidth??mount.unitWidth,height=mount.cageHeight??mount.unitHeight,depth=mount.cageDepth??mount.unitDepth,outset=depth/2+.025,position=at(mount.unitFraction*length,outset),base=mount.unitBase-(height-mount.unitHeight)/2;
  const ring=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,z])=>at(mount.unitFraction*length+x*width/2,outset+z*depth/2));
  const unit={id:mount.id||valcoSeed.id+':north-wall-cooling',position,axis,normal,base,width,height,depth,rings:[ring],minHeight:base,noDoor:true};
  for(const road of CIVIC_ROADS)for(let i=1;i<road.coordinates.length;i++)if(pc.intersection(unit.rings,[strip(road.coordinates[i-1],road.coordinates[i],roadWidth(road.class)+.4)]).length)throw Error('Valco wall unit crosses native road: '+road.id);
  return {...mount,unit};
 });
 return {...f,frontage:{...seed,length,unit:mounts[0].unit,...(seed.units?{units:mounts}:{})}};
});
const southWingSeed=valcoSeed.southernWing,southWingBuilding=CIVIC_BUILDINGS.find(b=>b.id===southWingSeed.sourceId),southWingRing=southWingBuilding.rings[0],WA=southWingRing[southWingSeed.frontFaceIndex],WB=southWingRing[southWingSeed.frontFaceIndex+1];
const wdx=(WB[0]-WA[0])*110800,wdy=(WB[1]-WA[1])*111320,wlen=Math.hypot(wdx,wdy),wmid=WA.map((v,k)=>(v+WB[k])/2);let wn=[-wdy/wlen,wdx/wlen];if(areaInside(offsetMetres(wmid,...wn),southWingBuilding.rings))wn=wn.map(v=>-v);
const wingGround=pc.difference([strip(offsetMetres(WA,wn[0]*southWingSeed.forecourtOutset,wn[1]*southWingSeed.forecourtOutset),offsetMetres(WB,wn[0]*southWingSeed.forecourtOutset,wn[1]*southWingSeed.forecourtOutset),southWingSeed.forecourtWidth)],...obstacles,...surfaces.map(s=>s.rings)).filter(r=>squareMetres(r)>=.1);
const southWingGround=wingGround.map((rings,i)=>({id:southWingSeed.id+'-forecourt-'+i,zone:valcoSeed.zone,kind:'paving',materialKind:southWingSeed.materialKind,color:southWingSeed.groundColour,rings,referenceId:southWingSeed.referenceIds[0],dimensionsEstimated:true}));surfaces.push(...southWingGround);
const southernWing={...southWingSeed,forecourtSurfaceIds:southWingGround.map(s=>s.id),forecourtAreaM2:areaTotal(wingGround),normal:wn,frontEdge:[WA,WB]};
const valcoEntranceSign=prepareCivicCompoundSign({...valcoSeed.entranceSign,position:gateSurvey.boardPosition,heading:boundary.heading+180});
for(const c of valcoEntranceSign.colliders)if(obstacles.some(p=>pc.intersection(c.rings,p).length))throw Error('Valco entrance board crosses native record/road: '+c.id);
const valcoCompound={...valcoSeed,southernWing,entranceSign:valcoEntranceSign,facades:valcoFacades,boundary,exitBoundary,gateBooth,pedestrianPier,pedestrianLeaf,plants:valcoPlants,colliders:[...additions,...valcoPlants.flatMap(p=>p.colliders),...boundary.colliders,...exitBoundary.colliders,...valcoEntranceSign.colliders,...valcoFacades.flatMap(f=>f.frontage?(f.frontage.units||[f.frontage]).map(m=>({...m.unit,height:m.unit.base+m.unit.height})):[])],surfaceIds:surfaces.filter(s=>s.id.startsWith(valcoSeed.id)).map(s=>s.id),retainedPavingAreaM2:areaTotal(valcoPaving)};
const roadSeed=survey.valcoRoadside;
const valcoRoadside=prepareCivicRoadsideDrain(roadSeed,CIVIC_ROADS.find(r=>r.id===roadSeed.roadId),obstacles,surfaces);
surfaces.push(...valcoRoadside.surfaces);raisedWalks.push(...valcoRoadside.walks);
// Only the overhead-traced southern court is filled. Native lanes, buildings,
// earlier surfaces and the estimated palm trunks remain separate exclusions.
const southYardSeed=survey.valcoSouthGround,southYardPlants=prepareCivicPlants(southYardSeed.plants);
for(const plant of southYardPlants)for(const c of plant.colliders)if(obstacles.some(p=>pc.intersection(c.rings,p).length))throw Error('Southern Valco palm trunk overlaps native building/road: '+c.id);
const southGround=pc.difference(southYardSeed.groundRings,...obstacles,...surfaces.map(s=>s.rings),...southYardPlants.flatMap(p=>p.colliders.map(c=>c.rings))).filter(r=>squareMetres(r)>=.1);
for(const [i,rings]of southGround.entries())surfaces.push({id:southYardSeed.id+'-paving-'+i,zone:southYardSeed.zone,kind:'paving',materialKind:southYardSeed.materialKind,color:southYardSeed.groundColour,rings,referenceId:southYardSeed.referenceId,dimensionsEstimated:true});
const valcoSouthGround={...southYardSeed,plants:southYardPlants,colliders:southYardPlants.flatMap(p=>p.colliders),surfaceIds:surfaces.filter(s=>s.id.startsWith(southYardSeed.id)).map(s=>s.id),retainedPavingAreaM2:areaTotal(southGround)};
const southwestSeed=survey.valcoSouthwestRoadside,southwestBoundary=prepareCivicLatticeBoundary(southwestSeed.boundary,obstacles);
const southwestDrain=prepareCivicRoadsideDrain(southwestSeed,CIVIC_ROADS.find(r=>r.id===southwestSeed.roadId),[...obstacles,...southwestBoundary.colliders.map(c=>c.rings)],surfaces);
const joinSouthwestGeometry=specs=>{const result={positions:[],colors:[],uv:[],indices:[]};for(const spec of specs){const base=result.positions.length/3;for(const key of['positions','colors','uv'])result[key].push(...spec[key]);result.indices.push(...spec.indices.map(i=>i+base));}return result;};
const southwestUtility=prepareCivicUtilityPole(southwestSeed.utilityPole);
for(const c of southwestUtility.colliders)if([...obstacles,...southwestBoundary.colliders.map(c=>c.rings)].some(p=>pc.intersection(c.rings,p).length))throw Error('Bound southwestern Valco utility conflicts with native structure/road/boundary');
if(!southwestDrain.surfaces.some(s=>areaInside(southwestUtility.position,s.rings)))throw Error('Bound utility base must meet prepared apron');
const southwestPlants=prepareCivicPlants([southwestSeed.shadeTree]);
for(const plant of southwestPlants)for(const c of plant.colliders)if(obstacles.some(p=>pc.intersection(c.rings,p).length))throw Error('Bound southwestern Valco wood conflicts with native structure/road: '+c.id);
const southwestGate=prepareCivicBarGate(southwestSeed.southGate,[...obstacles,...southwestPlants.flatMap(p=>p.colliders),...southwestBoundary.colliders.map(c=>c.rings)]);
const treeRoot=southwestSeed.shadeTree.position,treeBedRing=[Array.from({length:13},(_,i)=>offsetMetres(treeRoot,Math.sin(i*Math.PI/6)*1.1,Math.cos(i*Math.PI/6)*1.15))];
for(const [i,rings]of pc.difference(treeBedRing,...obstacles,...surfaces.map(s=>s.rings),...southwestDrain.surfaces.map(s=>s.rings),...southwestGate.colliders.map(c=>c.rings)).entries())if(squareMetres(rings)>=.1)surfaces.push({id:'valco-southwest-tree-earth-'+i,zone:southwestSeed.zone,kind:'earth',rings,referenceId:southwestSeed.referenceId,dimensionsEstimated:true});
const valcoSouthwestRoadside={...southwestDrain,boundary:southwestBoundary,utilityPole:southwestUtility,plants:southwestPlants,southGate:southwestGate,colliders:[...southwestBoundary.colliders,...southwestUtility.colliders,...southwestPlants.flatMap(p=>p.colliders),...southwestGate.colliders],geometry:joinSouthwestGeometry([southwestDrain.geometry,southwestBoundary.geometry,southwestUtility.geometry,southwestGate.geometry,...southwestPlants.map(p=>p.geometry)]),mediumGeometry:joinSouthwestGeometry([southwestDrain.mediumGeometry,southwestBoundary.mediumGeometry,southwestUtility.mediumGeometry,southwestGate.mediumGeometry,...southwestPlants.map(p=>p.mediumGeometry)])};
surfaces.push(...valcoSouthwestRoadside.surfaces);raisedWalks.push(...valcoSouthwestRoadside.walks);
// Separate traced ground extents, not a compound-wide lawn/paving rectangle.
// Earlier paths have priority over adjoining soil/planting. Hidden ground below
// the eastern crown stays unassigned; native map plates always win over parallax.
const interwingSeed=survey.valcoInterwingGround,interwingSummary=[];
const interwingArea=polygons=>polygons.reduce((n,rings)=>n+rings.reduce((area,ring,i)=>area+(i?-1:1)*squareMetres([ring]),0),0);
for(const seed of interwingSeed.surfaceSeeds){
 const pieces=pc.difference(seed.rings,...obstacles,...surfaces.map(s=>s.rings),interwingSeed.heldCanopyGround.rings).filter(r=>interwingArea([r])>=1);
 const ids=pieces.map((rings,i)=>{const id=seed.id+'-'+i;surfaces.push({id,zone:interwingSeed.zone,kind:seed.kind,color:seed.color,floorHeight:seed.floorHeight,rings,referenceId:interwingSeed.referenceId,dimensionsEstimated:true});return id;});
 interwingSummary.push({id:seed.id,kind:seed.kind,surfaceIds:ids,selectedAreaM2:interwingArea([seed.rings]),retainedAreaM2:interwingArea(pieces)});
}
const valcoInterwingGround={...interwingSeed,surfaces:interwingSummary,surfaceIds:interwingSummary.flatMap(s=>s.surfaceIds),retainedAreaM2:interwingSummary.reduce((n,s)=>n+s.retainedAreaM2,0)};
const financeFrontage=prepareFinanceFrontage(survey.financeDriveFrontage,CIVIC_BUILDINGS.find(b=>b.id===survey.financeDriveFrontage.sourceId),obstacles,surfaces);
surfaces.push(...financeFrontage.surfaces);raisedWalks.push(...financeFrontage.walks);
const lowFrontage=prepareLowFrontage(survey.financeLowFrontage,CIVIC_BUILDINGS.find(b=>b.id===survey.financeLowFrontage.sourceId),obstacles,surfaces);surfaces.push(...lowFrontage.surfaces);raisedWalks.push(...lowFrontage.walks);
// Earlier west-south surfaces were prepared but not drawn by the zone guard.
// Restore non-asphalt ground in the shared street batch, including matching
// tiny floor offsets, without allocating a new material per soil/paving patch.
for(const s of surfaces.filter(s=>s.zone==='west-south'&&!valcoRoadside.surfaceIds.includes(s.id)&&!valcoSouthwestRoadside.surfaceIds.includes(s.id)&&!financeFrontage.surfaceIds.includes(s.id)&&!lowFrontage.surfaceIds.includes(s.id))){
 raisedWalks.push({...prepareCivicPavement(s,{a:valcoRoadside.centerline[0],b:valcoRoadside.centerline.at(-1),pavingPattern:s.kind==='earth'?'plain':s.kind==='planting'?'planting':'block',colour:s.color||(s.kind==='earth'?'#9d937c':'#aaa79b'),name:'Valco compound ground'},s.floorHeight??.035,s.referenceId),renderAsphalt:s.materialKind==='asphalt'});
}
const arraySeed=survey.valcoRoofArray,valcoRoofArray=prepareCivicRoofArray(arraySeed,CIVIC_BUILDINGS.find(b=>b.id===arraySeed.sourceId),preparedRoofs.find(r=>r.sourceId===arraySeed.sourceId));
for(const s of surfaces)s.zone??='west-north';
const easternOffice=prepareOppositeOffice(survey.financeEasternOffice,CIVIC_BUILDINGS.find(b=>b.id===survey.financeEasternOffice.sourceId));
const oppositeOffice=prepareOppositeOffice(survey.financeOppositeOffice,CIVIC_BUILDINGS.find(b=>b.id===survey.financeOppositeOffice.sourceId),[...obstacles,...lowFrontage.boundary.colliders.map(c=>c.rings),...financeFrontage.colliders.map(c=>c.rings)],surfaces);
if(oppositeOffice.apron){surfaces.push(...oppositeOffice.apron.surfaces);raisedWalks.push(...oppositeOffice.apron.walks);}
const closeBuilding=CIVIC_BUILDINGS.find(b=>b.id===survey.financeCloseShelter.sourceId);
const closeObstacles=[...CIVIC_BUILDINGS.filter(b=>b.id!==closeBuilding.id).map(b=>b.rings),...obstacles.slice(CIVIC_BUILDINGS.length)];
const closeShelter=prepareCloseShelter(survey.financeCloseShelter,closeBuilding,closeObstacles);
const guardhouse=prepareFinanceGuardhouse(survey.financeNorthGuardhouse,CIVIC_BUILDINGS.find(b=>b.id===survey.financeNorthGuardhouse.sourceId));
for(const c of guardhouse.colliders)if(obstacles.some(r=>pc.intersection(c.rings,r).length))throw Error('Guardhouse fascia conflicts with native building/road');
const guardRoofIndex=preparedRoofs.findIndex(r=>r.sourceId===guardhouse.sourceId);
if(guardRoofIndex<0)throw Error('Native guardhouse roof context missing');
preparedRoofs[guardRoofIndex]=guardhouse.roof;
const northCanopy=prepareFinanceNorthCanopy(survey.financeNorthCanopy,CIVIC_BUILDINGS.find(b=>b.id===survey.financeNorthCanopy.sourceId));
const canopyRoofIndex=preparedRoofs.findIndex(r=>r.sourceId===northCanopy.sourceId);
if(canopyRoofIndex<0)throw Error('Native entrance canopy roof missing');
preparedRoofs[canopyRoofIndex]=northCanopy.roof;
const closeScreenOffice=prepareCloseScreenOffice(survey.financeCloseScreenOffice,CIVIC_BUILDINGS.find(b=>b.id===survey.financeCloseScreenOffice.sourceId));
const closeSolids=[...closeShelter.colliders,...lowFrontage.boundary.colliders,...lowFrontage.plants.flatMap(p=>p.colliders),...financeFrontage.colliders,...oppositeOffice.colliders,...easternOffice.colliders,...westOffice.colliders,...valcoCompound.colliders,...valcoRoofArray.colliders,...valcoSouthGround.colliders,...valcoSouthwestRoadside.colliders];
const closeStreetSign=prepareFinanceCloseSign(survey.financeCloseStreetSign,[...obstacles,...surfaces,...closeSolids]);
const closeGround=prepareFinanceCloseGround(survey.financeCloseGround,closeShelter,obstacles,surfaces,[...closeSolids,...closeStreetSign.colliders]);
surfaces.push(...closeGround.surfaces);raisedWalks.push(...closeGround.walks);
// Selected historical western roadside only; append after older walk restoration
// so these shared floor polygons are registered and rendered exactly once.
const westEnvironmentSource=JSON.parse(readFileSync(new URL('docs/realism/finance-western-environment.seed.json',root)));
const fullNative=JSON.parse(readFileSync(new URL('tests/fixtures/independence-neighbourhood-context.json',root)));
const missingNative=fullNative.buildings.filter(f=>!CIVIC_BUILDINGS.some(b=>b.id===f.id)).map(f=>f.geometry.coordinates);
const westNature=prepareFinanceWesternNature(JSON.parse(readFileSync(new URL('docs/realism/finance-west-nature.seed.json',root))));
for(const c of westNature.groundExclusions)if([...obstacles,...missingNative].some(r=>pc.intersection(c.rings,r).length))throw Error('Western tree/tank base conflicts with retained native building or road: '+c.id);
const westEnvironment=prepareFinanceWesternEnvironment(westEnvironmentSource.seed,
  [...obstacles,...missingNative,...westNature.groundExclusions.map(c=>c.rings),...closeSolids.map(c=>c.rings),...closeStreetSign.colliders.map(c=>c.rings)],surfaces);
surfaces.push(...westEnvironment.surfaces);raisedWalks.push(...westEnvironment.walks);
const westernPublicPoint=(u,v)=>offsetMetres(westEnvironment.a,westEnvironment.axis[0]*u+westEnvironment.normal[0]*v,westEnvironment.axis[1]*u+westEnvironment.normal[1]*v);
westEnvironment.publicWatch={id:'finance-west-roadside-watch',kind:'watch',label:'Pause by the western office frontage',position:westernPublicPoint(westEnvironment.length/2,5.1),target:westernPublicPoint(westEnvironment.length/2,-4),elevation:.12,text:'Take a moment on the public pavement beside the office compound. The wall and wire fence mark its boundary.'};
if(!westEnvironment.surfaces.some(s=>s.floorHeight===.12&&areaInside(westEnvironment.publicWatch.position,s.rings)))throw Error('Western public watch is outside the retained pavement');
const sources=['scripts/realism/civic-office-parking.mjs','docs/realism/starlets-parking-canopies-source.json','docs/realism/starlets-public-ground-review.json','scripts/realism/civic-finance-guardhouse.mjs','scripts/realism/civic-native-stepped-flat.mjs','scripts/realism/civic-finance-west-facades.mjs','scripts/realism/civic-native-roof-context.mjs','scripts/realism/civic-close-ground.mjs','scripts/realism/civic-close-street-sign.mjs','scripts/realism/civic-close-shelter.mjs','scripts/realism/civic-close-screen-office.mjs','scripts/realism/civic-low-frontage.mjs','scripts/realism/civic-opposite-office.mjs','scripts/realism/civic-opposite-apron.mjs','scripts/realism/civic-office-canopy.mjs','scripts/realism/civic-finance-frontage.mjs','scripts/realism/build-civic-roadside.mjs','scripts/realism/native-hip-roof.mjs','scripts/realism/civic-street-geometry.mjs','scripts/realism/civic-frontage-geometry.mjs','scripts/realism/civic-branch-tree.mjs','scripts/realism/civic-bar-gate.mjs','scripts/realism/civic-entrance-geometry.mjs','scripts/realism/civic-court-geometry.mjs','scripts/realism/civic-water-tower.mjs','scripts/realism/civic-west-office.mjs','scripts/realism/civic-roadside-drain.mjs','scripts/realism/civic-lattice-boundary.mjs','scripts/realism/civic-roof-equipment.mjs','public/game/civic-street-style.js','docs/realism/osu-civic-roadside-survey.json','public/game/independence-neighbourhood-map.js'];
const compoundWall=prepareFinanceCompoundWall(JSON.parse(readFileSync(new URL('docs/realism/finance-compound-wall.seed.json',root))),CIVIC_BUILDINGS.find(b=>b.id===1215731864),obstacles);
const boundaryNature=prepareFinanceBoundaryNature(JSON.parse(readFileSync(new URL('docs/realism/finance-boundary-nature.seed.json',root))),compoundWall);
const coverRelief=prepareFinanceCoverRelief(JSON.parse(readFileSync(new URL('docs/realism/finance-cover-relief.seed.json',root))),compoundWall,obstacles,boundaryNature.groundExclusions);
const boundaryGround=prepareFinanceBoundaryGround(JSON.parse(readFileSync(new URL('docs/realism/finance-boundary-ground.seed.json',root))),compoundWall,CIVIC_BUILDINGS.find(b=>b.id===1215731864),obstacles,surfaces,[...boundaryNature.groundExclusions,...coverRelief.groundExclusions]);
surfaces.push(...boundaryGround.surfaces);raisedWalks.push(...boundaryGround.walks,...coverRelief.walks);
const guardWestGround=prepareFinanceBoundaryGround(JSON.parse(readFileSync(new URL('docs/realism/finance-guard-west-ground.seed.json',root))),compoundWall,CIVIC_BUILDINGS.find(b=>b.id===1215731864),obstacles,surfaces,[...boundaryNature.groundExclusions,...coverRelief.groundExclusions]);
surfaces.push(...guardWestGround.surfaces);raisedWalks.push(...guardWestGround.walks);
const guardBase=prepareFinanceGuardBase(JSON.parse(readFileSync(new URL('docs/realism/finance-guard-base.seed.json',root))),guardhouse,CIVIC_BUILDINGS.find(b=>b.id===1215731864),[...obstacles,...missingNative],surfaces);
surfaces.push(...guardBase.ground.surfaces);raisedWalks.push(...guardBase.ground.walks);
const gateFurniture=prepareFinanceGateFurniture(JSON.parse(readFileSync(new URL('docs/realism/finance-gate-furniture.seed.json',root))),guardhouse,CIVIC_ROADS.find(r=>r.id===607815920),[...obstacles,...missingNative]);
const financePole=prepareFinancePole(JSON.parse(readFileSync(new URL('docs/realism/finance-drive-pole.seed.json',root))),lowFrontage.boundary,[...obstacles,...missingNative],surfaces);
const sourceHashes=Object.fromEntries(sources.map(p=>[p,createHash('sha256').update(readFileSync(new URL(p,root))).digest('hex')]));
for(const p of [gateSurveyFile,boothReviewFile,'scripts/realism/civic-frond-support.mjs','docs/realism/finance-aerial-roofs.seed.json','docs/realism/finance-aerial-roofs.json','scripts/city/imagery-citation.mjs','scripts/realism/build-finance-aerial-roofs.mjs','docs/realism/finance-guard-west-ground.seed.json','scripts/realism/civic-finance-gate-furniture.mjs','docs/realism/finance-gate-furniture.seed.json','scripts/realism/civic-finance-pole.mjs','docs/realism/finance-drive-pole.seed.json','scripts/realism/civic-finance-guard-base.mjs','docs/realism/finance-guard-base.seed.json','scripts/realism/civic-finance-cover-relief.mjs','docs/realism/finance-cover-relief.seed.json','scripts/realism/civic-feather-palm.mjs','scripts/realism/civic-finance-boundary-nature.mjs','docs/realism/finance-boundary-nature.seed.json','scripts/realism/civic-finance-boundary-ground.mjs','docs/realism/finance-boundary-ground.seed.json','scripts/realism/civic-finance-compound-wall.mjs','scripts/city/reference-frame.mjs','docs/realism/finance-compound-wall.seed.json','scripts/realism/civic-finance-north-canopy.mjs','scripts/realism/civic-west-nature.mjs','docs/realism/finance-west-nature.seed.json','scripts/realism/civic-west-environment.mjs','docs/realism/finance-western-environment.seed.json','tests/fixtures/independence-neighbourhood-context.json'])sourceHashes[p]=createHash('sha256').update(readFileSync(new URL(p,root))).digest('hex');
const output={CIVIC_FINANCE_WEST_FACADES:westFacades,CIVIC_FINANCE_REAR_ROOF_CONTEXT:rearRoofContext,CIVIC_ROADSIDE_HASHES:sourceHashes,CIVIC_ROADSIDE_SURFACES:surfaces,CIVIC_ROADSIDE_DRAINS:survey.drainInlets,CIVIC_ROADSIDE_TREE:tree,CIVIC_ROADSIDE_TURRET:turret,CIVIC_SOUTH_FRONTAGE:south,CIVIC_PARKING_SHADES:shades,CIVIC_INTERIOR_FRONTAGE:interior,CIVIC_PREPARED_ROOFS:preparedRoofs,CIVIC_REAR_TREES:rearTrees,CIVIC_RAISED_WALKS:raisedWalks,CIVIC_SOLAR_STREETLIGHTS:solarLamps,CIVIC_ACCESS_BOARDS:accessBoards,CIVIC_CORNER_REVIEW:cornerReview,CIVIC_WEST_COMPOUND:westCompound,CIVIC_WEST_STREET:westStreet,CIVIC_NORTH_COURT:northCourt,CIVIC_WATER_TOWER:waterTower,CIVIC_WEST_OFFICE:westOffice,CIVIC_VALCO_COMPOUND:valcoCompound,CIVIC_VALCO_ROADSIDE:valcoRoadside,CIVIC_VALCO_ROOF_ARRAY:valcoRoofArray,CIVIC_VALCO_SOUTH_GROUND:valcoSouthGround,CIVIC_VALCO_SOUTHWEST_ROADSIDE:valcoSouthwestRoadside,CIVIC_VALCO_INTERWING_GROUND:valcoInterwingGround,CIVIC_FINANCE_FRONTAGE:financeFrontage,CIVIC_FINANCE_OPPOSITE:oppositeOffice,CIVIC_FINANCE_EASTERN:easternOffice,CIVIC_FINANCE_LOW:lowFrontage,CIVIC_FINANCE_CLOSE_SHELTER:closeShelter,CIVIC_FINANCE_CLOSE_SCREEN:closeScreenOffice,CIVIC_FINANCE_CLOSE_GROUND:closeGround,CIVIC_FINANCE_CLOSE_SIGN:closeStreetSign};
output.CIVIC_FINANCE_WEST_ENVIRONMENT=westEnvironment;
output.CIVIC_FINANCE_WEST_NATURE=westNature;
output.CIVIC_FINANCE_GUARDHOUSE=guardhouse;
output.CIVIC_FINANCE_GUARD_BASE=guardBase;
output.CIVIC_FINANCE_POLE=financePole;
output.CIVIC_FINANCE_GATE_FURNITURE=gateFurniture;
output.CIVIC_FINANCE_NORTH_CANOPY=northCanopy;
output.CIVIC_FINANCE_COMPOUND_WALL=compoundWall;
output.CIVIC_FINANCE_BOUNDARY_GROUND=boundaryGround;
output.CIVIC_FINANCE_GUARD_WEST_GROUND=guardWestGround;
output.CIVIC_FINANCE_BOUNDARY_NATURE=boundaryNature;
output.CIVIC_FINANCE_COVER_RELIEF=prepareFinanceCoverRelief(JSON.parse(readFileSync(new URL('docs/realism/finance-cover-relief.seed.json',root))),compoundWall,obstacles,boundaryNature.groundExclusions,surfaces);
writeFileSync(new URL('public/game/civic-roadside-map.js',root),'// Generated by build-civic-roadside.mjs; dated references, estimated dimensions; OSM/ODbL.\n'+Object.entries(output).map(([k,v])=>'export const '+k+'='+JSON.stringify(v)+';').join('\n')+'\n');
console.log(JSON.stringify({surfaces:surfaces.length,inlets:survey.drainInlets.length,treeAndPlantGroups:1+rearTrees.length+westPlants.length+streetPlants.length+valcoPlants.length+southYardPlants.length+southwestPlants.length+lowFrontage.plants.length+westNature.plants.length+2,streetPlantGroups:streetPlants.length,lowFrontagePlantGroups:lowFrontage.plants.length,raisedPavements:raisedWalks.length,preparedRoofs:preparedRoofs.length,nativePlates:survey.buildings.length,currentConditionVerified:false}));
