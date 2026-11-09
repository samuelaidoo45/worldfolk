import * as T from './three.module.js';
import {tagSurface} from './graphics-materials.js';
import {oakKit} from './oak-plaza-model.js';
import {GEESE_ENTRANCE,GEESE_GATE_FRAME,GEESE_GATE_PARTS} from './geese-entrance-data.js';
// Original compact bitmap lettering. No photograph pixels or remote fonts.
const letters={A:['01110','10001','10001','11111','10001','10001','10001'],C:['01111','10000','10000','10000','10000','10000','01111'],R:['11110','10001','10001','11110','10100','10010','10001'],L:['10000','10000','10000','10000','10000','10000','11111'],E:['11111','10000','10000','11110','10000','10000','11111'],I:['11111','00100','00100','00100','00100','00100','11111'],S:['01111','10000','10000','01110','00001','00001','11110'],U:['10001','10001','10001','10001','10001','10001','01110'],N:['10001','11001','11001','10101','10011','10011','10001'],D:['11110','10001','10001','10001','10001','10001','11110'],T:['11111','00100','00100','00100','00100','00100','00100'],O:['01110','10001','10001','10001','10001','10001','01110'],P:['11110','10001','10001','11110','10000','10000','10000'],K:['10001','10010','10100','11000','10100','10010','10001'],G:['01111','10000','10000','10111','10001','10001','01110'],'(':['00010','00100','01000','01000','01000','00100','00010'],')':['01000','00100','00010','00010','00010','00100','01000']};
export const GEESE_PLAQUE_LINES=['ACCRA  LEISURE','AND','RECREATIONAL PARK','(GEESE PARK)'];
let plaqueTexture;
function plaque(){if(plaqueTexture)return plaqueTexture;const w=256,h=128,pixels=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,v=19+((x*17+y*13)%5);pixels[i]=pixels[i+1]=pixels[i+2]=v;pixels[i+3]=255;}
 for(const [row,line] of GEESE_PLAQUE_LINES.entries()){const start=Math.floor((w-(line.length*12-2))/2),top=17+row*25;for(const [j,char] of [...line].entries())for(const [y,bits] of (letters[char]||[]).entries())for(let x=0;x<5;x++)if(bits[x]==='1')for(let yy=0;yy<2;yy++)for(let xx=0;xx<2;xx++){const i=((top+y*2+yy)*w+start+j*12+x*2+xx)*4;pixels[i]=pixels[i+1]=pixels[i+2]=239;}}
 const t=new T.DataTexture(pixels,w,h);t.name='geese-entrance-plaque';t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=2;t.flipY=true;t.userData.shared=true;t.needsUpdate=true;plaqueTexture=t;return t;}
// Three batched materials; no lights, animation, photo texture or shadow caster.
export function createGeeseEntrance(site=GEESE_ENTRANCE,{detail='near'}={}){const medium=detail==='medium',group=new T.Group(),k=oakKit(group),grey=tagSurface(new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.9,side:T.DoubleSide}),'paint'),metal=tagSurface(new T.MeshStandardMaterial({color:'#5e6862',roughness:.5,metalness:.2,side:T.DoubleSide}),'paint'),dark=Symbol('dark paint');group.name='Geese Park entrance';
 const tint=(geometry,color)=>{const rgb=new T.Color(color).toArray(),values=new Float32Array(geometry.attributes.position.count*3);for(let i=0;i<values.length;i+=3)values.set(rgb,i);geometry.setAttribute('color',new T.BufferAttribute(values,3));};
 const box=(ma,w,h,d,x,y,z)=>{const o=k.box(ma===dark?grey:ma,w,h,d,x,y,z);if(ma===grey||ma===dark)tint(o.geometry,ma===dark?'#252d29':'#888d88');return o;},p=GEESE_GATE_PARTS;
 const apron=k.mesh(new T.PlaneGeometry(17.4,5),grey,0,.065,-1.3);apron.rotation.x=-Math.PI/2;tint(apron.geometry,'#a9a69a');
 for(const pillar of p.pillars){box(grey,pillar.w,pillar.h,pillar.d,pillar.x,pillar.h/2,0);if(!medium)box(grey,.76,.1,.86,pillar.x,.22,0);}
 box(grey,p.plaque.w,p.plaque.h,p.plaque.d,p.plaque.x,p.plaque.h/2,0);box(grey,p.plaque.w+.12,.14,.55,p.plaque.x,p.plaque.h+.04,0);
 box(grey,p.booth.w,p.booth.h,p.booth.d,p.booth.x,p.booth.h/2,p.booth.z);box(grey,p.booth.w+.35,.18,p.booth.d+.35,p.booth.x,p.booth.h+.06,p.booth.z);
 box(dark,1.65,.85,.03,6.65,1.55,-.016);if(!medium){for(const y of [1.1,2])box(metal,1.85,.09,.12,6.65,y,-.065);for(const x of [5.73,6.65,7.57])box(metal,.06,.94,.1,x,1.55,-.075);}
 for(const y of [.14,2.45])box(metal,6.7,.08,.1,0,y,-.04);box(metal,.08,2.4,.1,0,1.3,-.04);
 const wire=(x,y,z,w,h)=>{const geo=new T.PlaneGeometry(w,h),o=k.mesh(geo,metal,x,y,z);return o;};
 // Crossed opaque ribbons give each slim bar thickness from oblique views.
 for(let x=-3.25;x<3.3;x+=medium?.65:.24){wire(x,1.3,0,medium?.06:.035,2.3);if(!medium)wire(x,1.3,0,.035,2.3).rotation.y=Math.PI/2;}
 if(medium)box(dark,4.2,1.9,.03,p.plaque.x,1.43,-.225);
 else{const ma=tagSurface(new T.MeshStandardMaterial({map:plaque(),roughness:.45,metalness:.06,side:T.DoubleSide}),'paint'),o=k.mesh(new T.PlaneGeometry(4.2,1.9),ma,p.plaque.x,1.43,-.225);o.rotation.y=Math.PI;}
 k.finish();group.updateMatrixWorld(true);const rotation=new T.Matrix4().makeRotationY(Math.atan2(GEESE_GATE_FRAME.axis[1],GEESE_GATE_FRAME.axis[0]));
 // Bake the geographic frame so construction workers and prebuilt LODs agree.
 group.traverse(o=>{if(o.isMesh){o.geometry.applyMatrix4(rotation.clone().multiply(o.matrixWorld));o.position.set(0,0,0);o.rotation.set(0,0,0);o.scale.set(1,1,1);o.updateMatrix();o.castShadow=false;}});return {group};}
