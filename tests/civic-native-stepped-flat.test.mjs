import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import {prepareNativeSteppedFlatRoof,CIVIC_STEPPED_FLAT_LIMITS} from '../scripts/realism/civic-native-stepped-flat.mjs';

const copy=x=>JSON.parse(JSON.stringify(x));
const origin=[-.1974,5.5486],sx=111320*Math.cos(origin[1]*Math.PI/180),sy=111320;
const geo=(x,z)=>[origin[0]+x/sx,origin[1]+z/sy];
const rect=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d],[x,z]].map(p=>geo(...p));
const local=rings=>rings.map(r=>r.map(p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*sy]));
const area=polys=>polys.reduce((n,rs)=>n+rs.reduce((m,r,i)=>m+(i?-1:1)*Math.abs(r.slice(1).reduce((a,p,j)=>a+r[j][0]*p[1]-p[0]*r[j][1],0)/2),0),0);
const base={id:9001,rings:[rect(0,0,20,12)],wallHeight:4.5,roofRise:0,roof:'flat'};
const seed=(b,highRings)=>({id:'western-body-step',sourceId:b.id,referenceId:'finance-west-2024',highRings,
  highWallHeight:15.2,lowWallHeight:4.5,roofColour:'#b0a78f'});
function assertPartition(b,roof) {
  const native=local(b.rings),parts=roof.bodySections.map(s=>local(s.rings)),union=pc.union(...parts);
  assert.ok(area(pc.difference(native,...union))<1e-6,'full source plate covered');
  assert.ok(area(pc.difference(union,native))<1e-6,'no filled courtyard/notch or outside plate');
  for(let i=0;i<parts.length;i++)for(let j=0;j<i;j++)assert.ok(area(pc.intersection(parts[i],parts[j]))<1e-6,'sections have no overlapping ground ownership');
}
function model(roof,{body=false}={}) {
  const group=new T.Group(),ma=new T.MeshBasicMaterial({side:T.DoubleSide});
  const positions=roof.surfaceTriangles.concat(roof.capTriangles).flatMap(t=>t.flatMap(p=>[(p[0]-origin[0])*sx,p[1],-(p[2]-origin[1])*sy]));
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.computeVertexNormals();group.add(new T.Mesh(g,ma));
  if(body)for(const section of roof.bodySections) {
    const rings=local(section.rings),shape=new T.Shape(rings[0].slice(0,-1).map(p=>new T.Vector2(...p)));
    for(const hole of rings.slice(1))shape.holes.push(new T.Path(hole.slice(0,-1).map(p=>new T.Vector2(...p))));
    const geometry=new T.ExtrudeGeometry(shape,{depth:section.wallHeight,bevelEnabled:false,steps:1});geometry.rotateX(-Math.PI/2);
    group.add(new T.Mesh(geometry,ma));
  }
  group.updateMatrixWorld(true);return group;
}
const ray=(root,x,y,z,dx,dy,dz,far=30)=>new T.Raycaster(new T.Vector3(x,y,-z),new T.Vector3(dx,dy,-dz),0,far).intersectObject(root,true)[0];
function dispose(root){root.traverse(o=>o.geometry?.dispose());root.children[0].material.dispose();}

test('explicit flat height regions preserve a concave native plate and courtyard without changing source height or ownership',()=>{
  const b={...base,rings:[[[0,0],[20,0],[20,12],[12,12],[12,8],[0,8],[0,0]].map(p=>geo(...p)),rect(2,2,3,3)]};
  const s=seed(b,[rect(12,0,8,12)]),before=copy(b),beforeSeed=copy(s),roof=prepareNativeSteppedFlatRoof(b,s);
  assert.deepEqual(b,before);assert.deepEqual(s,beforeSeed);assert.deepEqual(roof.nativeRings,b.rings);
  assertPartition(b,roof);assert.equal(roof.sourceBodyHeightMetres,4.5);assert.equal(roof.modelBodyHeightMetres,15.2);
  assert.equal(roof.kind,'sectioned-flat');assert.equal(roof.roofRise,0);assert.equal(roof.currentAppearanceVerified,false);
  assert.equal(roof.publicAdmissionVerified,false);assert.equal(roof.colliders,undefined);assert.equal(roof.ownerId,undefined);
  assert.ok(roof.bodySections.some(s=>s.rings.length===2),'low section retains the original courtyard hole');
  assert.ok(roof.wallSpans.every(s=>s.minFraction>=0&&s.maxFraction<=1&&s.maxFraction>s.minFraction));
  const full=model(roof,{body:true});
  try {
    assert.equal(ray(full,3,20,3,0,-1,0),undefined,'courtyard remains genuinely open');
    assert.equal(ray(full,5,20,10,0,-1,0),undefined,'missing L-notch not covered by either level');
    assert.ok(Math.abs(ray(full,7,20,4,0,-1,0).point.y-4.6)<1e-5);
    assert.ok(Math.abs(ray(full,17,20,4,0,-1,0).point.y-15.3)<1e-5);
    const step=ray(full,10,10,6,1,0,0,4);assert.ok(step&&Math.abs(step.point.x-12)<.001,'actual high body closes the height step above low roof');
    assert.equal(ray(full,10,15.4,6,1,0,0,4),undefined,'step never becomes an unbounded wall above the cap');
  } finally {dispose(full);}
  roof.nativeRings[0][0][0]+=1;assert.deepEqual(b,before,'returned contour metadata is independent of native source');
});

test('actual966 northern native spur partitions at15.3m and4.6m while preserving every source vertex and4.5m default',()=>{
  const fixture=JSON.parse(readFileSync(new URL('./fixtures/independence-neighbourhood-context.json',import.meta.url)));
  const f=fixture.buildings.find(b=>b.id===585974966),b={id:f.id,rings:f.geometry.coordinates,wallHeight:f.properties.height,roofRise:0};
  const r=b.rings[0],quad=[[...r[2]],[...r[3]],[...r[4]],[...r[5]],[...r[2]]];
  // The candidate spur quad's closing diagonal crosses a tiny native indent.
  // Bind the exact clipped region; even this tiny original notch must survive.
  const clipped=pc.intersection(local(b.rings),local([quad]));assert.equal(clipped.length,1);
  const high=clipped[0].map(r=>r.map(p=>geo(...p))),s=seed(b,high),roof=prepareNativeSteppedFlatRoof(b,s);
  assert.equal(f.properties.height,4.5);assert.deepEqual(roof.nativeRings,f.geometry.coordinates);assertPartition(b,roof);
  assert.equal(roof.bodySections.length,2);
  for(const [i,expected]of [15.3,4.6].entries())assert.ok(Math.abs(roof.bodySections[i].topHeight-expected)<1e-9);
  assert.ok(area(pc.difference(local(high),...roof.bodySections.filter(s=>s.role==='high').map(s=>local(s.rings))))<1e-6);
  for(const faceIndex of [8,9])assert.ok(roof.wallSpans.filter(s=>s.faceIndex===faceIndex).every(s=>s.wallHeight===4.5),'photographed low crossbar keeps low physics height');
  const mesh=model(roof);
  try {
    for(const section of roof.bodySections) {
      const shape=new T.Shape(local(section.rings)[0].slice(0,-1).map(p=>new T.Vector2(...p))),g=new T.ShapeGeometry(shape),p=g.attributes.position,ix=g.index.array;
      const x=(p.getX(ix[0])+p.getX(ix[1])+p.getX(ix[2]))/3,z=(p.getY(ix[0])+p.getY(ix[1])+p.getY(ix[2]))/3;
      g.dispose();assert.ok(Math.abs(ray(mesh,x,25,z,0,-1,0).point.y-section.topHeight)<1e-5);
    }
  } finally {dispose(mesh);}
  assert.ok(roof.counts.rawTriangleVertices<=768);assert.ok(roof.counts.sections<=32);
  assert.deepEqual(prepareNativeSteppedFlatRoof(b,s),roof,'same source/seed compiles deterministically');
  const reversed=copy(s);reversed.highRings[0].reverse();assert.deepEqual(prepareNativeSteppedFlatRoof(b,reversed),roof,'high-region winding cannot change stable section IDs');
});

test('flat roof skirts close outer, courtyard and high-level cap edges at their actual levels',()=>{
  const b={...base,rings:[rect(0,0,20,12),rect(2,2,3,3)]},roof=prepareNativeSteppedFlatRoof(b,seed(b,[rect(12,0,8,12)])),mesh=model(roof);
  try {
    assert.ok(ray(mesh,-1,4.55,6,1,0,0,2),'low outer cap closes its0.1m edge');
    assert.ok(ray(mesh,3,4.55,3,-1,0,0,2),'courtyard edge cap is visible from the opening');
    assert.ok(ray(mesh,11,15.25,6,1,0,0,2),'high step roof cap closes down to high body top');
    assert.equal(ray(mesh,11,8,6,1,0,0,2),undefined,'roof metadata alone does not invent a full wall collider/mesh');
  } finally {dispose(mesh);}
});

test('outside/void masks, unknown IDs, invalid heights, excess sections and excessive roof triangles fail explicitly',()=>{
  const s=seed(base,[rect(12,0,8,12)]);
  for(const patch of [{sourceId:999},{highWallHeight:0},{lowWallHeight:-1},{highWallHeight:3},{highWallHeight:Infinity},
    {name:'Invented tenant'},{publicAdmissionVerified:true},{roofColour:'blue'}])assert.throws(()=>prepareNativeSteppedFlatRoof(base,{...s,...patch}),/Civic stepped flat roof/);
  assert.throws(()=>prepareNativeSteppedFlatRoof(base,{...s,highRings:[rect(12,0,9,12)]}),/outside native/);
  const courtyard={...base,rings:[rect(0,0,20,12),rect(14,3,2,2)]};
  assert.throws(()=>prepareNativeSteppedFlatRoof(courtyard,s),/native hole/);
  assert.throws(()=>prepareNativeSteppedFlatRoof(base,{...s,highRings:base.rings}),/both high and low/);
  const W=70,comb=[[0,0],[W,0],[W,10]];
  for(let x=W-1;x>=1;x-=2)comb.push([x,10],[x,1],[x-1,1],[x-1,10]);comb.push([0,0]);
  const many={...base,rings:[rect(0,0,W,10)]};
  assert.throws(()=>prepareNativeSteppedFlatRoof(many,seed(many,[comb.map(p=>geo(...p))])),/32-section allowance/);
  const ellipse=Array.from({length:100},(_,i)=>geo(40*Math.cos(i*Math.PI/50),20*Math.sin(i*Math.PI/50)));ellipse.push(ellipse[0]);
  const huge={...base,rings:[ellipse]};
  assert.throws(()=>prepareNativeSteppedFlatRoof(huge,seed(huge,[rect(-5,-5,10,10)])),/768-vertex roof allowance/);
  assert.deepEqual(CIVIC_STEPPED_FLAT_LIMITS,{sections:32,rawTriangleVertices:768});
});
