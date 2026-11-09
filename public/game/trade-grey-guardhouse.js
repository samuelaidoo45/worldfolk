import * as T from './three.module.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
// Local X east, Z south, Y metres. Hidden corner/elevations remain estimates.
export function createTradeGreyGuardhouse(site){
 const group=new T.Group(),positions=[],colors=[],indices=[];
 const add=(p,color)=>{const i=positions.length/3,c=new T.Color(color);positions.push(...p);colors.push(c.r,c.g,c.b);return i;};
 const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d);
 const ring=site.rings[0].slice(0,-1).map(p=>areaLocal(site,p)),roof=site.canopyRings[0].slice(0,-1).map(p=>areaLocal(site,p));
 const prism=(r,low,high,color)=>{const a=r.map(p=>add([p[0],low,p[1]],color)),b=r.map(p=>add([p[0],high,p[1]],color));for(let i=0;i<4;i++){const j=(i+1)%4;quad(a[i],a[j],b[j],b[i]);}quad(...b);quad(...a.slice().reverse());};
 prism(ring,0,site.plinthHeight,'#5b6260');prism(ring,site.plinthHeight,site.bodyHeight,site.wallColor);prism(roof,site.bodyHeight,site.bodyHeight+site.canopyThickness,site.canopyColor);prism(ring,site.bodyHeight+site.canopyThickness,site.upperRoofHeight,site.upperColor);
 for(const window of site.windows){const a=ring[window.edge[0]],b=ring[window.edge[1]],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),point=(u,y,out)=>[a[0]+dx*u-dz/length*out,y,a[1]+dz*u+dx/length*out];
  const panel=(l,r,low,high,color,out)=>quad(...[point(l,low,out),point(r,low,out),point(r,high,out),point(l,high,out)].map(p=>add(p,color)));
  panel(window.start,window.end,window.sill,window.top,'#b4b8af',.016);const inset=.07/length,l=window.start+inset,r=window.end-inset,low=window.sill+.07,high=window.top-.07;panel(l,r,low,high,site.windowColor,.021);
  for(let i=1;i<=window.verticalMullions;i++){const u=l+(r-l)*i/(window.verticalMullions+1);panel(u-.02/length,u+.02/length,low,high,'#949e98',.025);}
  for(let i=1;i<=window.horizontalMullions;i++){const y=low+(high-low)*i/(window.horizontalMullions+1);panel(l,r,y-.02,y+.02,'#949e98',.025);}
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();const material=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.94,side:T.DoubleSide});material.userData.nativeContourTopology=true;const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh);group.name=site.id;group.userData={sourceIds:[],estimated:true,hiddenFourthCornerEstimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false};return{group};
}
