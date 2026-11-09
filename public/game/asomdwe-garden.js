import * as T from './three.module.js';
import {ASOM_URN} from './castle-asomdwe-data.js';

// Original static meshes from the July 2026 frontal reference. No source pixels.
// Fluting is part of the mesh, not a separate object/callback per decorative rib.
export function asomUrnGeometry({collar=false,medium=false}={}) {
  const source=collar?ASOM_URN.collarProfile:ASOM_URN.bodyProfile;
  const profile=medium&&!collar?source.filter((_,i)=>[0,2,4].includes(i)):source;
  const segments=medium?8:12,positions=[],uv=[],indices=[];
  for(let row=0;row<profile.length;row++) {
    const [radius,y]=profile[row];
    for(let side=0;side<=segments;side++) {
      const angle=side/segments*Math.PI*2;
      const depth=collar?.025:.06,flute=medium?0:(side%2?-depth:depth);
      positions.push(Math.sin(angle)*(radius+flute),y,Math.cos(angle)*(radius+flute));
      uv.push(side/segments,row/(profile.length-1));
      if(row&&side) {
        const a=(row-1)*(segments+1)+side-1,b=a+1,c=a+segments+1,d=c+1;
        indices.push(a,b,c,b,d,c);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

const textures=new Map();
export function asomGardenTexture(kind) {
  if(!['clay','leaves'].includes(kind))throw Error('Unknown memorial garden surface');
  if(textures.has(kind))return textures.get(kind);
  const size=64,data=new Uint8Array(size*size*4);
  let seed=731;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const leaves=kind==='leaves'?Array.from({length:96},()=>{const angle=random()*Math.PI*2;return {x:random()*size,y:random()*size,cos:Math.cos(angle),sin:Math.sin(angle),length:2+random()*2,width:.8+random()*1.2,tone:215+random()*30};}):[];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const hash=((x*73856093)^(y*19349663))>>>0,grain=(hash%29)-14;
    const ribs=Math.pow(Math.max(0,Math.cos(x/size*Math.PI*12)),8);
    let tone=kind==='clay'?230-ribs*38+grain-(y>size*.72?(hash%19):0):180+grain*.5;
    for(const leaf of leaves){const dx=((x-leaf.x+size*1.5)%size)-size/2,dy=((y-leaf.y+size*1.5)%size)-size/2,u=(dx*leaf.cos+dy*leaf.sin)/leaf.length,v=(-dx*leaf.sin+dy*leaf.cos)/leaf.width;if(u*u+v*v<1)tone=leaf.tone+grain*.3;}
    const i=(y*size+x)*4,value=Math.max(0,Math.min(255,tone));
    data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
  }
  const texture=new T.DataTexture(data,size,size);texture.name='worldfolk-asomdwe-'+kind;
  texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.userData.shared=true;texture.needsUpdate=true;
  textures.set(kind,texture);return texture;
}

export function asomMarkerGeometry() {
  // Solid five-sided profile with an inclined dedication face. Leave it blank:
  // the current photo establishes its form, not readable dedication text.
  const shape=new T.Shape([[-.7,0],[.7,0],[.7,1.3],[-.05,1.3],[-.7,.75]].map(([z,y])=>new T.Vector2(z,y)));
  const geometry=new T.ExtrudeGeometry(shape,{depth:1.4,steps:1,bevelEnabled:false});
  geometry.translate(0,0,-.7);geometry.rotateY(Math.PI/2);
  return geometry;
}
