import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/game/three.module.js';
import {prepareFinanceCloseSign} from '../scripts/realism/civic-close-street-sign.mjs';
import {CIVIC_BUILDINGS,CIVIC_ROADS} from '../public/game/independence-neighbourhood-map.js';
import {CIVIC_ROADSIDE_SURFACES} from '../public/game/civic-roadside-map.js';
import {civicRoadsideColliders} from '../public/game/civic-roadside-data.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {offsetMetres} from '../public/game/motion.js';
import {areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {roadWidth} from '../public/game/street-safety.js';

const seed = {id:'finance-close-name-sign',zone:'west-south',referenceId:'finance-close-junction-ground-2016',position:[-.1968026687,5.5492055079],axisBearingDeg:174.66,width:1.35,height:.28,centerHeight:2.05,poleWidth:.06,poleHeight:2.1,text:'FINANCE CL'};
const local = ([lng,y,lat]) => [(lng-seed.position[0])*111320*Math.cos(seed.position[1]*Math.PI/180),y,(seed.position[1]-lat)*111320];
function meshFor(geometry) {
  const g=new T.BufferGeometry(),positions=[];
  for(let i=0;i<geometry.positions.length;i+=3)positions.push(...local(geometry.positions.slice(i,i+3)));
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(geometry.uv,2));g.setIndex(geometry.indices);g.computeVertexNormals();
  return new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));
}

test('clockwise atlas text reads left-to-right and upright from both actual plaque faces',()=>{
  const sign=prepareFinanceCloseSign(seed,[]),mesh=meshFor(sign.geometry),[u,v,U,V]=style.closeStreetSign;
  try {
    mesh.updateMatrixWorld(true);
    for(const label of sign.labels) {
      const [east,north]=label.outwardEastNorth,out=new T.Vector3(east,0,-north),forward=out.clone().negate(),right=forward.clone().cross(new T.Vector3(0,1,0)).normalize();
      const sample=(horizontal,height)=>{
        const target=right.clone().multiplyScalar(horizontal).add(new T.Vector3(0,seed.centerHeight+height,0));
        const eye=target.clone().addScaledVector(out,3),ray=new T.Raycaster(eye,forward,0,4);
        const hit=ray.intersectObject(mesh,false)[0];assert.ok(hit,label.side+' label is visibly reachable');
        assert.ok(Math.abs(hit.point.dot(out)-(sign.depth/2+.001))<.00001,'label is in front of pole/plaque faces');
        return hit.uv;
      };
      const left=sample(-seed.width/4,0),rightUv=sample(seed.width/4,0),bottom=sample(0,-seed.height/4),top=sample(0,seed.height/4);
      assert.ok(rightUv.y>left.y,label.side+' text-right maps to increasing rotated-atlas V');
      assert.ok(top.x>bottom.x,label.side+' text-top maps to increasing rotated-atlas U');
      assert.ok(Math.abs(left.y-(v+(V-v)*.25))<.00001);
      assert.ok(Math.abs(rightUv.y-(v+(V-v)*.75))<.00001);
      assert.ok(Math.abs(bottom.x-(u+(U-u)*.25))<.00001);
      assert.ok(Math.abs(top.x-(u+(U-u)*.75))<.00001);
    }
  } finally {mesh.geometry.dispose();mesh.material.dispose();}
});

test('pole and elevated thin plaque have matching finite visible envelopes and texture-free medium identity',()=>{
  const sign=prepareFinanceCloseSign(seed,[]);
  assert.deepEqual(sign.counts,{nearVertices:52,mediumVertices:44,colliders:2});assert.ok(sign.counts.nearVertices<=160);
  assert.equal(sign.currentAppearanceVerified,false);assert.equal(sign.publicAdmissionVerified,false);assert.equal(sign.positionMeasured,false);
  const [pole,plaque]=sign.colliders;
  assert.equal(pole.minHeight,0);assert.equal(pole.height,2.1);assert.ok(Math.abs(plaque.minHeight-1.91)<1e-10);assert.ok(Math.abs(plaque.height-2.19)<1e-10);
  assert.equal(plaque.noDoor,true);assert.ok(sign.depth>.06&&sign.depth<.1);
  for(const geometry of [sign.geometry,sign.mediumGeometry]) {
    const ps=Array.from({length:geometry.positions.length/3},(_,i)=>local(geometry.positions.slice(i*3,i*3+3)));
    assert.ok(ps.flat().every(Number.isFinite));assert.ok(geometry.uv.every(Number.isFinite));
    assert.ok(Math.abs(Math.min(...ps.map(p=>p[1])))<1e-10);assert.ok(Math.abs(Math.max(...ps.map(p=>p[1]))-plaque.height)<1e-10);
    assert.ok(geometry.indices.every(i=>Number.isInteger(i)&&i>=0&&i<ps.length));
    for(const [i,p] of ps.entries()) {
      const geo=[geometry.positions[i*3],geometry.positions[i*3+2]],h=p[1];
      const matching=sign.colliders.some(c=>h>=c.minHeight-1e-9&&h<=c.height+1e-9&&(areaInside(geo,c.rings)||c.rings.flat().some(v=>Math.hypot(...v.map((n,k)=>n-geo[k]))<1e-12)));
      // Two cosmetic label planes are one millimetre beyond the physical board.
      assert.ok(matching||Math.abs(p[1]-plaque.minHeight)<1e-9||Math.abs(p[1]-plaque.height)<1e-9);
    }
  }
  assert.ok(sign.mediumGeometry.uv.every((v,i)=>v===style.solid[i%2]));
  assert.ok(sign.geometry.uv.some((v,i)=>v!==style.solid[i%2]));
  const offPole=offsetMetres(seed.position,sign.axis[0]*.5,sign.axis[1]*.5);
  assert.equal(areaInside(offPole,pole.rings),false,'there is no invisible ground box below the wider elevated plaque');
  assert.equal(areaInside(offPole,plaque.rings),true);
});

test('source-fit position clears existing geometry and any conflict holds the complete sign without relocation',()=>{
  const strips=CIVIC_ROADS.flatMap(r=>r.coordinates.slice(1).map((b,i)=>{
    const a=r.coordinates[i],dx=(b[0]-a[0])*110800,dy=(b[1]-a[1])*111320,l=Math.hypot(dx,dy),w=roadWidth(r.class)+.4;
    return [[offsetMetres(a,-dy/l*w/2,dx/l*w/2),offsetMetres(b,-dy/l*w/2,dx/l*w/2),offsetMetres(b,dy/l*w/2,-dx/l*w/2),offsetMetres(a,dy/l*w/2,-dx/l*w/2),offsetMetres(a,-dy/l*w/2,dx/l*w/2)]];
  }));
  const obstacles=[...CIVIC_BUILDINGS.map(b=>b.rings),...strips,...CIVIC_ROADSIDE_SURFACES.map(s=>s.rings),...civicRoadsideColliders('west-south').filter(c=>!c.id.startsWith(seed.id+':'))];
  // Rebuilding its source fit excludes this very sign's already-integrated
  // colliders; independent blockers below must still hold the whole element.
  const sign=prepareFinanceCloseSign(seed,obstacles);assert.equal(sign.held,false);assert.deepEqual(sign.position,seed.position);assert.equal(sign.colliders.length,2);
  for(const blocker of sign.colliders) {
    const held=prepareFinanceCloseSign(seed,[blocker]);assert.equal(held.held,true);assert.deepEqual(held.position,seed.position);
    assert.deepEqual(held.geometry.positions,[]);assert.deepEqual(held.mediumGeometry.positions,[]);assert.deepEqual(held.colliders,[]);
    assert.deepEqual(held.heldParts[0].conflicts,[blocker.id]);
  }
  assert.throws(()=>prepareFinanceCloseSign({...seed,text:'OTHER'},[]),/axis\/text/);
  assert.throws(()=>prepareFinanceCloseSign({...seed,depth:.02},[]),/cover the pole/);
  assert.throws(()=>prepareFinanceCloseSign({...seed,width:5},[]),/bounds/);
  assert.throws(()=>prepareFinanceCloseSign({...seed,position:[NaN,5]},[]),/position/);
});
