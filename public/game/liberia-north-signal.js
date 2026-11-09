import * as T from './three.module.js';
import {signalPhase} from './traffic-signals.js';
// Prepared local model; a future explicit placement/controller review is required.
export function createLiberiaNorthSignal(site){
 const group=new T.Group(),positions=[],normals=[],colours=[],uv=[];
 function append(geometry,colour,matrix=new T.Matrix4()){
  const flat=geometry.index?geometry.toNonIndexed():geometry.clone();flat.applyMatrix4(matrix);const rgb=new T.Color(colour).toArray();for(let i=0;i<flat.attributes.position.count;i++){positions.push(...new T.Vector3().fromBufferAttribute(flat.attributes.position,i).toArray());normals.push(...new T.Vector3().fromBufferAttribute(flat.attributes.normal,i).toArray());colours.push(...rgb);uv.push(flat.attributes.uv?.getX(i)||0,flat.attributes.uv?.getY(i)||0);}flat.dispose();geometry.dispose();
 }
 append(new T.CylinderGeometry(site.poleRadius,site.poleRadius,site.poleHeight,12),site.colours.pole,new T.Matrix4().makeTranslation(0,site.poleHeight/2,-.03));
 append(new T.BoxGeometry(site.housing.width,site.housing.height,site.housing.depth),site.colours.housing,new T.Matrix4().makeTranslation(0,site.housing.centerY,0));
 for(const y of site.lensCentersY){
  const p=[],r=site.hoodRadius,inner=r-site.hoodThickness,front=site.hoodEndZ,back=site.hoodStartZ;
  const point=(a,r,z)=>[Math.sin(a)*r,y+Math.cos(a)*r,z],triangle=(a,b,c)=>p.push(...a,...b,...c),quad=(a,b,c,d)=>{triangle(a,b,c);triangle(a,c,d);};
  for(let i=0;i<site.hoodSegments;i++){const a=-Math.PI/2+i*Math.PI/site.hoodSegments,b=a+Math.PI/site.hoodSegments;quad(point(a,r,front),point(b,r,front),point(b,r,back),point(a,r,back));quad(point(b,inner,front),point(a,inner,front),point(a,inner,back),point(b,inner,back));quad(point(a,r,front),point(a,inner,front),point(b,inner,front),point(b,r,front));quad(point(b,r,back),point(b,inner,back),point(a,inner,back),point(a,r,back));}
  for(const a of[-Math.PI/2,Math.PI/2]){const edge=[point(a,r,front),point(a,r,back),point(a,inner,back),point(a,inner,front)];if(a>0)edge.reverse();quad(...edge);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();append(g,site.colours.housing);
 }
 const geometry=new T.BufferGeometry();for(const[name,values,size]of[['position',positions,3],['normal',normals,3],['color',colours,3],['uv',uv,2]])geometry.setAttribute(name,new T.Float32BufferAttribute(values,size));
 const body=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.18}));body.name='pole-housing-complete-hoods';body.receiveShadow=true;group.add(body);
 const lp=[],ln=[],lc=[],lu=[],ranges=[];for(const y of site.lensCentersY){const original=new T.CircleGeometry(site.lensRadius,site.lensSegments),circle=original.toNonIndexed(),start=lp.length/3;original.dispose();circle.translate(0,y,.111);for(let i=0;i<circle.attributes.position.count;i++){lp.push(...new T.Vector3().fromBufferAttribute(circle.attributes.position,i).toArray());ln.push(0,0,1);lc.push(0,0,0);lu.push(circle.attributes.uv.getX(i),circle.attributes.uv.getY(i));}ranges.push([start,circle.attributes.position.count]);circle.dispose();}
 const lensesGeometry=new T.BufferGeometry();for(const[name,values,size]of[['position',lp,3],['normal',ln,3],['color',lc,3],['uv',lu,2]])lensesGeometry.setAttribute(name,new T.Float32BufferAttribute(values,size));const lenses=new T.Mesh(lensesGeometry,new T.MeshBasicMaterial({vertexColors:true}));lenses.name='three-simulated-lenses';lenses.userData.dynamic=true;group.add(lenses);group.name=site.id;group.userData={prepared:true,runtimeActivated:false,groundDatumAssigned:false};
 const names=['red','amber','green'],coloursByName=Object.fromEntries(Object.entries(site.colours).map(([k,v])=>[k,new T.Color(v)])),attribute=lensesGeometry.attributes.color;let last='';
 function update(now=Date.now()){
  const phase=signalPhase(site,now);if(phase===last)return false;last=phase;for(let i=0;i<3;i++){const c=coloursByName[names[i]===phase?phase:'off'],[start,count]=ranges[i];for(let j=start;j<start+count;j++)attribute.setXYZ(j,c.r,c.g,c.b);}attribute.needsUpdate=true;return true;
 }
 update();return{group,update,body,lenses,lensRanges:ranges};
}
