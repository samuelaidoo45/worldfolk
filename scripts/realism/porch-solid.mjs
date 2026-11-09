import * as T from '../../public/game/three.module.js';
// Indexed, shared-corner concrete solid. Latitude is north; renderer Z is south.
// This output is not imported by gameplay and registers no authoritative floor.
export function preparePorchSolid(candidate, thickness=.06) {
 const terraces=candidate.terraces;
 if(terraces?.length!==6 || !Number.isFinite(thickness)||thickness<=0||thickness>.2) throw Error('Six bounded terraces required');
 const origin=terraces[0].ring[0],sx=111320*Math.cos(origin[1]*Math.PI/180),vertices=[],indices=[],keys=new Map();
 const world=v=>[(v[0]-origin[0])*sx,v[1],-(v[2]-origin[1])*111320];
 const at=(p,y)=>[p[0],y,p[1]],vertex=p=>{const key=[p[0].toFixed(13),p[1].toFixed(8),p[2].toFixed(13)].join(',');if(!keys.has(key)){keys.set(key,vertices.length);vertices.push(p);}return keys.get(key);};
 const triangle=(p,normal)=>{
  const [a,b,c]=p.map(world),u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  if(Math.hypot(...n)<1e-8) return;
  if(n.reduce((sum,x,k)=>sum+x*normal[k],0)<0) p=[p[0],p[2],p[1]];
  indices.push(...p.map(vertex));
 };
 const quad=(p,n)=>{triangle([p[0],p[1],p[2]],n);triangle([p[0],p[2],p[3]],n);};
 const A=terraces[0].ring[0],B=terraces[0].ring[1],dx=(B[0]-A[0])*sx,dn=(B[1]-A[1])*111320,len=Math.hypot(dx,dn),axis=[dx/len,0,-dn/len],out=[dn/len,0,dx/len];
 for(let i=0;i<terraces.length;i++) {
  const t=terraces[i],r=t.ring;
  if(r.length!==5||r.some(p=>p.length!==2||!p.every(Number.isFinite))||!Number.isFinite(t.height)||t.height<=0||t.height>2||r[0].some((v,k)=>v!==r[4][k])||i&&t.height>=terraces[i-1].height) throw Error('Invalid descending terrace');
  quad(r.slice(0,4).map(p=>at(p,t.height)),[0,1,0]);
  const next=i+1<terraces.length?terraces[i+1].height:0;
  quad([at(r[3],next),at(r[2],next),at(r[2],t.height),at(r[3],t.height)],out);
  if(i===0){quad([at(r[0],0),at(r[3],0),at(r[3],t.height),at(r[0],t.height)],axis.map(v=>-v));quad([at(r[1],0),at(r[2],0),at(r[2],t.height),at(r[1],t.height)],axis);}
 }
 // Each flared side is a single planar profile. Intermediate ground points
 // on the straight bottom edge are redundant; all tread tops remain exact.
 for(const side of [-1,1]){const a=side<0?0:1,b=side<0?3:2,first=terraces[1],last=terraces.at(-1),profile=[at(first.ring[a],0),at(last.ring[b],0)];for(const t of terraces.slice(1).reverse())profile.push(at(t.ring[b],t.height),at(t.ring[a],t.height));const base=world(profile[0]),end=world(profile[1]),dx=end[0]-base[0],dz=end[2]-base[2],len=Math.hypot(dx,dz),points=profile.map(p=>{const v=world(p);return new T.Vector2(((v[0]-base[0])*dx+(v[2]-base[2])*dz)/len,v[1]);});for(const face of T.ShapeUtils.triangulateShape(points,[]))triangle(face.map(i=>profile[i]),axis.map(v=>v*side));}
 const back=terraces[0];quad([at(back.ring[0],0),at(back.ring[1],0),at(back.ring[1],back.height),at(back.ring[0],back.height)],out.map(v=>-v));
 const base=candidate.stairFootprint[0][0].slice(0,-1),projected=base.map(p=>new T.Vector2((p[0]-origin[0])*sx,(p[1]-origin[1])*111320));
 for(const face of T.ShapeUtils.triangulateShape(projected,[])) triangle(face.map(i=>at(base[i],0)),[0,-1,0]);
 const stairs={positions:vertices.slice(),indices:indices.slice(),vertices:vertices.length,triangles:indices.length/3};
 // The low roof is an independent sloping slab, including its underside and
 // four edge fascias; it never borrows the upper main roof as an awning.
 const roof=candidate.canopySurfaceTriangles,top=[roof[0][0],roof[0][1],roof[0][2],roof[1][2]],bottom=top.map(p=>[p[0],p[1]-thickness,p[2]]);
 const roofVertices=[],roofIndices=[];
 const add=(points,normal)=>{const old=indices.length;quad(points,normal);roofIndices.push(...indices.splice(old).map(i=>{const p=vertices[i];let j=roofVertices.indexOf(p);if(j<0){j=roofVertices.length;roofVertices.push(p);}return j;}));};
 add(top,[0,1,0]);add(bottom,[0,-1,0]);
 for(let i=0;i<4;i++){const j=(i+1)%4,a=world(top[i]),b=world(top[j]),centre=top.map(world).reduce((p,q)=>p.map((v,k)=>v+q[k]/4),[0,0,0]);add([bottom[i],bottom[j],top[j],top[i]],[(a[0]+b[0])/2-centre[0],0,(a[2]+b[2])/2-centre[2]]);}
 return {stairs,canopy:{positions:roofVertices,indices:roofIndices,vertices:roofVertices.length,triangles:roofIndices.length/3,thicknessEstimated:thickness},runtimeActivated:false,authoritativeFloorsRegistered:false,estimated:true};
}

export function evaluateCanopySupports(candidate, supports, tolerance=.2) {
 if(!Array.isArray(supports)||supports.length>8||!Number.isFinite(tolerance)||tolerance<0||tolerance>.5) throw Error('Bounded candidate supports required');
 const top=candidate.canopySurfaceTriangles,[A,B,C]=top[0],sx=111320*Math.cos(A[2]*Math.PI/180),local=p=>[(p[0]-A[0])*sx,(p[1]-A[2])*111320];
 const u=local([B[0],B[2]]),len=Math.hypot(...u),along=u.map(v=>v/len),front=local([C[0],C[2]]),normal=[along[1],-along[0]],depth=front[0]*normal[0]+front[1]*normal[1];
 if(depth<=0) throw Error('Invalid canopy depth');
 const points=supports.map(s=>{
  if(!s||!Array.isArray(s.position)||s.position.length!==2||!s.position.every(Number.isFinite)) throw Error('Invalid candidate support');
  const p=local(s.position),alongMetres=p[0]*along[0]+p[1]*along[1],outwardMetres=p[0]*normal[0]+p[1]*normal[1],outsideMetres=Math.max(0,-alongMetres,alongMetres-len,-outwardMetres,outwardMetres-depth);
  return {position:s.position,alongMetres,outwardMetres,outsideMetres,withinEstimatedRoof:outsideMetres<=tolerance,correspondenceAccepted:false};
 });
 return {points,estimatedRoofDepth:depth,toleranceMetres:tolerance,consistentWithCandidateSupports:points.every(p=>p.withinEstimatedRoof),sourceCorrespondenceAccepted:false,authorizesRuntimeActivation:false};
}

export function prepareHippedCanopy(candidate, hipRun=.65, thickness=.06) {
 const faces=candidate.canopySurfaceTriangles,[A,B,C]=faces[0],D=faces[1][2],sx=111320*Math.cos(A[2]*Math.PI/180),width=Math.hypot((B[0]-A[0])*sx,(B[2]-A[2])*111320);
 if(!Number.isFinite(hipRun)||hipRun<=0||hipRun>=width/3||!Number.isFinite(thickness)||thickness<=0||thickness>.2) throw Error('Bounded canopy hip required');
 const lerp=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t),L=lerp(A,B,hipRun/width),R=lerp(A,B,1-hipRun/width),low=C[1];
 const corner=[A,B,C,D].map(p=>[p[0],low,p[2]]),bottom=corner.map(p=>[p[0],low-thickness,p[2]]),top=[...corner,L,R],triangles=[];
 const world=v=>[(v[0]-A[0])*sx,v[1],-(v[2]-A[2])*111320],normal=(p,q)=>{const a=world(p),b=world(q),centre=corner.map(world).reduce((p,q)=>p.map((v,k)=>v+q[k]/4),[0,0,0]);return[(a[0]+b[0])/2-centre[0],0,(a[2]+b[2])/2-centre[2]];};
 const add=(face,n)=>{const [a,b,c]=face.map(world),u=b.map((v,k)=>v-a[k]),v=c.map((x,k)=>x-a[k]),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];triangles.push(cross.reduce((sum,x,k)=>sum+x*n[k],0)<0?[face[0],face[2],face[1]]:face);};
 add([corner[0],corner[3],L],[0,1,0]);add([corner[3],corner[2],R],[0,1,0]);add([corner[3],R,L],[0,1,0]);add([corner[2],corner[1],R],[0,1,0]);
 add([bottom[0],bottom[1],bottom[2]],[0,-1,0]);add([bottom[0],bottom[2],bottom[3]],[0,-1,0]);
 for(const [i,j]of[[1,2],[2,3],[3,0]]){const n=normal(corner[i],corner[j]);add([bottom[i],bottom[j],corner[j]],n);add([bottom[i],corner[j],corner[i]],n);}
 const back=[bottom[0],bottom[1],corner[1],R,L,corner[0]],n=normal(corner[0],corner[1]);
 // Back profile is planar; a fan from bottom-left retains both hip slopes.
 for(let i=1;i+1<back.length;i++)add([back[0],back[i],back[i+1]],n);
 return {surfaceTriangles:triangles.slice(0,4),capTriangles:triangles.slice(4),hipRunMetresEstimated:hipRun,thicknessEstimated:thickness,minimumUndersideHeight:low-thickness,runtimeActivated:false};
}
