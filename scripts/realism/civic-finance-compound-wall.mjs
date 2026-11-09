import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres,projectOnSegment,distanceMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
import {calibrateReferenceFrame} from '../city/reference-frame.mjs';

// Selected historical wall only. Native buildings/lanes win; a conflicting bay
// is held whole. No guessed gate, blanket pavement or private admission.
export function prepareFinanceCompoundWall(seed,anchor,obstacles){
  if(seed.id!=='finance-compound-west-wall'||seed.zone!=='finance'||seed.ownerSourceId!==16546541
    ||seed.anchorSourceId!==1215731864||anchor.id!==seed.anchorSourceId||seed.anchorCorner!==3)throw Error('Compound wall requires its native guardhouse corner/parent binding');
  const fit=calibrateReferenceFrame(seed.frame),a=anchor.rings[0][seed.anchorCorner],b=fit.unproject(seed.wallEndPixel);
  const dx=(b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(b[1]-a[1])*111320,length=Math.hypot(dx,dy),axis=[dx/length,dy/length],normal=[-axis[1],axis[0]];
  if(!Number.isFinite(length)||length<35||length>50||normal[1]>-.9)throw Error('Compound wall must follow the selected northern street edge');
  for(const k of ['startClearanceMetres','bayWidth','width','baseHeight','bandTop','capHeight','postHeight','postWidth','publicOutsetMetres'])if(!Number.isFinite(seed[k])||seed[k]<=0)throw Error('Compound wall invalid '+k);
  if(seed.startClearanceMetres>.5||seed.bayWidth<2||seed.bayWidth>4||seed.width>.4||seed.postWidth>.4
    ||!(seed.baseHeight<seed.bandTop&&seed.bandTop<seed.capHeight&&seed.capHeight<=seed.postHeight)
    ||seed.postHeight>2.2||seed.publicOutsetMetres<.9||seed.publicOutsetMetres>2)throw Error('Compound wall exceeds selected dimensions');
  const empty=()=>({positions:[],colors:[],uv:[],indices:[]}),geometry=empty(),mediumGeometry=empty(),colliders=[],heldBays=[],panels=[],alphaRanges=[];
  const at=(u,v)=>offsetMetres(a,axis[0]*u+normal[0]*v,axis[1]*u+normal[1]*v);
  const rect=(u0,u1,w)=>[[u0,-w/2],[u1,-w/2],[u1,w/2],[u0,w/2],[u0,-w/2]].map(([u,v])=>at(u,v));
  const conflict=rings=>obstacles.some(o=>pc.intersection(rings,o).length);
  const quad=(g,ps,tint,region=style.solid,sub=[0,0,1,1])=>{
    const base=g.positions.length/3,c=new T.Color(tint).toArray();
    const [u,v,U,V]=region.length===4?region:[...region,...region],uv=[[sub[0],sub[1]],[sub[2],sub[1]],[sub[2],sub[3]],[sub[0],sub[3]]];
    for(const[i,[x,y,z]]of ps.entries()){const p=at(x,z);g.positions.push(p[0],y,p[1]);g.colors.push(...c);g.uv.push(u+(U-u)*uv[i][0],v+(V-v)*uv[i][1]);}
    g.indices.push(base,base+1,base+2,base,base+2,base+3);
  };
  function box(g,u0,u1,w,lo,hi,tint){
    const v=w/2;
    quad(g,[[u0,lo,v],[u1,lo,v],[u1,hi,v],[u0,hi,v]],tint);
    quad(g,[[u1,lo,-v],[u0,lo,-v],[u0,hi,-v],[u1,hi,-v]],tint);
    quad(g,[[u0,lo,-v],[u0,lo,v],[u0,hi,v],[u0,hi,-v]],tint);
    quad(g,[[u1,lo,v],[u1,lo,-v],[u1,hi,-v],[u1,hi,v]],tint);
    quad(g,[[u0,hi,v],[u1,hi,v],[u1,hi,-v],[u0,hi,-v]],tint);
  }
  const count=Math.ceil((length-seed.startClearanceMetres)/seed.bayWidth),span=(length-seed.startClearanceMetres)/count,nodes=new Set();
  for(let i=0;i<count;i++){
    const u0=seed.startClearanceMetres+i*span,u1=u0+span,rings=[rect(u0,u1,seed.width)];
    if(conflict(rings)){heldBays.push({index:i,rings,reason:'whole-bay-intersects-native-building-or-lane'});continue;}
    const v=seed.width/2;
    // Original full-bay stone texture; one face per side retains the source
    // boundary and finish while leaving construction headroom for real covers.
    quad(geometry,[[u0,0,v],[u1,0,v],[u1,seed.baseHeight,v],[u0,seed.baseHeight,v]],seed.stoneColour,style.financeStoneBay);
    quad(geometry,[[u1,0,-v],[u0,0,-v],[u0,seed.baseHeight,-v],[u1,seed.baseHeight,-v]],seed.stoneColour,style.financeStoneBay);
    quad(geometry,[[u0,seed.baseHeight,v],[u1,seed.baseHeight,v],[u1,seed.baseHeight,-v],[u0,seed.baseHeight,-v]],seed.stoneColour);
    for(const g of [geometry,mediumGeometry])box(g,u0,u1,seed.width,seed.bandTop,seed.capHeight,seed.paintColour);
    box(mediumGeometry,u0,u1,seed.width,0,seed.baseHeight,seed.stoneColour);
    const start=geometry.positions.length/3,rowHeight=(seed.bandTop-seed.baseHeight)/2;
    for(let row=0;row<2;row++){
      const phase=row*.16,lo=seed.baseHeight+row*rowHeight,hi=lo+rowHeight;
      for(let tile=Math.floor((u0-phase)/.64);tile*.64+phase<u1-1e-8;tile++){
        const left=tile*.64+phase,right=left+.64,x=Math.max(u0,left),X=Math.min(u1,right),sub=[(x-left)/.64,0,(X-left)/.64,1];
        quad(geometry,[[x,lo,v+.002],[X,lo,v+.002],[X,hi,v+.002],[x,hi,v+.002]],seed.paintColour,style.financeHoneycomb,sub);
        // Reversed positions need reversed horizontal UVs to align both faces.
        quad(geometry,[[X,lo,-v-.002],[x,lo,-v-.002],[x,hi,-v-.002],[X,hi,-v-.002]],seed.paintColour,style.financeHoneycomb,[sub[2],0,sub[0],1]);
      }
    }
    alphaRanges.push({bay:i,vertexStart:start,vertexEnd:geometry.positions.length/3});
    // Distant assets retain an open band with its cap/posts and thin mid rail;
    // never substitute an opaque panel for the near perforations.
    box(mediumGeometry,u0,u1,seed.width,seed.baseHeight,seed.baseHeight+.04,seed.paintColour);
    box(mediumGeometry,u0,u1,seed.width,seed.baseHeight+rowHeight-.015,seed.baseHeight+rowHeight+.015,seed.paintColour);
    colliders.push({id:seed.id+'-bay-'+i,rings,minHeight:0,height:seed.capHeight,noDoor:true,walkerRecoveryNormal:normal});
    panels.push({index:i,u0,u1,rings});nodes.add(i);nodes.add(i+1);
  }
  for(const i of [...nodes].sort((a,b)=>a-b)){
    const u=seed.startClearanceMetres+i*span,w=seed.postWidth,rings=[rect(u-w/2,u+w/2,w)];
    if(conflict(rings)){heldBays.push({index:i,rings,reason:'post-conflicts-with-native-building-or-lane'});continue;}
    for(const g of [geometry,mediumGeometry])box(g,u-w/2,u+w/2,w,0,seed.postHeight,seed.paintColour);
    colliders.push({id:seed.id+'-post-'+i,rings,minHeight:0,height:seed.postHeight,noDoor:true,walkerRecoveryNormal:normal});
  }
  const publicAnchor=previous=>{
    const projection=projectOnSegment(previous,a,b),position=offsetMetres(projection.position,normal[0]*seed.publicOutsetMetres,normal[1]*seed.publicOutsetMetres);
    if(distanceMetres(previous,position)>3)throw Error('Public anchor correction exceeds bounded local approach');
    return {position,previousPosition:[...previous],elevation:0,target:projection.position,stableIdRetained:true,savedLivesMutated:false};
  };
  if(geometry.positions.length/3>4000||mediumGeometry.positions.length/3>1800||colliders.length>40)throw Error('Compound wall exceeds existing bounded preparation allowance');
  const publicArrival=publicAnchor(seed.previousArrival),publicPhoto=publicAnchor(seed.previousPhoto),xs=[],ys=[];
  for(let i=0;i<geometry.positions.length;i+=3){xs.push(geometry.positions[i]);ys.push(geometry.positions[i+2]);}
  for(const p of [publicArrival.position,publicPhoto.position]){xs.push(p[0]);ys.push(p[1]);}
  return {...seed,a,b,axis,normal,length,geometry,mediumGeometry,colliders,panels,heldBays,alphaRanges,
    publicArrival,publicPhoto,bounds:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],
    calibration:{residualsPixels:fit.residuals,maxResidualPixels:fit.maxResidualPixels,estimatedUncertaintyPixels:fit.uncertaintyPixelsEstimated,groundParallaxUnmeasured:true},
    currentAppearanceVerified:false,publicAdmissionVerified:false,dimensionsEstimated:true};
}
