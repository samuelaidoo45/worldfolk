import pc from 'polygon-clipping';
// Offline lower-bound fit for thin flexible scenery above piecewise planar
// supports. Geographic XY/topology/colour are immutable. Clipping creates only
// constraints, never more triangles or hidden walkable/collision surfaces.
export function supportFrondGeometry(source,supports,{clearance=.012,maxHeight=.6}={}){
 if(clearance!==.012||maxHeight!==.6||source.positions.length/3>600||supports.length>128)throw Error('Unbounded frond support request');
 const geometry=structuredClone(source),positions=geometry.positions,groups=[],byPoint=new Map(),vertexGroups=[];
 for(let i=0;i<positions.length;i+=3){
  const key=positions[i].toFixed(12)+','+positions[i+2].toFixed(12);let group=byPoint.get(key);
  if(group===undefined){group=groups.length;byPoint.set(key,group);groups.push({indices:[],y:positions[i+1]});}
  groups[group].indices.push(i);groups[group].y=Math.max(groups[group].y,positions[i+1]);vertexGroups.push(group);
 }
 const constraints=[];
 for(let n=0;n<geometry.indices.length;n+=3){
  const ids=geometry.indices.slice(n,n+3),ps=ids.map(i=>[positions[i*3],positions[i*3+2]]),origin=ps[0],scale=111320*Math.cos(origin[1]*Math.PI/180);
  const local=p=>[(p[0]-origin[0])*scale,(p[1]-origin[1])*111320],q=ps.map(local),cross=(a,b)=>a[0]*b[1]-a[1]*b[0],det=cross(q[1],q[2]);
  if(!Number.isFinite(det)||Math.abs(det)<1e-9)throw Error('Degenerate source frond triangle');
  const triangle=[[...ps,ps[0]]],weights=p=>{const t=local(p),v=cross(t,q[2])/det,w=cross(q[1],t)/det;const values=[1-v-w,v,w].map(x=>Math.max(0,Math.min(1,x))),sum=values.reduce((n,v)=>n+v,0);return values.map(x=>x/sum);};
  for(const support of supports){
   const overlap=pc.intersection(triangle,support.rings);
   for(const polygon of overlap)for(const ring of polygon)for(const p of ring.slice(0,-1)){
    const top=support.heightAt(p);if(!Number.isFinite(top)||top<0||top>.55)throw Error('Invalid frond support height');
    constraints.push({groups:ids.map(i=>vertexGroups[i]),weights:weights(p),minimum:top+clearance});
   }
  }
 }
 const cap=Math.max(...groups.map(g=>g.y),...constraints.map(c=>c.minimum));
 if(!Number.isFinite(cap)||cap>maxHeight)throw Error('Support exceeds existing frond height allowance');
 let corrections=0;
 // All weights are nonnegative. Capped monotone updates preserve every earlier
 // lower bound and cannot overshoot the highest actual support/source height.
 for(const c of constraints){
  let deficit=c.minimum-c.groups.reduce((v,id,i)=>v+groups[id].y*c.weights[i],0);
  if(deficit<=1e-9)continue;
  for(let pass=0;pass<4&&deficit>1e-9;pass++){
   const active=c.groups.map((id,i)=>({id,w:c.weights[i],room:cap-groups[id].y})).filter(p=>p.w>0&&p.room>1e-10);
   const sum=active.reduce((n,p)=>n+p.w*p.w,0);
   if(!sum)break;
   for(const p of active)groups[p.id].y+=Math.min(p.room,deficit*p.w/sum);
   deficit=c.minimum-c.groups.reduce((v,id,i)=>v+groups[id].y*c.weights[i],0);
  }
  if(deficit>1e-7)throw Error('Capped frond support fit failed');corrections++;
 }
 for(const g of groups){if(!Number.isFinite(g.y)||g.y>maxHeight)throw Error('Supported frond exceeds existing source height bound');for(const i of g.indices)positions[i+1]=g.y;}
 for(const c of constraints)if(c.groups.reduce((v,id,i)=>v+groups[id].y*c.weights[i],0)<c.minimum-1e-7)throw Error('Frond support fit failed');
 return {geometry,summary:{constraints:constraints.length,corrections,vertices:positions.length/3,maxHeight:Math.max(...groups.map(g=>g.y)),clearance,topologyChanged:false,newFloors:0,newColliders:0}};
}
