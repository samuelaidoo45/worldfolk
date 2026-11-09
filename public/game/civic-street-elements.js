import {VALCO_MAIN_TREE} from './valco-main-tree-data.js';
import {CIVIC_STREET_STYLE as style} from './civic-street-style.js';
import * as T from './three.module.js';
import {offsetMetres} from './motion.js';
import {CIVIC_FINANCE_WEST_ENVIRONMENT,CIVIC_FINANCE_WEST_NATURE,CIVIC_FINANCE_GUARDHOUSE,CIVIC_FINANCE_NORTH_CANOPY,CIVIC_FINANCE_COMPOUND_WALL,CIVIC_FINANCE_BOUNDARY_NATURE,CIVIC_FINANCE_COVER_RELIEF,CIVIC_FINANCE_GUARD_BASE,CIVIC_FINANCE_POLE,CIVIC_FINANCE_GATE_FURNITURE} from './civic-roadside-map.js';
import {CIVIC_WEST_OFFICE,CIVIC_FINANCE_WEST_FACADES,CIVIC_FINANCE_CLOSE_SIGN,CIVIC_FINANCE_CLOSE_SHELTER,CIVIC_FINANCE_CLOSE_SCREEN,CIVIC_FINANCE_LOW,CIVIC_FINANCE_EASTERN,CIVIC_FINANCE_OPPOSITE,CIVIC_FINANCE_FRONTAGE,CIVIC_RAISED_WALKS,CIVIC_SOLAR_STREETLIGHTS,CIVIC_ACCESS_BOARDS,CIVIC_WEST_COMPOUND,CIVIC_NORTH_COURT,CIVIC_WATER_TOWER,CIVIC_VALCO_ROADSIDE,CIVIC_VALCO_ROOF_ARRAY,CIVIC_VALCO_COMPOUND,CIVIC_VALCO_SOUTHWEST_ROADSIDE} from './civic-roadside-map.js';

// Original 5x7 geometric lettering. Research pixels/font files are not assets.
const noticeGlyphs={
 A:['01110','10001','10001','11111','10001','10001','10001'],B:['11110','10001','10001','11110','10001','10001','11110'],
 C:['01111','10000','10000','10000','10000','10000','01111'],D:['11110','10001','10001','10001','10001','10001','11110'],
 F:['11111','10000','10000','11110','10000','10000','10000'],W:['10001','10001','10001','10101','10101','10101','01010'],
 E:['11111','10000','10000','11110','10000','10000','11111'],G:['01111','10000','10000','10111','10001','10001','01111'],
 H:['10001','10001','10001','11111','10001','10001','10001'],I:['11111','00100','00100','00100','00100','00100','11111'],
 K:['10001','10010','10100','11000','10100','10010','10001'],L:['10000','10000','10000','10000','10000','10000','11111'],
 M:['10001','11011','10101','10101','10001','10001','10001'],N:['10001','11001','10101','10011','10001','10001','10001'],
 O:['01110','10001','10001','10001','10001','10001','01110'],P:['11110','10001','10001','11110','10000','10000','10000'],
 R:['11110','10001','10001','11110','10100','10010','10001'],S:['01111','10000','10000','01110','00001','00001','11110'],
 T:['11111','00100','00100','00100','00100','00100','00100'],U:['10001','10001','10001','10001','10001','10001','01110'],V:['10001','10001','10001','10001','10001','01010','00100'],
 Y:['10001','10001','01010','00100','00100','00100','00100']
};
export {noticeGlyphs as CIVIC_NOTICE_GLYPHS};
function drawNotice(data,lines){
  const pixel=(x,y,rgb)=>{const i=(y*style.width+x)*4;data.set([...rgb,255],i);};
  for(let y=0;y<60;y++)for(let x=64;x<192;x++)pixel(x,y,x<66||x>=190||y<2||y>=58?[240,241,229]:[34,72,132]);
  lines.forEach((line,row)=>{
    const left=64+Math.floor((128-(line.length*6-1))/2),top=8+row*12;
    [...line].forEach((char,i)=>{if(char===' ')return;const glyph=noticeGlyphs[char];if(!glyph)throw Error('Missing notice glyph: '+char);
      glyph.forEach((s,y)=>[...s].forEach((v,x)=>{if(v==='1')pixel(left+i*6+x,59-(top+y),[249,248,234]);}));
    });
  });
}

let solarTexture;
function solarCellTexture(){
  if(solarTexture)return solarTexture;
  const data=new Uint8Array(style.width*style.height*4);
  for(let y=0;y<style.height;y++)for(let x=0;x<style.width;x++){
    let tone=255;
    if(x<48&&y<48)tone=x%8<1||y%12<1?242:205+(x%8)*2;
    // Restrained mortar contrast keeps the original block rhythm legible
    // without the strong moire bands seen in the built roadside review.
    if(x<384&&y>=64){const row=Math.floor((y-64)/6),u=(x+(row%2))%2,v=(y-64)%6;tone=u===0||v===0?211:223+((x*17+y*11)%9);}
    const i=(y*style.width+x)*4;data[i]=data[i+1]=data[i+2]=tone;data[i+3]=255;
  }
  // Original whitewashed stone and open hexagons in the remaining24x8 strip.
  // Keep old fan, wire, perforation, ground and all white-paint samples intact.
  for(let y=48;y<56;y++)for(let x=896;x<904;x++){
    const px=x-896,py=y-48,mortar=py%4===0||(px+(py<4?0:4))%8===0;
    const tone=mortar?211:234+((px*17+py*11)%9);
    data.set([tone,tone-1,tone-4,255],(y*style.width+x)*4);
  }
  for(let y=48;y<56;y++)for(let x=904;x<920;x++){
    const dx=Math.abs((x-904)%8-3.5),dy=Math.abs(y-48-3.5);
    const hole=dx<=2.5&&dy<=2.5&&dy+dx*.55<3.2;
    data.set([255,255,255,hole?0:255],(y*style.width+x)*4);
  }
  // Whole-bay original stone finish in unused pixels above the planting slot.
  // Six small weathered courses estimate the observed whitewash rhythm without
  // subdividing every stone into another planar quad. Existing slots stay intact.
  for(let y=110;y<128;y++)for(let x=448;x<512;x++){
    const course=Math.floor((y-110)/3),row=(y-110)%3;
    const joint=((x-448)+(course%2)*8)%16===0;
    const tone=row===0||joint?211:234+((x*17+y*11)%9);
    data.set([tone,tone-1,tone-4,255],(y*style.width+x)*4);
  }
  // Original compact glyph cells in the unused solar-margin rows48..61.
  // Keep row62/63 and the older solar/paving samples white and unchanged.
  for(const [char,region]of Object.entries(style.financeGuardGlyphs)){
    const x=Math.round(region[0]*style.width-.5),y=Math.round(region[1]*style.height-.5);
    noticeGlyphs[char].forEach((row,j)=>[...row].forEach((v,i)=>{if(v==='1')data.set([31,58,105,255],((y+6-j)*style.width+x+i)*4);}));
  }
  drawNotice(data,CIVIC_ACCESS_BOARDS[0].lines);
  const sign=CIVIC_WEST_COMPOUND.entrance.historicSign,left=192+Math.floor((192-(sign.length*6-1))/2);
  for(let y=0;y<16;y++)for(let x=192;x<384;x++){const i=(y*style.width+x)*4;data.set([221,218,201,255],i);}
  [...sign].forEach((char,i)=>{if(char===' ')return;const glyph=noticeGlyphs[char];if(!glyph)throw Error('Missing booth glyph: '+char);glyph.forEach((s,y)=>[...s].forEach((v,x)=>{if(v==='1')data.set([57,65,59,255],((11-y)*style.width+left+i*6+x)*4);}));});
  // Two legible main lines of the dated green Valco board; original glyphs.
  for(let y=16;y<63;y++)for(let x=192;x<384;x++)data.set(x<194||x>=382||y<18||y>=61?[221,218,201,255]:[80,116,95,255],(y*style.width+x)*4);
  CIVIC_VALCO_COMPOUND.entranceSign.lines.forEach((line,row)=>{
    const scale=row?2:1,left=192+Math.floor((192-(line.length*6-1)*scale)/2),top=row?31:49;
    [...line].forEach((char,i)=>{if(char===' ')return;const glyph=noticeGlyphs[char];if(!glyph)throw Error('Missing Valco glyph: '+char);glyph.forEach((s,y)=>[...s].forEach((v,x)=>{if(v==='1')for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++)data.set([249,248,234,255],((top-y*scale+dy)*style.width+left+i*6*scale+x*scale+dx)*4);}));});
  });
  // Original diamond-lattice recess pattern, isolated from all earlier slots.
  for(let y=0;y<64;y++)for(let x=384;x<512;x++){const u=(x-384)/12,v=y/28,band=t=>{const f=((t%1)+1)%1;return f<.12||f>.88;};data.set(band(u+v)||band(u-v)?[221,211,172,255]:[75,78,62,255],(y*style.width+x)*4);}
  // Original twig and paired leaflets in a previously unused 64px atlas slot.
  // Existing signs, paving, lattice and the plain-white paint sample stay intact.
  for(let y=64;y<128;y++)for(let x=384;x<448;x++){
    const px=x-384,py=y-64;let inside=false;
    for(const cx of[12,32,52])for(const cy of[12,32,52]){
      const angle=((cx+cy)%5)*.4-.8,dx=px-cx,dy=py-cy,lx=dx*Math.cos(angle)+dy*Math.sin(angle),ly=-dx*Math.sin(angle)+dy*Math.cos(angle);
      if(Math.abs(lx)<.85&&Math.abs(ly)<8)inside=true;
      for(let row=0;row<6;row++)for(const side of[-1,1]){
        const ex=side*(3.1+row*.3),ey=-6+row*2.4,rx=(lx-ex)*.85+(ly-ey)*side*.5,ry=-(lx-ex)*side*.5+(ly-ey)*.85;
        if((rx/3.1)**2+(ry/1.25)**2<1)inside=true;
        if(Math.abs(ly-ey-side*lx*.3)<.55&&side*lx>0&&side*lx<5.5)inside=true;
      }
    }
    data.set([255,255,255,inside?255:0],(y*style.width+x)*4);
  }
  // Original low-cover/soil flecks in unused pixels, not an aerial texture.
  // Leave y110..127 white so old solid-paint UVs at (.9,.9) stay exact.
  for(let y=64;y<110;y++)for(let x=448;x<512;x++){
    // Mix integer bits rather than modulo rows, which produce a conspicuous
    // woven/star repeat when viewed along the ground at an oblique angle.
    let hash=Math.imul((x-448)^0x9e3779b9,1597334677)^Math.imul((y-64)^0x85ebca6b,3812015801);
    hash=Math.imul(hash^(hash>>>16),2246822507);
    const n=(hash^(hash>>>13))>>>0,soil=n%101<24,strand=(n>>>8)%17<3;
    const tone=soil?196:strand?233:214+(n>>>16)%18;
    data.set([tone,soil?tone-12:Math.min(255,tone+8),soil?tone-22:tone-15,255],(y*style.width+x)*4);
  }
  // Full Finance Drive wall bay: pale lower panel, diamond band, narrow piers
  // and cap. One repeat per bay avoids geometry for unmeasured finish relief.
  for(let y=0;y<128;y++)for(let x=512;x<768;x++){
    const px=x-512,post=px<10||px>=246,cap=y>=120;
    let colour=post||cap?[232,223,195]:[221,211,172];
    if(!post&&!cap&&y>=81){const u=px/24,v=(y-81)/14,band=t=>{const f=((t%1)+1)%1;return f<.12||f>.88;};colour=band(u+v)||band(u-v)?[221,211,172]:[75,78,62];}
    data.set([...colour,255],(y*style.width+x)*4);
  }
  // Original observed upper-office rhythm. Lower obscured floor stays neutral.
  // Uses spare pixels, leaving the existing (.9,.9) solid-white sample untouched.
  for(let y=0;y<128;y++)for(let x=768;x<896;x++){
    const px=x-768, row=[50,82,114].find(c=>Math.abs(y-c)<8.75);
    const window=row!==undefined&&((px>8&&px<56)||(px>72&&px<120));
    const frame=window&&(px%16<1.4||Math.abs(y-row)>7.1);
    const colour=window?(frame?[185,180,157]:[49,85,106]):[222,217,197];
    data.set([...colour,255],(y*style.width+x)*4);
  }
  for(let y=0;y<24;y++)for(let x=896;x<920;x++){
    const dx=x-907.5,dy=y-11.5,r=Math.hypot(dx,dy),fan=r<8&&(Math.abs(dx)<1.5||Math.abs(dy)<1.5||r>6.3);
    data.set(fan?[86,91,85,255]:[191,188,170,255],(y*style.width+x)*4);
  }
  // Separate original eastern-office upper rhythm, not the wide blue western
  // office window pattern. Stop below the solid-white sample at y115.
  for(let y=0;y<96;y++)for(let x=920;x<1024;x++){
    const u=(x-920+.5)/104,metres=(y+.5)/96*14.4;
    const row=[4.6,7.5,10.4,13.3].find(c=>Math.abs(metres-c)<.75);
    const window=row!==undefined&&Array.from({length:7},(_,i)=>(i+.5)/7).some(f=>Math.abs(u-f)<.0275);
    const division=Math.abs(u*7-Math.round(u*7))<.035;
    const weather=y>91?[174,175,165]:division?[201,201,190]:[225,224,214];
    data.set([...(window?[62,76,78]:weather),255],(y*style.width+x)*4);
  }
  // Original thin diamond wire, isolated in the eight unused rows between the
  // fan and perforation slots. Transparent holes keep the separate wall visible.
  for(let y=24;y<32;y++)for(let x=896;x<920;x++){
    const u=x-896,v=y-24,wire=(u+v)%4===0||((u-v)%4+4)%4===0;
    // Linear-filtered alpha narrows each wire below one texel instead of
    // making the small mesh diamonds into a heavy opaque screen.
    data.set([255,255,255,wire?235:0],(y*style.width+x)*4);
  }
  // Original historical block pattern and dated generic lettering.
  for(let y=32;y<48;y++)for(let x=896;x<920;x++){
    const px=(x-896)%4,py=(y-32)%5,pore=px>0&&px<3&&py>0&&py<3;
    data.set(pore?[88,82,65,255]:[202,187,150,255],(y*style.width+x)*4);
  }
  for(let y=96;y<111;y++)for(let x=924;x<1020;x++)data.set([231,230,217,255],(y*style.width+x)*4);
  [...'PHARMACY'].forEach((letter,i)=>noticeGlyphs[letter].forEach((row,y)=>[...row].forEach((v,x)=>{
    if(v==='1')for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)data.set([46,47,41,255],((109-y*2+dy)*style.width+926+i*12+x*2+dx)*4);
  })));
  // Original small rectangular breeze-block holes, not reference pixels.
  // Keep the legacy solid sample at(.9,.9) white and every older atlas slot intact.
  for(let y=112;y<128;y++)for(let x=928;x<1024;x++){
    const hole=(x-928)%3===1&&(y-112)%2===1,i=(y*style.width+x)*4;
    data.set(hole?[81,87,75,255]:[205,205,186,255],i);
  }
  // Original restrained concrete/soil grain. This occupies unused pixels;
  // it estimates weathering rather than reproducing photographed crack locations.
  for(let y=56;y<128;y++)for(let x=896;x<920;x++){
    const n=(x*17+y*31+x*y%19)%19,grain=(x*23+y*11)%37<3;
    const tone=grain?179+n:222+n;
    data.set([tone,tone,tone,255],(y*style.width+x)*4);
  }
  // Original FINANCE CL glyphs stored clockwise in the unused vertical slot.
  // Solar, notice, paving and legacy white samples stay unchanged.
  for(let y=0;y<63;y++)for(let x=48;x<64;x++)data.set([40,87,130,255],(y*style.width+x)*4);
  [...'FINANCE CL'].forEach((letter,i)=>{
    if(letter===' ')return;
    noticeGlyphs[letter].forEach((row,y)=>[...row].forEach((value,x)=>{
      if(value==='1')data.set([246,246,233,255],((2+i*6+x)*style.width+58-y)*4);
    }));
  });
  solarTexture=new T.DataTexture(data,style.width,style.height);solarTexture.name='worldfolk-starlets-street-atlas';solarTexture.colorSpace=T.SRGBColorSpace;
  // Keep the uniform white region exact at every distance for existing paint.
  solarTexture.magFilter=T.LinearFilter;solarTexture.minFilter=T.LinearFilter;solarTexture.generateMipmaps=false;solarTexture.needsUpdate=true;solarTexture.userData.shared=true;return solarTexture;
}

const porchStairTextures=new Map();
function porchStairAtlas(base,forecourt=false){
 if(porchStairTextures.has(forecourt))return porchStairTextures.get(forecourt);
 // Private copy for this package: prior atlas pixels/regions stay exact.
 // The unused vertical slot gives risers a restrained concrete tone; both
 // endpoints are white so horizontal tread planes retain their source colour.
 const height=forecourt?style.height*2:style.height,data=new Uint8Array(style.width*height*4);data.set(base.image.data);for(let y=64;y<128;y++)for(let x=48;x<64;x++){const tone=y<67||y>124?255:211;data.set([tone,tone,tone,255],(y*style.width+x)*4);}
 if(forecourt)for(let y=128;y<256;y++)for(let x=0;x<style.width;x++){const row=Math.floor((y-128)/2),shifted=x+(row%2)*2,joint=shifted%4===0||(y-128)%2===0;let hash=Math.imul(Math.floor(shifted/4)^0x9e3779b9,1597334677)^Math.imul(row^0x85ebca6b,3812015801);hash=Math.imul(hash^(hash>>>16),2246822507);const grain=((hash^(hash>>>13))>>>0)%5-2,tone=(joint?226:234)+grain;data.set([tone,tone,tone,255],(y*style.width+x)*4);}
 const porchStairTexture=new T.DataTexture(data,style.width,height);porchStairTexture.name=base.name;porchStairTexture.colorSpace=T.SRGBColorSpace;porchStairTexture.magFilter=porchStairTexture.minFilter=T.LinearFilter;porchStairTexture.generateMipmaps=false;porchStairTexture.needsUpdate=true;porchStairTexture.userData.shared=true;porchStairTexture.userData.civicPorchStairShading=true;porchStairTexture.userData.civicForecourtPaving=forecourt;if(forecourt)porchStairTexture.repeat.y=.5;porchStairTextures.set(forecourt,porchStairTexture);return porchStairTexture;
}
export function renderCivicStreetElements(k,h,detail='near',zone='west-north'){
  const paving=h.material('#aaa79b','paving');paving.userData.civicStreetPaving=true;
  // Reuse the existing pale painted-structure draw, preserving its colour and
  // physical parameters. Older faces sample the uniform white atlas region;
  // only PV tops sample cells. Vertex colours also survive texture-free LODs.
  const material=h.material('#d8d5c7','paint'),paint=material.color.toArray();let porchStairs=false,forecourtPaving=false;
  k.group.traverse(o=>{
    if(o.material!==material||!o.geometry)return;
    const geometry=o.geometry,count=geometry.attributes.position.count,colors=new Float32Array(count*3),uv=new Float32Array(count*2);
    const colour=o.userData.civicPaintColour?new T.Color(o.userData.civicPaintColour).toArray():paint;
    for(let i=0;i<count;i++){colors.set(colour,i*3);if(o.userData.civicForecourtUV&&detail!=='medium'){forecourtPaving=true;const slot=style.forecourtPaving,u=o.userData.civicForecourtUV;uv.set([slot[0]+(slot[2]-slot[0])*u[i*2],slot[1]+(slot[3]-slot[1])*u[i*2+1]],i*2);}else if(o.userData.civicPorchStairs&&detail!=='medium'){porchStairs=true;const slot=style.porchStairShade,odd=Math.round(geometry.attributes.position.getY(i)/.15)%2;uv.set([(slot[0]+slot[2])/2,odd?slot[3]:slot[1]],i*2);}else uv.set([.9,.9],i*2);}
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  });
  // Preserve thin courtyard floors/holes as well as street paint when packing.
  material.color.set('#ffffff');material.vertexColors=true;material.map=porchStairs||forecourtPaving?porchStairAtlas(solarCellTexture(),forecourtPaving):solarCellTexture();material.alphaTest=.45;material.userData.civicStreetSolarPaint=true;material.userData.civicStreetExactTopology=zone==='west-north'||zone==='west-south'||zone==='finance';
  const positions=[],colors=[],uv=[],indices=[],normalOverrides=[];
  for(const element of [VALCO_MAIN_TREE,CIVIC_FINANCE_GATE_FURNITURE,CIVIC_FINANCE_POLE,CIVIC_FINANCE_GUARD_BASE,CIVIC_FINANCE_COVER_RELIEF,CIVIC_FINANCE_COMPOUND_WALL,CIVIC_FINANCE_BOUNDARY_NATURE,CIVIC_FINANCE_NORTH_CANOPY,CIVIC_FINANCE_GUARDHOUSE,...CIVIC_RAISED_WALKS,...CIVIC_SOLAR_STREETLIGHTS,...CIVIC_ACCESS_BOARDS,CIVIC_WEST_COMPOUND.entrance,CIVIC_WEST_COMPOUND.fence,CIVIC_NORTH_COURT,CIVIC_WATER_TOWER,CIVIC_VALCO_ROADSIDE,CIVIC_VALCO_ROOF_ARRAY,CIVIC_VALCO_COMPOUND.entranceSign,CIVIC_VALCO_SOUTHWEST_ROADSIDE,CIVIC_FINANCE_FRONTAGE,CIVIC_FINANCE_OPPOSITE,CIVIC_FINANCE_EASTERN,CIVIC_FINANCE_WEST_FACADES,CIVIC_FINANCE_CLOSE_SIGN,CIVIC_FINANCE_CLOSE_SHELTER,CIVIC_FINANCE_CLOSE_SCREEN,CIVIC_FINANCE_LOW,CIVIC_FINANCE_LOW.boundary,...CIVIC_FINANCE_LOW.plants,...(CIVIC_WEST_OFFICE.parkingCanopies?[CIVIC_WEST_OFFICE.parkingCanopies]:[])].filter(e=>(e.zone||'west-north')===zone&&!e.renderAsphalt&&!e.renderGroundMaterial)){const spec=detail==='medium'&&element.mediumGeometry?element.mediumGeometry:element.geometry,base=positions.length/3;
    for(let i=0;i<spec.positions.length;i+=3){const[x,z]=h.local([spec.positions[i],spec.positions[i+2]]);positions.push(x,spec.positions[i+1],z);}
    const c=[...spec.colors],u=[...spec.uv];
    // Texture-free distant assets retain the blue notice identity. Tiny text
    // remains a near-view detail; the black/white pole stays at both levels.
    const labelStart=spec.noticeVertexStart??spec.labelVertexStart;
    if(detail==='medium'&&labelStart!==undefined)for(let i=labelStart;i<c.length/3;i++){
      c.splice(i*3,3,...new T.Color(element.textureFreeColour||'#224884').toArray());u.splice(i*2,2,...style.solid);
    }
    colors.push(...c);uv.push(...u);indices.push(...spec.indices.map(i=>i+base));
    // Selected cylindrical tree shafts carry smooth metre-space normals. Keep
    // them through the shared batch while other street faces retain their own
    // computed normals. This runs only during bounded model construction.
    for(const patch of spec.normalOverrides||[]){
      // Bounded prepared planes already use this civic east/up/south frame.
      // Other elements keep their existing geographic-vector conversion.
      if(patch.coordinateFrame==='east-up-south'){normalOverrides.push({vertexStart:base+patch.vertexStart,normals:patch.normals});continue;}
      const normals=[];
      for(let j=0;j<patch.normals.length;j+=3){
        const i=patch.vertexStart+j/3,p=[spec.positions[i*3],spec.positions[i*3+2]],a=h.local(p),
          b=h.local(offsetMetres(p,patch.normals[j],-patch.normals[j+2]));
        normals.push(...new T.Vector3(b[0]-a[0],patch.normals[j+1],b[1]-a[1]).normalize().toArray());
      }
      normalOverrides.push({vertexStart:base+patch.vertexStart,normals});
    }
  }
  for(const environment of [CIVIC_FINANCE_WEST_ENVIRONMENT,CIVIC_FINANCE_WEST_NATURE].filter(e=>e.zone===zone)){
    const spec=detail==='medium'?environment.mediumGeometry:environment.geometry,base=positions.length/3;
    for(let i=0;i<spec.positions.length;i+=3){const[x,z]=h.local([spec.positions[i],spec.positions[i+2]]);positions.push(x,spec.positions[i+1],z);}
    colors.push(...spec.colors);uv.push(...spec.uv);indices.push(...spec.indices.map(i=>i+base));
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  for(const patch of normalOverrides)geometry.attributes.normal.array.set(patch.normals,patch.vertexStart*3);
  k.mesh(geometry,material);
  // The local texture transform addresses the appended half while every old
  // geometry UV and original first128 rows remain unchanged.
}

// Batching expands paving triangles. Re-index only this new street material
// after batching, without quantisation, deleting faces or changing any attribute.
// This keeps the construction inside the existing precinct vertex gate.
export function indexCivicStreetGeometry(root){
  root.traverse(mesh=>{
    const old=mesh.geometry;if(!old||old.index||!(mesh.material?.userData.civicStreetPaving||mesh.material?.userData.civicStreetSolarPaint||mesh.material?.userData.civicFrontagePrepared))return;
    const entries=Object.entries(old.attributes);
    if(entries.some(([,a])=>a.isInterleavedBufferAttribute||!(a.array instanceof Float32Array)))throw Error('Unsupported civic paving attribute layout');
    const bits=entries.map(([name,a])=>({name,a,bits:new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length)}));
    const unique=new Map(),first=[],indices=[];
    for(let i=0;i<old.attributes.position.count;i++){
      const key=bits.map(({a,bits})=>Array.from(bits.subarray(i*a.itemSize,(i+1)*a.itemSize)).join(',')).join('|');
      let index=unique.get(key);if(index===undefined){index=first.length;unique.set(key,index);first.push(i);}indices.push(index);
    }
    const geometry=new T.BufferGeometry();
    for(const [name,a]of entries){const values=new Float32Array(first.length*a.itemSize);first.forEach((v,i)=>values.set(a.array.subarray(v*a.itemSize,(v+1)*a.itemSize),i*a.itemSize));geometry.setAttribute(name,new T.BufferAttribute(values,a.itemSize,a.normalized));}
    geometry.setIndex(indices);geometry.computeBoundingSphere();mesh.geometry=geometry;old.dispose();
  });
}

// Shared original planting atlas; callers retain its existing shared lifetime.
export {solarCellTexture as civicStreetAtlas};
