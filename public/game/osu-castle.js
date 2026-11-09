import * as T from './three.module.js';
import {createMahamaNeighbourhood} from './mahama-neighbourhood.js';
import {areaInside} from './mahama-neighbourhood-data.js';
import {OSU_CASTLE,OSU_CASTLE_MASSES} from './osu-castle-data.js';

// Original, static geometry. Historical photos establish the white ramparts,
// arched shutters and clay roofs, not present-day opening hours or room plans.
export function createOsuCastle(site=OSU_CASTLE){
 const result=createMahamaNeighbourhood(site,{masses:OSU_CASTLE_MASSES,baseGround:false,roofSubdivisions:1,
  renderMass(b,rings,k,h){const white=h.material(b.wallColor,'paint'),cap=h.material('#ddd9cc','paint'),tile=h.material(b.roofColor,'roof-tile');
   h.plate(rings,white,b.wallHeight);
   if(b.roof==='flat'){h.plate(rings,cap,.12,b.wallHeight);h.faces(rings,f=>f.part(white,f.len,.45,.25,0,b.wallHeight+.2,0));}else h.roof(b,rings,tile);
   // Facades follow only NATIVE boundary edges, not the artificial roof cuts.
   // The separate decorate pass adds openings once per native wall.
   return true;
  },
  decorate(k,h){const white=h.material('#f1eee5','paint'),trim=h.material('#e0dbcd','paint'),dark=h.material('#343d37','paint');
   // Flat arched recesses and stone rims avoid beveled extrusion and glass.
   function opening(f,u,y,w,height){
    function profile(path,width,h,dy=0){path.moveTo(-width/2,dy);path.lineTo(width/2,dy);path.lineTo(width/2,dy+h-width/2);path.absarc(0,dy+h-width/2,width/2,0,Math.PI,false);path.closePath();return path;}
    const shape=profile(new T.Shape(),w,height),rim=profile(new T.Shape(),w+.24,height+.2,-.1);
    rim.holes.push(profile(new T.Path(),w,height));
    for(const [s,ma,out] of [[rim,trim,.05],[shape,dark,.055]]){const mesh=k.mesh(new T.ShapeGeometry(s,5),ma,...f.at(u,y,out));mesh.rotation.y=f.yaw;}
   }
   for(const native of site.sourceIds){const masses=OSU_CASTLE_MASSES.filter(b=>(b.sourceId??b.id)===native),rings=(native===site.sourceId?site.rings:masses[0].rings).map(r=>r.map(h.local));
    const localMasses=masses.map(b=>({...b,localRings:b.rings.map(r=>r.map(h.local))}));
    h.faces(rings,f=>{const isMain=native===site.sourceId,mid=f.at(0,0),gate=isMain&&mid[2]<-28&&mid[0]>0&&f.len>25;
     if(gate){opening(f,0,.18,3.1,4.5);f.part(dark,1.35,1.0,.12,0,6.0,.08);f.part(trim,1.65,.15,.25,0,6.6,.12);}
     const bays=Math.floor(f.len/(isMain?6.5:9));
     for(let j=0;j<bays;j++){const u=(j+.5)*f.len/bays-f.len/2,p=f.at(u,0,-.08),mass=localMasses.find(b=>areaInside([p[0],p[2]],b.localRings))||localMasses[0],high=mass.wallHeight>12;
      if(gate&&Math.abs(u)<3.5)continue;
      if(!isMain){f.part(dark,1.2,1.35,.05,u,3,.035);continue;}
      for(let row=0;row<(high?3:1);row++){const y=high?1.1+row*3.9:mass.wallHeight-3.25;opening(f,u,y,high?1.25:1.05,high?2.45:1.65);
       if(high){const awning=f.part(dark,1.55,.09,1.0,u,y+1.72,.42);awning.rotateX(-.25);f.part(white,1.65,.16,.42,u,y-.08,.12);}
      }
     }
     f.part(trim,f.len,.18,.15,0,.14,.03);
    });
   }
  }
 });
 result.group.userData.osuCastle={sourceIds:[...site.sourceIds],courtyards:site.rings.length-1,referenceDates:['2017-06-17','2021 description'],dimensionsEstimated:true,exteriorOnly:true};
 return result;
}
