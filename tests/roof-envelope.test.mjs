import test from 'node:test';
import assert from 'node:assert/strict';
import pc from 'polygon-clipping';
import {prepareRoofEnvelope} from '../scripts/realism/roof-envelope.mjs';
import {prepareNativeHipRoof} from '../scripts/realism/native-hip-roof.mjs';

const origin = [-.197,5.551], sx = 111320 * Math.cos(origin[1]*Math.PI/180), sy = 111320;
const geo = ([x,z]) => [origin[0]+x/sx,origin[1]+z/sy];
const point = ([x,z],h) => [origin[0]+x/sx,h,origin[1]+z/sy];
const local = p => [(p[0]-origin[0])*sx,(p[2]-origin[1])*sy];
const ring = points => [...points,points[0]].map(geo);
const square = (x,z,w,d) => ring([[x,z],[x+w,z],[x+w,z+d],[x,z+d]]);
const area = tri => {const[A,B,C]=tri.map(local);return Math.abs((B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]))/2;};
function heights(triangles,p){
 return triangles.flatMap(tri=>{
  const [A,B,C]=tri.map(local),D=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
  if(Math.abs(D)<1e-10)return[];
  const u=((B[1]-C[1])*(p[0]-C[0])+(C[0]-B[0])*(p[1]-C[1]))/D,v=((C[1]-A[1])*(p[0]-C[0])+(A[0]-C[0])*(p[1]-C[1]))/D,w=1-u-v;
  return Math.min(u,v,w)>1e-7?[u*tri[0][1]+v*tri[1][1]+w*tri[2][1]]:[];
 });
}
const plane = (x,z,w,d,height) => {
 const ps=[[x,z],[x+w,z],[x+w,z+d],[x,z+d]].map(p=>point(p,height(...p)));
 return {surfaceTriangles:[[ps[0],ps[1],ps[2]],[ps[0],ps[2],ps[3]]]};
};
function assertEnvelope(parts,result,bounds){
 for(let x=bounds[0]+.173;x<bounds[2];x+=.37)for(let z=bounds[1]+.219;z<bounds[3];z+=.41){
  const source=parts.flatMap(part=>heights(part.surfaceTriangles,[x,z])),actual=heights(result.surfaceTriangles,[x,z]);
  if(!source.length){assert.equal(actual.length,0);continue;}
  assert.equal(actual.length,1,'Exactly one exposed roof at '+[x,z]);
  assert.ok(Math.abs(actual[0]-Math.max(...source))<2e-5,'Keep highest supported roof');
 }
}
test('intersecting inclined roofs retain one upper surface and exact projected union area',()=>{
 const parts=[plane(0,0,10,8,(x)=>4+x/10),plane(4,-2,8,12,(x,z)=>5.2-z/12)];
 const union=pc.union([square(0,0,10,8)],[square(4,-2,8,12)]);
 const result=prepareRoofEnvelope(parts,union[0],3);
 assert.ok(Math.abs(result.surfaceTriangles.reduce((n,t)=>n+area(t),0)-128)<1e-5);
 assertEnvelope(parts,result,[0,-2,12,10]);
 assert.ok(result.capTriangles.length>0&&result.capTriangles.length<50);
 assert.deepEqual(result,prepareRoofEnvelope(parts,union[0],3),'Stable preparation');
});
test('coincident coplanar wings do not duplicate or erase the shared roof',()=>{
 const part=plane(0,0,8,5,()=>4),result=prepareRoofEnvelope([part,part],[square(0,0,8,5)],3);
 assert.ok(Math.abs(result.surfaceTriangles.reduce((n,t)=>n+area(t),0)-40)<1e-6);
 assertEnvelope([part,part],result,[0,0,8,5]);
 assert.equal(result.capTriangles.length,8);
});
test('native courtyard holes and intersecting hip directions remain open and covered respectively',()=>{
 const courtyard=[square(0,0,15,10),square(3,3,3,3).reverse()],wing=[square(10,-4,10,6)];
 const parts=[courtyard,wing].map((rings,i)=>prepareNativeHipRoof({id:i,rings,wallHeight:3,roofRise:1,roofColor:'#a44'}));
 const result=prepareRoofEnvelope(parts,pc.union(courtyard,wing)[0],3);
 assertEnvelope(parts,result,[0,-4,20,10]);
 assert.equal(heights(result.surfaceTriangles,[4.23,4.16]).length,0);
 assert.ok(Math.abs(result.surfaceTriangles.reduce((n,t)=>n+area(t),0)-191)<.0001);
});
test('boundary caps split at a change of the upper roof plane between source vertices',()=>{
 const parts=[plane(0,0,10,5,x=>3+x/5),plane(0,0,10,5,x=>5-x/5)];
 const result=prepareRoofEnvelope(parts,[square(0,0,10,5)],3);
 const nodes=result.capTriangles.flat().filter(p=>Math.abs(local(p)[1])<1e-6&&Math.abs(local(p)[0]-5)<1e-5);
 assert.ok(nodes.some(p=>Math.abs(p[1]-4)<1e-6),'Cap includes the roof crossover, not a straight line above it');
 for(const t of result.capTriangles)for(const p of t){const[x]=local(p);assert.ok(Math.abs(p[1]-3)<1e-5||Math.abs(p[1]-Math.max(3+x/5,5-x/5))<1e-5);}
});
test('invalid heights, missing coverage, degenerate planes and excessive work fail closed',()=>{
 const valid=plane(0,0,10,5,()=>4),boundary=[square(0,0,10,5)];
 assert.throws(()=>prepareRoofEnvelope([],boundary,3),/Bounded/);
 assert.throws(()=>prepareRoofEnvelope(Array(9).fill(valid),boundary,3),/Bounded/);
 assert.throws(()=>prepareRoofEnvelope([plane(0,0,10,5,()=>NaN)],boundary,3),/Invalid source/);
 assert.throws(()=>prepareRoofEnvelope([valid],[square(0,0,11,5)],3),/does not cover/);
 assert.throws(()=>prepareRoofEnvelope([{surfaceTriangles:[[point([0,0],4),point([1,0],4),point([2,0],4)]]}],boundary,3),/Degenerate/);
 assert.throws(()=>prepareRoofEnvelope([{surfaceTriangles:Array(257).fill(valid.surfaceTriangles[0])}],boundary,3),/Bounded/);
});

test('a higher wing ending over a lower roof has a closed internal level step',()=>{
 const parts=[plane(0,0,4,5,()=>5),plane(0,0,8,5,()=>4)],result=prepareRoofEnvelope(parts,[square(0,0,8,5)],3);
 assertEnvelope(parts,result,[0,0,8,5]);assert.ok(result.stepTriangles.length>0);
 let stepArea=0;for(const tri of result.stepTriangles){const ps=tri.map(p=>{const[x,z]=local(p);assert.ok(Math.abs(x-4)<1e-5);assert.ok(p[1]>=4&&p[1]<=5);return[z,p[1]];}),[A,B,C]=ps;stepArea+=Math.abs((B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]))/2;}
 assert.ok(Math.abs(stepArea-5)<1e-5,'Close precisely the exposed gap above the lower roof');
});
