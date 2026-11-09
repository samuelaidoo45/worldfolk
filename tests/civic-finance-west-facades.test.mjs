import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareFinanceWestFacades} from '../scripts/realism/civic-finance-west-facades.mjs';
import {CIVIC_BUILDINGS} from '../public/game/independence-neighbourhood-map.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres,projectOnSegment} from '../public/game/motion.js';

const buildings=CIVIC_BUILDINGS.filter(b=>[585974964,585974966].includes(b.id)).map(b=>({...b,wallHeight:15.2}));
const seed={
  id:'finance-west-observed-facades',referenceId:'finance-western-bodies-near-2024',zone:'west-south',
  faceHeights:{585974964:{0:15.2,4:15.2,5:15.2},585974966:{2:15.2,8:4.5,9:4.5}},
  grid:{sourceId:585974964,faceIndex:0,bays:6,startFraction:.04,endFraction:.96,rows:[4.5,7.4,10.3,13.2].map(y=>({bottom:y-.7,top:y+.7})),groundInserts:[{startFraction:.13,endFraction:.28,bottom:.25,top:2.35},{startFraction:.5,endFraction:.68,bottom:.25,top:2.35}]},
  blueCorner:{sourceId:585974964,faceIndex:5,startFraction:.04,endFraction:.35,bottom:.2,top:14.6},
  longSlits:{sourceId:585974964,faceIndex:4,startFraction:.1,endFraction:.9,rows:[4.5,7.4,10.3,13.2].map(y=>({bottom:y-.13,top:y+.13}))},
  smallSlits:{sourceId:585974966,faceIndex:2,centerFraction:.5,width:.85,rows:[1.5,4.4,7.3,10.2,13.1].map(y=>({bottom:y-.13,top:y+.13}))},
  shop:{sourceId:585974966,faceIndex:8,sideFaceIndex:9,sideObserved:false,bottom:.18,top:4.3,frontStartFraction:.04,frontEndFraction:.96,sideStartFraction:.04,sideEndFraction:.96,slatCount:8,text:'CUSTOMS SHOP',textCenterFraction:.5,textCenterHeight:3.65,textWidth:3.0,textHeight:.27},
};
const copy=()=>structuredClone(seed);

test('source-selected facade quads preserve native records and point out of the exact small-notch faces',()=>{
  const before=JSON.stringify(buildings),data=prepareFinanceWestFacades(seed,buildings);
  assert.equal(JSON.stringify(buildings),before);assert.deepEqual(data.sourceIds,[585974964,585974966]);
  assert.deepEqual(data.faces.map(f=>[f.sourceId,f.faceIndex]),[[585974964,0],[585974964,5],[585974964,4],[585974966,2],[585974966,8],[585974966,9]]);
  assert.deepEqual(data.colliders,[]);assert.equal(data.paintOnly,true);assert.equal(data.hiddenFacadesNeutral,true);
  assert.equal(data.currentAppearanceVerified,false);assert.equal(data.publicAdmissionVerified,false);assert.equal(data.historicalTextOnly,true);
  assert.ok(data.geometry.positions.every(Number.isFinite));assert.ok(data.mediumGeometry.positions.every(Number.isFinite));
  for(const g of[data.geometry,data.mediumGeometry]) {
    assert.equal(g.colors.length,g.positions.length);assert.equal(g.uv.length,g.positions.length/3*2);
    assert.ok(g.uv.every((v,i)=>v===style.solid[i%2]));assert.ok(g.indices.every(i=>Number.isInteger(i)&&i>=0&&i<g.positions.length/3));
  }
  for(const face of data.faces){
    const b=buildings.find(b=>b.id===face.sourceId),r=b.rings[0],mid=r[face.faceIndex].map((v,k)=>(v+r[face.faceIndex+1][k])/2);
    assert.equal(areaInside(offsetMetres(mid,face.normal[0]*.05,face.normal[1]*.05),b.rings),false,'outward normal works for the selected concave/short source edge');
    assert.equal(areaInside(offsetMetres(mid,-face.normal[0]*.05,-face.normal[1]*.05),b.rings),true);
  }
  for(const p of data.panels){
    const b=buildings.find(b=>b.id===p.sourceId),a=b.rings[0][p.faceIndex],z=b.rings[0][p.faceIndex+1];
    for(const [g,start]of[[data.geometry,p.vertexStart],[data.mediumGeometry,p.mediumVertexStart]])if(start!==null)for(let i=0;i<4;i++){
      const point=g.positions.slice((start+i)*3,(start+i)*3+3),position=[point[0],point[2]];
      assert.ok(Math.abs(projectOnSegment(position,a,z).distance-p.outset)<.0001);
      assert.equal(areaInside(position,b.rings),false);
      assert.ok(point[1]>=p.bottom-1e-9&&point[1]<=p.top+1e-9);
    }
  }
});

test('high openings stay on native966 face2 while low shop faces8/9 remain below4.5m in both LODs',()=>{
  const data=prepareFinanceWestFacades(seed,buildings),low=data.panels.filter(p=>p.sourceId===585974966&&[8,9].includes(p.faceIndex));
  assert.ok(low.length>0);assert.ok(low.every(p=>p.top<=4.5));
  assert.ok(data.panels.filter(p=>p.kind==='observed-high-small-slit').every(p=>p.sourceId===585974966&&p.faceIndex===2));
  assert.equal(data.panels.filter(p=>p.kind==='observed-high-small-slit').length,5);
  assert.equal(data.panels.filter(p=>p.kind==='grid-paired-window').length,6*4*2);
  assert.ok(data.panels.filter(p=>p.kind==='grid-red-inset').every(p=>p.mediumVertexStart!==null),'red bay rhythm remains in the distant model');
  assert.ok(data.panels.filter(p=>p.kind==='grid-paired-window').every(p=>p.bottom>=3.8));
  assert.ok(data.panels.filter(p=>p.kind==='observed-blue-corner').every(p=>p.faceIndex===5));
  assert.equal(data.panels.filter(p=>p.kind==='observed-long-slit').length,4);
  assert.ok(data.geometry.positions.length/3<=1500);assert.ok(data.mediumGeometry.positions.length/3<=900);
  assert.equal(data.counts.nearVertices,1180);assert.equal(data.counts.mediumVertices,404);
  for(const p of data.panels.filter(p=>p.kind==='grid-paired-window'||p.kind==='observed-high-small-slit'||p.kind==='closed-low-shop-front')){
    assert.notEqual(p.mediumVertexStart,null,'important observed identity survives texture-free medium');
    assert.deepEqual(data.geometry.positions.slice(p.vertexStart*3,(p.vertexStart+4)*3),data.mediumGeometry.positions.slice(p.mediumVertexStart*3,(p.mediumVertexStart+4)*3));
  }
});

test('original shop glyphs read left-to-right and upright from the exterior, with no medium text or current shop claim',()=>{
  const data=prepareFinanceWestFacades(seed,buildings),face=data.faces.find(f=>f.role==='low-shop-front'),b=buildings.find(b=>b.id===face.sourceId),a=b.rings[0][face.faceIndex];
  const rightEastNorth=[-face.normal[1],face.normal[0]],toScreen=p=>{const dx=(p[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),dy=(p[2]-a[1])*111320;return dx*rightEastNorth[0]+dy*rightEastNorth[1];};
  const center=letter=>{const p=data.panels[letter.panelIndex],ps=Array.from({length:4},(_,i)=>data.geometry.positions.slice((p.vertexStart+i)*3,(p.vertexStart+i)*3+3));return{x:ps.reduce((n,p)=>n+toScreen(p),0)/4,y:ps.reduce((n,p)=>n+p[1],0)/4};};
  const first=data.letters.filter(l=>l.charIndex===0),last=data.letters.filter(l=>l.charIndex===seed.shop.text.length-1);
  assert.ok(Math.max(...first.map(l=>center(l).x))<Math.min(...last.map(l=>center(l).x)),'CUSTOMS precedes SHOP on the exterior viewer right axis');
  const topC=first.filter(l=>l.row===0),bottomC=first.filter(l=>l.row===6);assert.ok(topC.every(t=>bottomC.every(b=>center(t).y>center(b).y)),'source glyph top is above bottom');
  assert.ok(data.letters.every(l=>data.panels[l.panelIndex].mediumVertexStart===null));
  assert.ok(data.sourceGaps.some(s=>s.includes('not a current business')));
});

test('closer source tanks do not become side-wall paint while observed shop front and historical text remain',()=>{
  const actual=prepareFinanceWestFacades(seed,buildings),legacy=copy();delete legacy.shop.sideObserved;
  const compatibility=prepareFinanceWestFacades(legacy,buildings);
  assert.equal(actual.faces.find(f=>f.sourceId===585974966&&f.faceIndex===9).observed,false);
  assert.equal(actual.panels.filter(p=>p.sourceId===585974966&&p.faceIndex===9).length,0,'unobserved side has no painted wall or slats at either LOD');
  assert.ok(compatibility.panels.some(p=>p.sourceId===585974966&&p.faceIndex===9),'omitted option retains previous caller behavior');
  const front=data=>data.panels.filter(p=>p.sourceId===585974966&&p.faceIndex===8).map(p=>({kind:p.kind,left:p.left,right:p.right,bottom:p.bottom,top:p.top,points:data.geometry.positions.slice(p.vertexStart*3,(p.vertexStart+4)*3)}));
  assert.deepEqual(front(actual),front(compatibility),'side correction cannot erase or shift observed front/text');
  assert.ok(actual.letters.length>0);assert.ok(actual.sourceGaps.some(g=>g.includes('forecourt water tanks')));
  assert.deepEqual(actual.colliders,[],'unbound tanks receive no geometry or collision');
});

test('incorrect native faces, tall shop labels, missing heights and unsupported opening layouts are rejected',()=>{
  let bad=copy();bad.smallSlits.faceIndex=8;assert.throws(()=>prepareFinanceWestFacades(bad,buildings),/source-bound face/);
  bad=copy();bad.faceHeights[585974966][8]=15.2;assert.throws(()=>prepareFinanceWestFacades(bad,buildings),/low section/);
  bad=copy();delete bad.faceHeights[585974964][0];assert.throws(()=>prepareFinanceWestFacades(bad,buildings),/explicit face height/);
  bad=copy();bad.grid.rows[1].bottom=bad.grid.rows[0].top-.1;assert.throws(()=>prepareFinanceWestFacades(bad,buildings),/overlap/);
  bad=copy();bad.grid.bays=5;assert.throws(()=>prepareFinanceWestFacades(bad,buildings),/six bays/);
  bad=copy();bad.shop.textCenterHeight=10;assert.throws(()=>prepareFinanceWestFacades(bad,buildings),/low shop face/);
  assert.throws(()=>prepareFinanceWestFacades(seed,[...buildings,buildings[0]]),/duplicated/);
  assert.throws(()=>prepareFinanceWestFacades(seed,buildings.map(b=>({...b,wallHeight:4.5}))),/exceeds prepared native body/);
});
