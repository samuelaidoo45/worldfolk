import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

const emptyGeometry = () => ({positions: [], colors: [], uv: [], indices: []});
const finite = (value, name, min = 0) => {
  if (!Number.isFinite(value) || value <= min) throw Error('Invalid screened-office ' + name);
  return value;
};

// Only the photographed north end and upper western screens are authored.
// Quads paint the existing native body; they neither open a private room nor
// establish the southern wing height, roof assembly or current appearance.
export function prepareCloseScreenOffice(seed, building) {
  if (seed.sourceId !== building.id) throw Error('Screened-office native ID mismatch');
  const wallHeight = finite(building.wallHeight, 'wall height');
  const geometry = emptyGeometry(), mediumGeometry = emptyGeometry(), faces = [];
  const screenRegion = style.closeScreen || style.lowPerforation;
  const colours = {
    frame: seed.frameColour || '#c5c2af',
    screen: seed.screenColour || '#ffffff',
    mediumScreen: seed.mediumScreenColour || '#999b89',
    louvreBack: seed.louvreBackColour || '#424941',
    louvreSlat: seed.louvreSlatColour || '#9b9d8d',
  };

  function quad(target, points, colour, region = style.solid) {
    const start = target.positions.length / 3, c = new T.Color(colour).toArray();
    const uv = region.length === 4
      ? [[region[0],region[1]],[region[2],region[1]],[region[2],region[3]],[region[0],region[3]]]
      : Array(4).fill(region);
    for (const [i,p] of points.entries()) {
      target.positions.push(...p); target.colors.push(...c); target.uv.push(...uv[i]);
    }
    target.indices.push(start,start+1,start+2,start,start+2,start+3);
  }

  function face(faceIndex, role) {
    const ring = building.rings[0];
    if (!Number.isInteger(faceIndex) || faceIndex < 0 || faceIndex >= ring.length - 1) {
      throw Error('Invalid screened-office face index');
    }
    const a = ring[faceIndex], b = ring[faceIndex+1];
    const dx = (b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180);
    const dy = (b[1]-a[1])*111320, length = finite(Math.hypot(dx,dy), 'face length');
    const axis = [dx/length,dy/length], midpoint = a.map((v,k)=>(v+b[k])/2);
    let normal = [-axis[1],axis[0]];
    if (areaInside(offsetMetres(midpoint,...normal),building.rings)) normal = normal.map(v=>-v);
    const at = (u,y,outset) => {
      const p = offsetMetres(a,axis[0]*u+normal[0]*outset,axis[1]*u+normal[1]*outset);
      return [p[0],y,p[1]];
    };
    const panel = (target,left,right,bottom,top,colour,region,outset = .018) => {
      if (!(left >= 0 && right <= length && right > left && bottom > 0 && top > bottom && top < wallHeight)) {
        throw Error('Screened-office panel outside observed native face/height');
      }
      quad(target,[at(left,bottom,outset),at(right,bottom,outset),at(right,top,outset),at(left,top,outset)],colour,region);
    };
    const metadata = {role,faceIndex,length,axis,normal,dimensionsEstimated:true};
    faces.push(metadata);
    return {length,panel,metadata};
  }

  const screen = face(seed.screenFaceIndex ?? 0, 'upper-west-screen');
  const startFraction = seed.screenStartFraction ?? .12, endFraction = seed.screenEndFraction ?? .95;
  const bays = seed.screenBays ?? 3, pierWidth = finite(seed.pierWidth ?? .24, 'pier width');
  const bandHeight = finite(seed.bandHeight ?? .24, 'band height');
  const rows = seed.screenRows || [[4.05,6.65],[7.0,9.6]];
  if (!(startFraction > 0 && endFraction < 1 && endFraction > startFraction)
    || !Number.isInteger(bays) || bays < 1 || bays > 5 || rows.length !== 2) {
    throw Error('Invalid screened-office upper screen layout');
  }
  const left = screen.length*startFraction, right = screen.length*endFraction, span = (right-left)/bays;
  if (span <= pierWidth*2) throw Error('Screened-office bays too narrow');
  for (const [bottom,top] of rows) {
    finite(bottom,'screen row base'); finite(top,'screen row top');
    for (let i=0;i<bays;i++) {
      const lo = left+i*span+pierWidth/2, hi = left+(i+1)*span-pierWidth/2;
      screen.panel(geometry,lo,hi,bottom,top,colours.screen,screenRegion);
      screen.panel(mediumGeometry,lo,hi,bottom,top,colours.mediumScreen);
    }
  }
  const screenBottom = rows[0][0], screenTop = rows.at(-1)[1];
  if (rows[0][1] >= rows[1][0]) throw Error('Screened-office rows overlap');
  // The pale structure uses flat strips, not newly invented deep columns.
  // Four piers and three horizontal bands preserve the bay rhythm at distance.
  for (const target of [geometry,mediumGeometry]) {
    for (let i=0;i<=bays;i++) {
      const center = left+i*span;
      screen.panel(target,center-pierWidth/2,center+pierWidth/2,screenBottom-bandHeight/2,screenTop+bandHeight/2,colours.frame,style.solid,.026);
    }
    for (const y of [screenBottom,(rows[0][1]+rows[1][0])/2,screenTop]) {
      screen.panel(target,left-pierWidth/2,right+pierWidth/2,y-bandHeight/2,y+bandHeight/2,colours.frame,style.solid,.028);
    }
  }
  Object.assign(screen.metadata,{startFraction,endFraction,bays,rows,pierWidth,bandHeight,lowerFacadeObscured:true});

  const north = face(seed.northFaceIndex ?? 1, 'partial-north-end');
  if (north.metadata.faceIndex === screen.metadata.faceIndex) throw Error('Screen and north end must be different faces');
  const fractions = seed.northWindowFractions || [.20,.50,.80];
  const centers = seed.northWindowRows || [5.0,8.25];
  const width = finite(seed.northWindowWidth ?? .9,'north louvre width');
  const height = finite(seed.northWindowHeight ?? 1.15,'north louvre height');
  if (!fractions.length || fractions.length > 4 || centers.length !== 2
    || fractions.some((v,i)=>!Number.isFinite(v) || v<=0 || v>=1 || fractions.indexOf(v)!==i)) {
    throw Error('Invalid screened-office north louvre layout');
  }
  for (const y of centers) for (const fraction of fractions) {
    const x = north.length*fraction, bottom = y-height/2, top = y+height/2;
    north.panel(geometry,x-width/2,x+width/2,bottom,top,colours.louvreBack);
    north.panel(mediumGeometry,x-width/2,x+width/2,bottom,top,colours.louvreBack);
    // Three pale blades and top/bottom caps suggest the photographed louvres;
    // their count, dimensions and positions remain a bounded facade estimate.
    for (const ratio of [.25,.5,.75]) {
      const bladeY = bottom+height*ratio;
      north.panel(geometry,x-width/2,x+width/2,bladeY-.035,bladeY+.035,colours.louvreSlat,style.solid,.026);
    }
    for (const capY of [bottom,top]) {
      north.panel(geometry,x-width/2-.06,x+width/2+.06,capY-.045,capY+.045,colours.frame,style.solid,.028);
    }
  }
  Object.assign(north.metadata,{windowFractions:fractions,windowRows:centers,windowWidth:width,windowHeight:height,openingCountEstimated:true});
  const vertices = geometry.positions.length/3;
  if (vertices > 320) throw Error('Screened-office near facade exceeds 320 vertices');
  return {
    ...seed,faces,geometry,mediumGeometry,
    dimensionsEstimated:true,currentAppearanceVerified:false,publicAdmissionVerified:false,
    hiddenFacadesNeutral:true,lowerFacadeObscured:true,roofAssemblyUnverified:true,
    atlasRegion:style.closeScreen?'closeScreen':'lowPerforation',
    counts:{screenPanels:bays*rows.length,northLouvres:fractions.length*centers.length,nearVertices:vertices,mediumVertices:mediumGeometry.positions.length/3},
  };
}
