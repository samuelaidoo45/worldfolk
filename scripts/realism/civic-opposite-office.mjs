import * as T from '../../public/game/three.module.js';
import {offsetMetres,distanceMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';
import {prepareCivicLatticeBoundary} from './civic-lattice-boundary.mjs';
import {prepareOppositeApron} from './civic-opposite-apron.mjs';
import {prepareOfficeCanopy} from './civic-office-canopy.mjs';

function appendGeometry(target,source){
  const base=target.positions.length/3;
  for(const key of ['positions','colors','uv'])target[key].push(...source[key]);
  target.indices.push(...source.indices.map(i=>i+base));
}

function officeBoundary(seed,building,obstacles){
  const boundary=seed.boundary;
  if(!boundary)return null;
  const points=building.rings[0].slice(0,-1),center=[0,1].map(k=>points.reduce((n,p)=>n+p[k],0)/points.length);
  if(boundary.sourceId!==building.id||boundary.referenceId!==seed.referenceId||
    !['bayWidth','width','height','postWidth','postHeight','latticeBase','latticeTop'].every(k=>Number.isFinite(boundary[k]))||
    boundary.bayWidth<1||boundary.bayWidth>4||boundary.width<.07||boundary.width>.35||boundary.height<1||boundary.height>2||
    boundary.postWidth<.1||boundary.postWidth>.35||boundary.postHeight<boundary.height||boundary.postHeight>2.2||
    boundary.latticeBase<.2||boundary.latticeTop<=boundary.latticeBase||boundary.latticeTop>=boundary.height||
    ![boundary.a,boundary.b].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&distanceMetres(p,center)<40)||
    distanceMetres(boundary.a,boundary.b)<2||distanceMetres(boundary.a,boundary.b)>32||
    boundary.openPanels?.length||boundary.currentAppearanceVerified!==false||boundary.publicAdmissionVerified!==false)
    throw Error('Office boundary requires a bounded native/source estimate without invented admission');
  return prepareCivicLatticeBoundary(boundary,obstacles);
}

// Native plate plus historically observed north/east elevations. Dimensions and
// unit positions are estimates; hidden faces, current tenant and admission stay open.
export function prepareOppositeOffice(seed, building, obstacles=[],earlierSurfaces=[]) {
  const geometry = {positions: [], colors: [], uv: [], indices: []};
  const mediumGeometry = {positions: [], colors: [], uv: [], indices: []};
  const units = [], faces = [];
  function quad(g, points, colour, region = style.solid) {
    const start = g.positions.length / 3, c = new T.Color(colour).toArray();
    const uv = region.length === 4
      ? [[region[0],region[1]],[region[2],region[1]],[region[2],region[3]],[region[0],region[3]]]
      : Array(4).fill(region);
    for (const [i,p] of points.entries()) {g.positions.push(...p);g.colors.push(...c);g.uv.push(...uv[i]);}
    g.indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  for (const faceSeed of seed.faces) {
    const a = building.rings[0][faceSeed.faceIndex], b = building.rings[0][faceSeed.faceIndex+1];
    const dx = (b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180), dy = (b[1]-a[1])*111320;
    const length = Math.hypot(dx,dy), axis = [dx/length,dy/length], mid = a.map((v,k)=>(v+b[k])/2);
    let normal = [-axis[1],axis[0]];
    if (areaInside(offsetMetres(mid,...normal),building.rings)) normal = normal.map(v=>-v);
    const geo = (u,out) => offsetMetres(a,axis[0]*u+normal[0]*out,axis[1]*u+normal[1]*out);
    const point = (u,y,out=.012) => {const p=geo(u,out);return [p[0],y,p[1]];};
    const panel = (g,x,y,w,h,colour,region,out=.012) => quad(g,[point(x-w/2,y-h/2,out),point(x+w/2,y-h/2,out),point(x+w/2,y+h/2,out),point(x-w/2,y+h/2,out)],colour,region);
    panel(geometry,length/2,building.wallHeight/2,length,building.wallHeight,'#ffffff',style[seed.atlasRegion || 'oppositeOffice']);
    // Texture-free medium preserves the observed upper glazing groups and pale
    // floor bands without inventing hidden-side windows or blanking the identity.
    for (const y of seed.windowRows) for (const fraction of (seed.windowFractions || [.25,.75])) {
      panel(mediumGeometry,length*fraction,y,length*(seed.windowWidthFraction || .39),seed.windowHeight,seed.windowColor || '#31556a');
    }
    const frame = {faceIndex:faceSeed.faceIndex,length,axis,normal};faces.push(frame);
    for (const unitSeed of faceSeed.units) {
      const u=unitSeed.fraction*length, w=seed.unit.width, h=seed.unit.height, d=seed.unit.depth, base=unitSeed.base, back=.025;
      const ring=[geo(u-w/2,back),geo(u+w/2,back),geo(u+w/2,back+d),geo(u-w/2,back+d),geo(u-w/2,back)];
      const unit={id:seed.id+':unit:'+units.length,position:geo(u,back+d/2),rings:[ring],minHeight:base,height:base+h,noDoor:true,faceIndex:faceSeed.faceIndex,dimensionsEstimated:true};units.push(unit);
      for (const g of [geometry,mediumGeometry]) {
        for (const [i,j] of [[1,2],[2,3],[3,0]]) quad(g,[[ring[i][0],base,ring[i][1]],[ring[j][0],base,ring[j][1]],[ring[j][0],base+h,ring[j][1]],[ring[i][0],base+h,ring[i][1]]],'#b9b69f');
        quad(g,[point(u-w/2,base+h,back),point(u+w/2,base+h,back),point(u+w/2,base+h,back+d),point(u-w/2,base+h,back+d)],'#c9c4ad');
        quad(g,[point(u-w/2,base,back+d),point(u+w/2,base,back+d),point(u+w/2,base,back),point(u-w/2,base,back)],'#aaa58e');
      }
      panel(geometry,u,base+h/2,w*.64,h*.78,'#ffffff',style.oppositeFan,back+d+.002);
    }
  }
  const boundary=officeBoundary(seed,building,obstacles);
  if(boundary){appendGeometry(geometry,boundary.geometry);appendGeometry(mediumGeometry,boundary.mediumGeometry);}
  const apron=seed.apron?prepareOppositeApron(seed.apron,boundary,obstacles,earlierSurfaces):null;
  const roadsideCanopy=seed.roadsideCanopy?prepareOfficeCanopy(seed.roadsideCanopy,building,[...obstacles,...(boundary?.colliders||[]).map(c=>c.rings)]):null;
  if(roadsideCanopy){appendGeometry(geometry,roadsideCanopy.geometry);appendGeometry(mediumGeometry,roadsideCanopy.geometry);}
  return {...seed,...(boundary?{boundary}:{}),...(apron?{apron}:{}),...(roadsideCanopy?{roadsideCanopy}:{}),faces,units,colliders:[...units,...(boundary?.colliders||[]),...(roadsideCanopy?.colliders||[])],geometry,mediumGeometry,currentAppearanceVerified:false,dimensionsEstimated:true};
}
