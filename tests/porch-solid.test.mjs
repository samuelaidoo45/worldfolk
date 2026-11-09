import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
import * as T from '../public/game/three.module.js';
import{preparePorchSolid}from'../scripts/realism/porch-solid.mjs';
import{subtractVerticalCut,indexPorchRoof}from'../scripts/realism/porch-roof.mjs';
const p=JSON.parse(readFileSync('.cache/city-valco-main-porch/prepared.json')),origin=p.edge[0].position,sx=111320*Math.cos(origin[1]*Math.PI/180);
const world=v=>new T.Vector3((v[0]-origin[0])*sx,v[1],-(v[2]-origin[1])*111320);
const at=(r,y)=>world([r[0],y,r[1]]);
function mesh(spec){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(spec.positions.flatMap(v=>world(v).toArray()),3));g.setIndex(spec.indices);g.computeVertexNormals();const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.FrontSide}));m.updateMatrixWorld(true);return m;}
function roofMesh(c){const triangles=[...c.closedRoofCandidate.surfaceTriangles,...c.closedRoofCandidate.capTriangles],positions=triangles.flat(),indices=positions.map((_,i)=>i);return mesh({positions,indices});}
const ray=(m,o,d)=>new T.Raycaster(o,d,0,20).intersectObject(m,false);
function volume(s){let sum=0;for(let i=0;i<s.indices.length;i+=3){const[A,B,C]=s.indices.slice(i,i+3).map(j=>world(s.positions[j]));sum+=A.dot(B.clone().cross(C))/6;}return sum;}
function dispose(m){m.geometry.dispose();m.material.dispose();}
test('indexed flared stairs are an outward-facing solid with the independently calculated terrace volume',()=>{
 for(const c of p.hypotheses){const s=c.porchSolidCandidate.stairs;assert.equal(s.vertices,s.positions.length);assert.equal(s.triangles,s.indices.length/3);assert.ok(s.vertices<=40);const m=mesh(s);let expected=0;
 for(const t of c.terraces){const r=t.ring.map(v=>at(v,0));let area=0;for(let i=1;i<r.length;i++)area+=r[i-1].x*r[i].z-r[i].x*r[i-1].z;expected+=Math.abs(area)/2*t.height;const centre=r.slice(0,-1).reduce((a,b)=>a.add(b.clone().multiplyScalar(.25)),new T.Vector3());const hits=ray(m,centre.clone().setY(3),new T.Vector3(0,-1,0));assert.ok(hits.length);assert.ok(Math.abs(hits[0].point.y-t.height)<1e-5);assert.ok(hits[0].face.normal.y>.99);}
 assert.ok(Math.abs(volume(s)-expected)<1e-5);assert.equal(c.porchSolidCandidate.authoritativeFloorsRegistered,false);dispose(m);}
});
test('every exposed riser, flared side and lower canopy underside can be hit from outside with front-face culling',()=>{
 for(const c of p.hypotheses){const m=mesh(c.porchSolidCandidate.stairs),[A,B]=c.wallAttachment.map(r=>at(r,0)),axis=B.clone().sub(A).normalize(),out=new T.Vector3(-axis.z,0,axis.x);
 for(let i=0;i<6;i++){const t=c.terraces[i],r=t.ring,front=at(r[2],0).add(at(r[3],0)).multiplyScalar(.5),height=(t.height+(c.terraces[i+1]?.height??0))/2;const hits=ray(m,front.clone().addScaledVector(out,.2).setY(height),out.clone().negate());assert.ok(hits.length);assert.ok(Math.abs(hits[0].distance-.2)<1e-5);
 for(const side of [-1,1]){const k=side<0?[0,3]:[1,2],mid=at(r[k[0]],0).add(at(r[k[1]],0)).multiplyScalar(.5),dir=axis.clone().multiplyScalar(side);assert.ok(ray(m,mid.addScaledVector(dir,.2).setY(t.height/2),dir.negate()).length);}}
 const canopy=mesh(c.porchSolidCandidate.canopy),roof=c.porchSolidCandidate.canopy.positions.slice(0,4),centre=roof.reduce((a,v)=>a.add(world(v).multiplyScalar(.25)),new T.Vector3());assert.ok(volume(c.porchSolidCandidate.canopy)>0);assert.ok(ray(canopy,centre.clone().setY(2),new T.Vector3(0,1,0)).length);assert.ok(ray(canopy,centre.clone().setY(4),new T.Vector3(0,-1,0)).length);dispose(canopy);dispose(m);}
});
test('prepared upper roof closes the newly recessed wall line while preserving the clear porch opening',()=>{
 for(const c of p.hypotheses){const m=roofMesh(c),[A,B]=c.wallAttachment.map(r=>at(r,0)),axis=B.clone().sub(A).normalize(),out=new T.Vector3(-axis.z,0,axis.x);
 for(const f of [.15,.3,.5,.7,.85]){const q=A.clone().lerp(B,f),above=ray(m,q.clone().addScaledVector(out,-.002).setY(8),new T.Vector3(0,-1,0));assert.ok(above.length);const top=above[0].point.y;assert.ok(top>c.closedRoofCandidate.wallHeight);const cap=ray(m,q.clone().addScaledVector(out,.2).setY((top+c.closedRoofCandidate.wallHeight)/2),out.clone().negate());assert.ok(cap.length);assert.ok(Math.abs(cap[0].distance-.2)<.002);const porch=ray(m,q.clone().addScaledVector(out,.5).setY(8),new T.Vector3(0,-1,0));assert.equal(porch.length,0);}
 assert.equal(c.closedRoofCandidate.cutEdgeCapsPrepared,true);assert.equal(c.closedRoofCandidate.runtimeActivated,false);dispose(m);}
});
test('a vertical roof-level step is clipped in3D without losing its finite face area',()=>{
 const geo=(x,y,z)=>[origin[0]+x/sx,y,origin[1]+z/111320],cut=[[[[origin[0]+2/sx,origin[1]-1/111320],[origin[0]+4/sx,origin[1]-1/111320],[origin[0]+4/sx,origin[1]+1/111320],[origin[0]+2/sx,origin[1]+1/111320],[origin[0]+2/sx,origin[1]-1/111320]]]],tri=[geo(0,3,0),geo(6,3,0),geo(0,5,0)],result=subtractVerticalCut([tri],cut);
 let area=0;for(const face of result){const[A,B,C]=face.map(world);area+=B.clone().sub(A).cross(C.clone().sub(A)).length()/2;assert.ok(face.every(v=>v[1]>=3&&v[1]<=5));const centre=face.reduce((a,v)=>a+(v[0]-origin[0])*sx/3,0);assert.ok(centre<=2+1e-6||centre>=4-1e-6);}
 assert.ok(Math.abs(area-(6-2))<1e-5);assert.throws(()=>preparePorchSolid(p.hypotheses[0],Infinity),/bounded/);
});

test('roof indexing retains the source surfaces and sharp creases while leaving construction headroom',()=>{
 for(const c of p.hypotheses){const indexed=c.indexedRoofCandidate,raw=[...c.closedRoofCandidate.surfaceTriangles,...c.closedRoofCandidate.capTriangles];assert.equal(indexed.indices.length,raw.length*3);assert.ok(indexed.vertices<210);const previous=JSON.parse(readFileSync('.cache/city-valco-main/prepared.json'));const previousRoofVertices=3*(previous.roof.surfaceTriangles.length+previous.roof.capTriangles.length);assert.ok(previousRoofVertices-indexed.vertices-c.porchSolidCandidate.stairs.vertices-c.porchSolidCandidate.canopy.vertices>=80);const normals=new Map();
 for(let i=0;i<raw.length;i++){const face=indexed.indices.slice(i*3,i*3+3).map(j=>world(indexed.positions[j]));for(let k=0;k<3;k++)assert.ok(face[k].distanceTo(world(raw[i][k]))<=indexed.coordinateMergeToleranceMetres);const n=face[1].clone().sub(face[0]).cross(face[2].clone().sub(face[0])).normalize();for(const id of indexed.indices.slice(i*3,i*3+3)){for(const old of normals.get(id)??[])assert.ok(n.dot(old)>1-1e-8,'a sharp crease must have separate corners');normals.set(id,[...(normals.get(id)??[]),n]);}}
 const packed=mesh(indexed),[A,B]=c.wallAttachment.map(r=>at(r,0)),axis=B.clone().sub(A).normalize(),out=new T.Vector3(-axis.z,0,axis.x);for(const f of [.2,.5,.8]){const q=A.clone().lerp(B,f);assert.ok(ray(packed,q.clone().addScaledVector(out,.2).setY(3.5),out.clone().negate()).length);}dispose(packed);assert.equal(indexed.runtimeActivated,false);}
 assert.throws(()=>indexPorchRoof({surfaceTriangles:[[[NaN,1,2],[0,1,2],[0,1,3]]],capTriangles:[]}),/Bounded/);
});
test('the support containment diagnostic favours one layout without accepting source correspondence or activation',()=>{
 const [wall,eave]=p.hypotheses.map(c=>c.supportRoofDiagnostic);assert.ok(wall.consistentWithCandidateSupports);assert.equal(eave.consistentWithCandidateSupports,false);assert.ok(wall.points.every(v=>v.outsideMetres===0));assert.ok(eave.points.every(v=>v.outsideMetres>1));for(const r of [wall,eave]){assert.equal(r.sourceCorrespondenceAccepted,false);assert.equal(r.authorizesRuntimeActivation,false);assert.ok(r.points.every(p=>p.correspondenceAccepted===false));}
});
