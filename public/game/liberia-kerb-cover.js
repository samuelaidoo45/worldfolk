import * as T from './three.module.js';
import {areaLocal} from './mahama-neighbourhood-data.js';
import {applyPbrSurface} from './pbr-materials.js';
// Original flush cover. A dark surface joint is not a claim of a deep opening.
// Every vertex stays on the shared ground datum; polygon offset prevents fighting.
export function createLiberiaCover(site){
 const group=new T.Group(),positions=[],colors=[],uv=[],normal=[],outer=site.corners.map(p=>areaLocal(site,p)),ring=scale=>outer.map(p=>p.map(v=>v*scale));
 const triangle=(a,b,c,colour)=>{if((b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1])<0)[b,c]=[c,b];const rgb=new T.Color(colour).toArray();for(const[x,z]of[a,b,c]){positions.push(x,site.groundHeight,z);colors.push(...rgb);uv.push(x/2,z/2);normal.push(0,1,0);}};
 const quad=(a,b,c,d,colour)=>{triangle(a,b,c,colour);triangle(a,c,d,colour);},frame=ring(site.frameInsetScale),panel=ring(site.panelInsetScale);
 for(let i=0;i<4;i++){const j=(i+1)%4;quad(outer[i],outer[j],frame[j],frame[i],site.frameColour);quad(frame[i],frame[j],panel[j],panel[i],site.jointColour);}quad(...panel,site.panelColour);
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});applyPbrSurface(material,'paving');material.userData.nativeContourTopology=true;
 const mesh=new T.Mesh(geometry,material);mesh.name=site.id;mesh.receiveShadow=true;mesh.userData.metricUV=true;group.add(mesh);group.name=site.id;group.userData={sourceIds:[],estimated:true,currentAppearanceAccepted:false,throughOpeningInferred:false};return{group};
}
