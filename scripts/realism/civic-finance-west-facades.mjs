import * as T from '../../public/game/three.module.js';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {CIVIC_STREET_STYLE as style} from '../../public/game/civic-street-style.js';

// Original 5×7 lettering for one observed historical inscription. No shared
// renderer import, photo pixels, current business service or text texture.
const glyphs = {
  C:['01111','10000','10000','10000','10000','10000','01111'],
  U:['10001','10001','10001','10001','10001','10001','01110'],
  S:['01111','10000','10000','01110','00001','00001','11110'],
  T:['11111','00100','00100','00100','00100','00100','00100'],
  O:['01110','10001','10001','10001','10001','10001','01110'],
  M:['10001','11011','10101','10101','10001','10001','10001'],
  H:['10001','10001','10001','11111','10001','10001','10001'],
  P:['11110','10001','10001','11110','10000','10000','10000'],
};
const empty = () => ({positions:[],colors:[],uv:[],indices:[]});
const positive = (n,label) => {
  if (!Number.isFinite(n) || n<=0) throw Error('Invalid Finance west facade '+label);
  return n;
};

// Flat painted observations only. The caller supplies native bodies/section
// heights/collision; this factory never creates another body or opens a room.
export function prepareFinanceWestFacades(seed, buildings) {
  if (!Array.isArray(buildings)) throw Error('Finance west facades need native building records');
  const sourceIds=[585974964,585974966],byId=new Map(buildings.map(b=>[b.id,b]));
  if (sourceIds.some(id=>buildings.filter(b=>b.id===id).length!==1)) throw Error('Finance west native source missing or duplicated');
  const geometry=empty(),mediumGeometry=empty(),faces=[],panels=[],letters=[];
  const palette={
    pale:seed.paleColour||'#d2d1c2',frame:seed.frameColour||'#d7d7c8',
    dark:seed.windowColour||'#424d51',red:seed.insetColour||'#855f51',
    blue:seed.blueColour||'#345c8f',shop:seed.shopColour||'#252b2d',
    slat:seed.shopSlatColour||'#565b59',text:seed.textColour||'#deded2',
  };
  function quad(g,points,colour) {
    const start=g.positions.length/3,c=new T.Color(colour).toArray();
    for(const p of points){g.positions.push(...p);g.colors.push(...c);g.uv.push(...style.solid);}
    g.indices.push(start,start+1,start+2,start,start+2,start+3);
    return start;
  }
  function face(group,role,expectedSource,expectedFace) {
    if (!group || group.sourceId!==expectedSource || group.faceIndex!==expectedFace) throw Error('Finance west source-bound face mismatch: '+role);
    const b=byId.get(group.sourceId),r=b.rings[0],i=group.faceIndex;
    positive(b.wallHeight,'native model wall height');
    if (!Number.isInteger(i)||i<0||i>=r.length-1)throw Error('Invalid Finance west face index');
    const height=seed.faceHeights?.[b.id]?.[i]??seed.faceHeights?.[b.id+':'+i];
    positive(height,'explicit face height');
    if(height>b.wallHeight+.000001)throw Error('Finance west face height exceeds prepared native body');
    if(b.id===585974966&&[8,9].includes(i)&&height>4.5)throw Error('Finance west shop face must stay at low section height');
    const a=r[i],end=r[i+1],dx=(end[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(end[1]-a[1])*111320;
    const length=positive(Math.hypot(dx,dy),'face length'),axis=[dx/length,dy/length],mid=a.map((v,k)=>(v+end[k])/2);
    let normal=[-axis[1],axis[0]];if(areaInside(offsetMetres(mid,...normal),b.rings))normal=normal.map(v=>-v);
    const at=(u,y,out=.016)=>{const p=offsetMetres(a,axis[0]*u+normal[0]*out,axis[1]*u+normal[1]*out);return[p[0],y,p[1]];};
    const info={sourceId:b.id,faceIndex:i,role,height,length,axis,normal,dimensionsEstimated:true};faces.push(info);
    function panel(left,right,bottom,top,colour,{near=true,medium=true,outset=.016,kind=role}={}) {
      if(![left,right,bottom,top,outset].every(Number.isFinite)||left<0||right>length||right<=left||bottom<0||top>height||top<=bottom||outset<.005||outset>.025) {
        throw Error('Finance west panel exceeds observed face/height bounds: '+kind);
      }
      const points=[at(left,bottom,outset),at(right,bottom,outset),at(right,top,outset),at(left,top,outset)];
      const vertexStart=near?quad(geometry,points,colour):null,mediumVertexStart=medium?quad(mediumGeometry,points,colour):null;
      panels.push({sourceId:b.id,faceIndex:i,kind,left,right,bottom,top,outset,vertexStart,mediumVertexStart});
    }
    return{...info,panel,at};
  }
  function interval(f,g) {
    const lo=g.startFraction??.04,hi=g.endFraction??.96;
    if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<0||hi>1||hi<=lo)throw Error('Invalid Finance west face interval');
    return[lo*f.length,hi*f.length];
  }
  function rows(rows,label) {
    if(!Array.isArray(rows)||!rows.length||rows.length>5)throw Error('Invalid Finance west '+label+' rows');
    for(const [i,r]of rows.entries())if(!r||!Number.isFinite(r.bottom)||!Number.isFinite(r.top)||r.top<=r.bottom||i&&r.bottom<=rows[i-1].top)throw Error('Finance west opening rows overlap or invalid');
    return rows;
  }

  const grid=face(seed.grid,'observed-grid',585974964,0),[left,right]=interval(grid,seed.grid),openingRows=rows(seed.grid.rows,'grid');
  const bays=seed.grid.bays;
  if(bays!==6||openingRows.length!==4)throw Error('Finance west observed grid needs six bays and four upper rows');
  const pier=positive(seed.grid.pierWidth??.18,'grid pier'),band=positive(seed.grid.bandHeight??.18,'grid band'),inset=positive(seed.grid.insetWidth??.2,'red inset');
  const span=(right-left)/bays;
  if(span<=pier+inset+.25)throw Error('Finance west grid bays too narrow');
  for(const r of openingRows)for(let i=0;i<bays;i++){
    const L=left+i*span+pier/2,R=left+(i+1)*span-pier/2-inset,mid=(L+R)/2,mullion=.055;
    grid.panel(L,mid-mullion/2,r.bottom,r.top,palette.dark,{kind:'grid-paired-window'});
    grid.panel(mid+mullion/2,R,r.bottom,r.top,palette.dark,{kind:'grid-paired-window'});
    grid.panel(mid-mullion/2,mid+mullion/2,r.bottom,r.top,palette.frame,{near:true,medium:false,outset:.02,kind:'grid-window-mullion'});
    grid.panel(R,R+inset,r.bottom,r.top,palette.red,{kind:'grid-red-inset'});
  }
  const B=openingRows[0].bottom-band/2,E=openingRows.at(-1).top+band/2;
  for(let i=0;i<=bays;i++){
    const x=left+i*span;grid.panel(x-pier/2,x+pier/2,B,E,palette.frame,{outset:.021,kind:'grid-pier'});
  }
  const bandLevels=[openingRows[0].bottom,...openingRows.slice(1).map((r,i)=>(openingRows[i].top+r.bottom)/2),openingRows.at(-1).top];
  for(const y of bandLevels)grid.panel(left-pier/2,right+pier/2,y-band/2,y+band/2,palette.pale,{outset:.022,kind:'grid-horizontal-band'});
  if((seed.grid.groundInserts||[]).length>4)throw Error('Too many selected Finance west ground inserts');
  for(const insert of seed.grid.groundInserts||[]){
    const[lo,hi]=interval(grid,insert);grid.panel(lo,hi,insert.bottom,insert.top,palette.blue,{kind:'selected-ground-blue-insert'});
  }

  const corner=face(seed.blueCorner,'blue-corner',585974964,5),[cL,cR]=interval(corner,seed.blueCorner);
  corner.panel(cL,cR,seed.blueCorner.bottom,seed.blueCorner.top,palette.blue,{kind:'observed-blue-corner'});
  const long=face(seed.longSlits,'long-thin-slits',585974964,4),[lL,lR]=interval(long,seed.longSlits);
  if(seed.longSlits.rows?.length!==4)throw Error('Finance west long slit face needs four observed rows');
  for(const r of rows(seed.longSlits.rows,'long slit'))long.panel(lL,lR,r.bottom,r.top,palette.dark,{kind:'observed-long-slit'});

  const small=face(seed.smallSlits,'high-small-slits',585974966,2),fraction=seed.smallSlits.centerFraction;
  if(!Number.isFinite(fraction)||fraction<=0||fraction>=1)throw Error('Invalid Finance west small slit fraction');
  const width=positive(seed.smallSlits.width,'small slit width'),x=small.length*fraction;
  if(seed.smallSlits.rows?.length!==5)throw Error('Finance west high slit face needs five observed rows');
  for(const r of rows(seed.smallSlits.rows,'small slit'))small.panel(x-width/2,x+width/2,r.bottom,r.top,palette.dark,{kind:'observed-high-small-slit'});

  const shop=face(seed.shop,'low-shop-front',585974966,8),side=face({...seed.shop,faceIndex:seed.shop.sideFaceIndex},'low-shop-side',585974966,9);
  const frontRange=interval(shop,{startFraction:seed.shop.frontStartFraction,endFraction:seed.shop.frontEndFraction});
  const sideRange=interval(side,{startFraction:seed.shop.sideStartFraction,endFraction:seed.shop.sideEndFraction});
  const shopBottom=seed.shop.bottom,shopTop=seed.shop.top,sideObserved=seed.shop.sideObserved!==false;
  faces.find(f=>f.sourceId===side.sourceId&&f.faceIndex===side.faceIndex).observed=sideObserved;
  shop.panel(...frontRange,shopBottom,shopTop,palette.shop,{kind:'closed-low-shop-front'});
  if(sideObserved)side.panel(...sideRange,shopBottom,shopTop,palette.shop,{kind:'closed-low-shop-side'});
  const slats=seed.shop.slatCount??8;
  if(!Number.isInteger(slats)||slats<1||slats>10)throw Error('Invalid Finance west shop slat count');
  const observedShopFaces=[{f:shop,r:frontRange},...(sideObserved?[{f:side,r:sideRange}]:[])];
  for(const f of observedShopFaces)for(let i=1;i<=slats;i++){
    const y=shopBottom+(shopTop-shopBottom)*i/(slats+1);
    f.f.panel(...f.r,y-.022,y+.022,palette.slat,{medium:i%2===0,outset:.02,kind:'closed-shop-horizontal-slat'});
  }
  if(seed.shop.text!=='CUSTOMS SHOP')throw Error('Finance west historical shop text must match observed inscription');
  const textWidth=positive(seed.shop.textWidth,'text width'),textHeight=positive(seed.shop.textHeight,'text height');
  const center=shop.length*seed.shop.textCenterFraction,centerY=seed.shop.textCenterHeight;
  if(!Number.isFinite(center)||!Number.isFinite(centerY)||center-textWidth/2<0||center+textWidth/2>shop.length||centerY-textHeight/2<0||centerY+textHeight/2>shop.height)throw Error('Finance west historical text exceeds low shop face');
  const logicalWidth=seed.shop.text.length*6-1,cellW=textWidth/logicalWidth,cellH=textHeight/7;
  const rightAlongAxis=-shop.axis[0]*shop.normal[1]+shop.axis[1]*shop.normal[0],direction=rightAlongAxis>=0?1:-1;
  // Left-to-right is derived from the exterior viewer's right axis, rather than
  // trusting native ring winding. Top-down source glyph rows become upward Y.
  for(const[charIndex,char]of[...seed.shop.text].entries()){
    if(char===' ')continue;const glyph=glyphs[char];if(!glyph)throw Error('Missing original Finance west glyph');
    for(const[row,line]of glyph.entries())for(let col=0;col<line.length;col++)if(line[col]==='1'){
      const leftPixel=charIndex*6+col-logicalWidth/2,u0=center+direction*leftPixel*cellW,u1=u0+direction*cellW;
      const y0=centerY-textHeight/2+(6-row)*cellH,y1=y0+cellH;
      const before=panels.length;shop.panel(Math.min(u0,u1),Math.max(u0,u1),y0,y1,palette.text,{medium:false,outset:.025,kind:'historical-shop-glyph'});
      letters.push({char,charIndex,row,col,panelIndex:before});
    }
  }
  const counts={nearVertices:geometry.positions.length/3,mediumVertices:mediumGeometry.positions.length/3,panels:panels.length,glyphQuads:letters.length};
  if(counts.nearVertices>1500||counts.mediumVertices>900)throw Error('Finance west observed facade geometry exceeds bounded allowance');
  return{
    ...seed,sourceIds,geometry,mediumGeometry,faces,panels,letters,counts,colliders:[],
    dimensionsEstimated:true,currentAppearanceVerified:false,publicAdmissionVerified:false,
    hiddenFacadesNeutral:true,paintOnly:true,historicalTextOnly:true,
    sourceGaps:[
      'September 2024 facade/bay/height estimates only; no current appearance or complete all-wing reconstruction.',
      'Face 8 of 585974966 carries the low shop; low-section face 9 stays neutral when unobserved, and the tall slit wall is face 2. Hidden source/body heights remain separate.',
      'CUSTOMS SHOP is historical lettering, not a current business, purchase service, tenant, admission or official function.',
      ...(sideObserved?[]:['Black ribbed objects in the closer source are forecourt water tanks, not a surveyed side wall; face 9 remains unpainted and tanks remain unplaced.']),
    ],
  };
}
