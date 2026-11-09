import * as T from '../../public/game/three.module.js';
import pc from 'polygon-clipping';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
import {prepareFinanceCloseGround} from './civic-close-ground.mjs';
import {prepareCivicPavement} from './civic-frontage-geometry.mjs';
const empty=()=>({positions:[],indices:[],colors:[],uv:[]});

// Observed south-base finish and inactive fixtures. Native room/roof remains
// authoritative. No copied photo pixels, private entry or new lighting pass.
export function prepareFinanceGuardBase(seed,guard,building,obstacles,earlierSurfaces){
  if(seed.id!=='finance-guard-base'||seed.zone!=='west-south'||seed.sourceId!==1215731864||building.id!==seed.sourceId
    ||building.wallHeight!==3||building.sourceWallHeight!==3||seed.ground.id!=='finance-guard-ground'||guard.sourceId!==seed.sourceId||seed.referenceId!=='finance-guard-base-2016'||seed.face!==2
    ||seed.ground.sourceId!==seed.sourceId||seed.ground.zone!==seed.zone||seed.ground.referenceId!==seed.referenceId)throw Error('Guard base requires its native south frontage');
  const frame=guard.frames.find(f=>f.index===seed.face);if(!frame)throw Error('Missing bound guardhouse front');
  const b=seed.base,l=seed.lamps,t=seed.tube;
  for(const spec of [b,l,t])for(const value of Object.values(spec)){
    if(typeof value==='number'&&!Number.isFinite(value))throw Error('Nonfinite guard-base dimensions');
    if(typeof value==='string'&&!/^#[0-9a-f]{6}$/i.test(value))throw Error('Invalid guard-base colour');
  }
  if(b.bottom<0||b.bottom>.05||b.top<.7||b.top>1.05||b.sideInset<.25||b.sideInset>.5||b.outset<.01||b.outset>.04
    ||b.trimTop<=b.top||b.trimTop>1.10||b.trimOutset<b.outset||b.trimOutset>.06||b.panels!==5||b.rows!==2
    ||l.centreInset<.5||l.centreInset>.85||l.width<.2||l.width>.35||l.bracketBottom<2.45||l.bracketTop<=l.bracketBottom
    ||l.bracketTop>2.7||l.headBackTop<=l.headFrontTop||l.headBackTop>2.85||l.headFrontTop<l.bracketTop
    ||l.frontOutset<.3||l.frontOutset>.45||t.width<2.5||t.width>3.1||t.bottom<2.25||t.top>2.37||t.top<=t.bottom
    ||t.backOutset<.16||t.frontOutset<=t.backOutset||t.frontOutset>.32)throw Error('Guard-base dimensions exceed selected source scope');
  const geometry=empty(),mediumGeometry=empty(),panels=[],colliders=[];
  const at=(u,y,out)=>{const p=offsetMetres(frame.a,frame.axis[0]*u+frame.normal[0]*out,frame.axis[1]*u+frame.normal[1]*out);return[p[0],y,p[1]];};
  const quad=(g,ps,colour,region=style.solid)=>{
    const start=g.positions.length/3,rgb=new T.Color(colour).toArray(),uv=region.length===4?[[region[0],region[1]],[region[2],region[1]],[region[2],region[3]],[region[0],region[3]]]:Array(4).fill(region);
    for(const [i,p] of ps.entries()){g.positions.push(...p);g.colors.push(...rgb);g.uv.push(...uv[i]);}g.indices.push(start,start+1,start+2,start,start+2,start+3);return start;
  };
  const panel=(kind,u0,u1,y0,y1,out,region,colour,nearOnly=false)=>{
    const ps=[at(u0,y0,out),at(u1,y0,out),at(u1,y1,out),at(u0,y1,out)],vertexStart=quad(geometry,ps,colour,region),mediumVertexStart=nearOnly?null:quad(mediumGeometry,ps,colour);
    panels.push({kind,face:seed.face,u0,u1,y0,y1,out,vertexStart,mediumVertexStart});
  };
  const span=frame.length-2*b.sideInset;
  for(let i=0;i<b.panels;i++)for(let row=0;row<b.rows;row++)panel('whitewashed-stone',b.sideInset+i*span/b.panels,b.sideInset+(i+1)*span/b.panels,b.bottom+(b.top-b.bottom)*row/b.rows,b.bottom+(b.top-b.bottom)*(row+1)/b.rows,b.outset,style.financeStone,b.colour,true);
  quad(mediumGeometry,[at(b.sideInset,b.bottom,b.outset),at(frame.length-b.sideInset,b.bottom,b.outset),at(frame.length-b.sideInset,b.top,b.outset),at(b.sideInset,b.top,b.outset)],b.colour);
  panel('cream-base-trim',b.sideInset,frame.length-b.sideInset,b.top,b.trimTop,b.trimOutset,style.solid,'#c5bead');
  const box=(id,u0,u1,y0,y1,v0,v1,colour)=>{
    const points=[[[u0,y0,v0],[u1,y0,v0],[u1,y1,v0],[u0,y1,v0]],[[u1,y0,v1],[u0,y0,v1],[u0,y1,v1],[u1,y1,v1]],[[u0,y0,v1],[u0,y0,v0],[u0,y1,v0],[u0,y1,v1]],[[u1,y0,v0],[u1,y0,v1],[u1,y1,v1],[u1,y1,v0]],[[u0,y1,v0],[u1,y1,v0],[u1,y1,v1],[u0,y1,v1]],[[u0,y0,v1],[u1,y0,v1],[u1,y0,v0],[u0,y0,v0]]];
    for(const g of [geometry,mediumGeometry])for(const ps of points)quad(g,ps.map(p=>at(...p)),colour);
    const ring=[[u0,v0],[u1,v0],[u1,v1],[u0,v1],[u0,v0]].map(([u,v])=>{const p=at(u,0,v);return[p[0],p[2]];});
    colliders.push({id:'finance-guard-base-'+id,rings:[ring],minHeight:y0,height:y1,noDoor:true});
  };
  for(const [index,u] of [l.centreInset,frame.length-l.centreInset].entries()){
    box('lamp-bracket-'+index,u-l.width/2,u+l.width/2,l.bracketBottom,l.bracketTop,.165,l.frontOutset,l.bodyColour);
    // The lamp head slopes down towards the road. Exact head shape is an
    // estimate; the finite envelope is confined above pedestrian head height.
    const v0=.18,v1=l.frontOutset,y0=l.headBackTop,y1=l.headFrontTop,d=.075;
    const faces=[[[u-l.width/2,y0,v0],[u+l.width/2,y0,v0],[u+l.width/2,y1,v1],[u-l.width/2,y1,v1]],[[u-l.width/2,y0-d,v0],[u-l.width/2,y1-d,v1],[u+l.width/2,y1-d,v1],[u+l.width/2,y0-d,v0]],[[u-l.width/2,y0-d,v0],[u+l.width/2,y0-d,v0],[u+l.width/2,y0,v0],[u-l.width/2,y0,v0]],[[u+l.width/2,y1-d,v1],[u-l.width/2,y1-d,v1],[u-l.width/2,y1,v1],[u+l.width/2,y1,v1]],[[u-l.width/2,y1-d,v1],[u-l.width/2,y0-d,v0],[u-l.width/2,y0,v0],[u-l.width/2,y1,v1]],[[u+l.width/2,y0-d,v0],[u+l.width/2,y1-d,v1],[u+l.width/2,y1,v1],[u+l.width/2,y0,v0]]];
    for(const g of [geometry,mediumGeometry])for(const [i,ps] of faces.entries())quad(g,ps.map(p=>at(...p)),i===3?l.faceColour:l.bodyColour);
    const ring=[[u-l.width/2,v0],[u+l.width/2,v0],[u+l.width/2,v1],[u-l.width/2,v1],[u-l.width/2,v0]].map(([u,v])=>{const p=at(u,0,v);return[p[0],p[2]];});
    colliders.push({id:'finance-guard-base-lamp-head-'+index,rings:[ring],minHeight:y1-d,height:y0,noDoor:true});
  }
  box('soffit-tube',(frame.length-t.width)/2,(frame.length+t.width)/2,t.bottom,t.top,t.backOutset,t.frontOutset,t.colour);
  // Base finish is within the existing native wall's clearance; only the
  // small cap projection needs another finite envelope at ankle height.
  const trimRing=[[b.sideInset,.004],[frame.length-b.sideInset,.004],[frame.length-b.sideInset,b.trimOutset],[b.sideInset,b.trimOutset],[b.sideInset,.004]].map(([u,v])=>{const p=at(u,0,v);return[p[0],p[2]];});
  colliders.push({id:'finance-guard-base-trim',rings:[trimRing],minHeight:0,height:b.trimTop,noDoor:true,walkerRecoveryNormal:[...frame.normal]});
  for(const c of colliders)for(const mask of obstacles)if(pc.intersection(c.rings,mask).length)throw Error('Guard base fixture conflicts with a native building or road');
  const pieces=seed.ground.pieces.map(piece=>{
    if(!Array.isArray(piece.localRing)||piece.localRing.length<4||piece.localRing.length>12||piece.localRing.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<.05||p[0]>frame.length-.05||p[1]<.035||p[1]>3.51))throw Error('Guard ground exceeds selected source interval');
    return {...piece,rings:[piece.localRing.map(([u,v])=>{const p=at(u,0,v);return[p[0],p[2]];})]};
  });
  const context={roofCollider:{id:'native-guard-base-'+building.id,rings:building.rings},frontEdge:[frame.a,frame.b],colliders:colliders.filter(c=>c.minHeight<.245)};
  const ground=prepareFinanceCloseGround({...seed.ground,pieces},context,obstacles,earlierSurfaces);
  for(const surface of ground.surfaces){
    const i=ground.walks.findIndex(w=>w.id===surface.id),walk=ground.walks[i];
    if(surface.kind==='earth'){
      // Existing original soil cell, tiled in metre space rather than a tiny
      // concrete-cover slot stretched across the whole frontage.
      const bare=prepareCivicPavement(surface,{a:frame.a,b:frame.b,pavingPattern:'planting',colour:surface.color,name:'Guardhouse selected bare foundation edge'},surface.floorHeight,seed.referenceId);
      // Reuse the metre-space subdivisions, but map neutral grain instead of
      // the green planting slot: the photograph shows bare soil, not grass.
      const [u,v,U,V]=style.plantingGround,[s,t,S,T]=style.closeGround;
      for(let j=0;j<bare.geometry.topVertexCount;j++){
        bare.geometry.uv[j*2]=s+Math.max(0,Math.min(1,(bare.geometry.uv[j*2]-u)/(U-u)))*(S-s);
        bare.geometry.uv[j*2+1]=t+Math.max(0,Math.min(1,(bare.geometry.uv[j*2+1]-v)/(V-v)))*(T-t);
      }
      bare.pavingPattern='plain';bare.weatheringEstimated=true;
      bare.mediumGeometry={...bare.geometry,uv:Array(bare.geometry.positions.length/3).fill(style.solid).flat()};
      ground.walks[i]=bare;
    }else{surface.materialKind='asphalt';walk.renderAsphalt=true;}
  }
  ground.actualGeometryVertices=ground.walks.reduce((n,w)=>n+w.geometry.positions.length/3,0);
  if(ground.actualGeometryVertices>seed.ground.maxVertices)throw Error('Retiled guard ground exceeds prepared allowance');
  const nearVertices=geometry.positions.length/3,mediumVertices=mediumGeometry.positions.length/3;
  if(nearVertices>180||mediumVertices>180)throw Error('Guard base exceeds fixed overlay geometry allowance');
  return {...seed,geometry,mediumGeometry,panels,colliders,ground,frame:{...frame},counts:{nearVertices,mediumVertices},dimensionsEstimated:true,currentAppearanceVerified:false,publicAdmissionVerified:false,newLights:0};
}
