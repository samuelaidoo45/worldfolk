import pc from 'polygon-clipping';
import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

const emptyGeometry = () => ({positions: [],colors: [],uv: [],indices: []});

// Historical street-name plaque. Position, axis, dimensions and current condition
// are estimates. Geometry uses [longitude,height metres,latitude]; local u runs
// along the supplied compass bearing, local out is its left/east normal.
export function prepareFinanceCloseSign(seed, obstacles = []) {
  if (!Array.isArray(seed.position) || seed.position.length !== 2 || !seed.position.every(Number.isFinite)
    || Math.abs(seed.position[0]) > 180 || Math.abs(seed.position[1]) >= 85) throw Error('Invalid street-sign position');
  for (const key of ['width','height','centerHeight','poleWidth','poleHeight']) {
    if (!Number.isFinite(seed[key]) || seed[key] <= 0) throw Error('Invalid street-sign dimension ' + key);
  }
  if (!Number.isFinite(seed.axisBearingDeg) || seed.text !== 'FINANCE CL') throw Error('Invalid Finance Close sign axis/text');
  const bottom = seed.centerHeight-seed.height/2, top = seed.centerHeight+seed.height/2;
  if (bottom <= 0 || seed.poleHeight < bottom || seed.poleWidth > .2 || seed.width > 3
    || seed.height > 1 || seed.poleHeight > 4) throw Error('Street-sign bounds exceed the small historical element');
  const angle = seed.axisBearingDeg*Math.PI/180, axis = [Math.sin(angle),Math.cos(angle)];
  const normal = [-axis[1],axis[0]], depth = seed.depth ?? seed.poleWidth+.006;
  if (!Number.isFinite(depth) || depth < seed.poleWidth+.004 || depth > .25) {
    throw Error('Street-sign plaque must cover the pole on both labelled sides');
  }
  const at = (u,out) => offsetMetres(seed.position,axis[0]*u+normal[0]*out,axis[1]*u+normal[1]*out);
  const point = (u,y,out) => {const p=at(u,out);return[p[0],y,p[1]];};
  const rect = (u0,u1,v0,v1) => [[u0,v0],[u1,v0],[u1,v1],[u0,v1],[u0,v0]].map(p=>at(...p));
  const poleHalf = seed.poleWidth/2, half = seed.width/2;
  const colliders = [
    {id:seed.id+':pole',rings:[rect(-poleHalf,poleHalf,-poleHalf,poleHalf)],minHeight:0,height:seed.poleHeight,noDoor:true},
    {id:seed.id+':plaque',rings:[rect(-half,half,-depth/2,depth/2)],minHeight:bottom,height:top,noDoor:true},
  ];
  const squareMetres = polygons => polygons.reduce((sum,rings)=>sum+rings.reduce((n,r,i)=>{
    const o=r[0];return n+(i?-1:1)*Math.abs(r.slice(1).reduce((s,p,j)=>s+(r[j][0]-o[0])*(p[1]-o[1])-(p[0]-o[0])*(r[j][1]-o[1]),0)/2);
  },0),0)*111320*111320*Math.cos(seed.position[1]*Math.PI/180);
  const conflicts = [];
  for (const [index,obstacle] of obstacles.entries()) {
    const rings = obstacle.rings || obstacle;
    if (colliders.some(c=>squareMetres(pc.intersection(c.rings,rings))>1e-6)) conflicts.push(obstacle.id ?? index);
  }
  const geometry = emptyGeometry(), mediumGeometry = emptyGeometry();
  const result = {
    ...seed,axis,normal,depth,geometry,mediumGeometry,colliders:[],
    dimensionsEstimated:true,positionMeasured:false,currentAppearanceVerified:false,publicAdmissionVerified:false,
    textureFreeColour:seed.boardColour || '#285782',
    sourceGaps:[
      'January 2016 appearance only; current sign existence/wording and source publication/upload dates remain unverified.',
      'Pole position, axis, letter scale, plaque/pole dimensions and small plaque depth are model estimates, not measured GPS.',
      'The street-name plaque supplies no official service, private admission, new road rule or blanket pavement.',
    ],
    held:conflicts.length>0,
    heldParts:conflicts.length?[{id:seed.id,reason:'Estimated sign overlaps retained native/road/ground/solid exclusion',conflicts}]:[],
    counts:{nearVertices:0,mediumVertices:0,colliders:0},
  };
  if (result.held) return result;

  function quad(target,points,colour,uvs = Array(4).fill(style.solid)) {
    const start=target.positions.length/3,c=new T.Color(colour).toArray();
    for (const [i,p] of points.entries()) {target.positions.push(...p);target.colors.push(...c);target.uv.push(...uvs[i]);}
    target.indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function box(target,u0,u1,v0,v1,base,ceiling,colour,buriedBottom) {
    const p=(u,y,v)=>point(u,y,v);
    quad(target,[p(u0,base,v0),p(u1,base,v0),p(u1,ceiling,v0),p(u0,ceiling,v0)],colour);
    quad(target,[p(u1,base,v1),p(u0,base,v1),p(u0,ceiling,v1),p(u1,ceiling,v1)],colour);
    quad(target,[p(u0,base,v1),p(u0,base,v0),p(u0,ceiling,v0),p(u0,ceiling,v1)],colour);
    quad(target,[p(u1,base,v0),p(u1,base,v1),p(u1,ceiling,v1),p(u1,ceiling,v0)],colour);
    quad(target,[p(u0,ceiling,v0),p(u1,ceiling,v0),p(u1,ceiling,v1),p(u0,ceiling,v1)],colour);
    if (!buriedBottom) quad(target,[p(u0,base,v1),p(u1,base,v1),p(u1,base,v0),p(u0,base,v0)],colour);
  }
  for (const target of [geometry,mediumGeometry]) {
    box(target,-poleHalf,poleHalf,-poleHalf,poleHalf,0,seed.poleHeight,seed.poleColour || '#7c807a',true);
    box(target,-half,half,-depth/2,depth/2,bottom,top,result.textureFreeColour,false);
  }
  // The original horizontal glyph bitmap is stored clockwise in a vertical
  // atlas slot: glyph x(left→right) increases V; glyph y(bottom→top) increases U.
  // Paint top-down glyph(x,y) at atlas(58-y,2+x). North→south local u is screen
  // left on the east side, so reverse it there; west side uses forward local u.
  const [u,v,U,V] = style.closeStreetSign || [48.5/style.width,.5/style.height,63.5/style.width,62.5/style.height];
  const rotatedUvs = [[u,v],[u,V],[U,V],[U,v]], outset = depth/2+.001;
  const labels = [
    {side:'east-normal',outward:normal,u:[half,-half,-half,half],out:outset},
    {side:'west-normal',outward:normal.map(v=>-v),u:[-half,half,half,-half],out:-outset},
  ];
  result.labels = [];
  for (const label of labels) {
    const start = geometry.positions.length/3;
    quad(geometry,label.u.map((x,i)=>point(x,i<2?bottom:top,label.out)),'#ffffff',rotatedUvs);
    result.labels.push({side:label.side,outwardEastNorth:label.outward,vertexStart:start,vertexCount:4});
  }
  result.colliders=colliders;
  result.counts={nearVertices:geometry.positions.length/3,mediumVertices:mediumGeometry.positions.length/3,colliders:colliders.length};
  if (result.counts.nearVertices>160) throw Error('Street-sign near geometry exceeds 160 vertices');
  return result;
}
