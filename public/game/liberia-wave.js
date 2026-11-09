import * as T from './three.module.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
// Metres: X east, Z south, Y up. Complete selected panels, real through-openings.
export function createLiberiaWave(site){
 const group=new T.Group(),positions=[],colors=[],indices=[],lookup=new Map();
 const add=(p,color)=>{const key=p.join(',')+color;if(lookup.has(key))return lookup.get(key);const id=positions.length/3,c=new T.Color(color);positions.push(...p);colors.push(c.r,c.g,c.b);lookup.set(key,id);return id;};
 const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
 for(const panel of site.panels){
  const a=areaLocal(site,panel.a),b=areaLocal(site,panel.b),dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),normal=[-dz/length,dx/length],point=(x,y,z)=>[a[0]+dx*x/length+normal[0]*z,y,a[1]+dz*x/length+normal[1]*z];
  const top=u=>site.edgeHeight+(site.peakHeight-site.edgeHeight)*(1-(2*u-1)**2),outline=[[0,0],[length,0],...Array.from({length:site.topSegments+1},(_,j)=>{const u=1-j/site.topSegments;return[length*u,top(u)];})],hole=Array.from({length:site.openingSegments},(_,j)=>{const t=j/site.openingSegments*Math.PI*2;return[length*panel.openingU+site.openingRadius*Math.cos(t),site.openingCentreHeight+site.openingRadius*Math.sin(t)];}),shape=[...outline,...hole],faces=T.ShapeUtils.triangulateShape(outline.map(p=>new T.Vector2(...p)),[hole.map(p=>new T.Vector2(...p))]),front=shape.map(p=>add(point(...p,site.wallThickness/2),site.wallColor)),back=shape.map(p=>add(point(...p,-site.wallThickness/2),site.wallColor));
  for(const tri of faces){indices.push(...tri.map(i=>front[i]));indices.push(...tri.slice().reverse().map(i=>back[i]));}
  for(const[start,count]of[[0,outline.length],[outline.length,hole.length]])for(let j=0;j<count;j++){const i=start+j,k=start+(j+1)%count;quad(front[i],front[k],back[k],back[i]);}
  // Two visible dark bars, recessed within the same small aperture, same mesh/material.
  for(const offset of[-site.barOffset,site.barOffset]){const half=site.barWidth/2,x=length*panel.openingU+offset,rise=Math.sqrt(site.openingRadius**2-(Math.abs(offset)+half)**2),low=site.openingCentreHeight-rise,high=site.openingCentreHeight+rise,z=site.wallThickness/4,p=[[-half,-.012],[half,-.012],[half,.012],[-half,.012]],lo=p.map(v=>add(point(x+v[0],low,z+v[1]),site.barColor)),hi=p.map(v=>add(point(x+v[0],high,z+v[1]),site.barColor));for(let j=0;j<4;j++){const k=(j+1)%4;quad(lo[j],lo[k],hi[k],hi[j]);}quad(...lo.slice().reverse());quad(...hi);}
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,flatShading:true,side:T.DoubleSide});material.userData.nativeContourTopology=true;const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh);group.name=site.id;group.userData={sourceIds:[],estimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false,wholeBoundaryConstructed:false};return{group};
}
