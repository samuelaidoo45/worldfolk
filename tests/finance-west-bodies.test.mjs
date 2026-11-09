import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import pc from 'polygon-clipping';
import * as T from '../public/game/three.module.js';
import * as roadside from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {areaInside,areaLocal} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres} from '../public/game/motion.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {disposeScene} from '../public/game/render-utils.js';

const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url)));
const context=read('tests/fixtures/independence-neighbourhood-context.json');
const references=read('docs/realism/reference-images.json').references;
const site=CIVIC_SITES.find(s=>s.zone==='west-south'),ids=[585974964,585974966];
const facade=()=>{assert.ok(roadside.CIVIC_FINANCE_WEST_FACADES,'western facade build exported');return roadside.CIVIC_FINANCE_WEST_FACADES;};
const source=id=>context.buildings.find(b=>b.id===id),building=id=>CIVIC_BUILDINGS.find(b=>b.id===id);
const roof=id=>roadside.CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===id);
const point=(p,y)=>{const[x,z]=areaLocal(site,p);return new T.Vector3(x,y,z);};
const metre=rings=>rings.map(r=>r.map(p=>areaLocal(site,p)));
const area=polys=>polys.reduce((n,rs)=>n+rs.reduce((m,r,i)=>m+(i?-1:1)*Math.abs(r.slice(1).reduce((a,p,j)=>a+r[j][0]*p[1]-p[0]*r[j][1],0)/2),0),0);
const physics=()=>createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
function centroid(rings) {
  const r=metre(rings),shape=new T.Shape(r[0].slice(0,-1).map(([x,z])=>new T.Vector2(x,-z)));
  for(const h of r.slice(1))shape.holes.push(new T.Path(h.slice(0,-1).map(([x,z])=>new T.Vector2(x,-z))));
  const g=new T.ShapeGeometry(shape),p=g.attributes.position,i=g.index.array;
  try {const x=(p.getX(i[0])+p.getX(i[1])+p.getX(i[2]))/3,n=(p.getY(i[0])+p.getY(i[1])+p.getY(i[2]))/3;
    return[site.position[0]+x/(111320*Math.cos(site.position[1]*Math.PI/180)),site.position[1]+n/111320];
  }finally{g.dispose();}
}
function ray(root,from,to,extra=.04){return new T.Raycaster(from,to.clone().sub(from).normalize(),0,from.distanceTo(to)+extra).intersectObject(root,true)[0];}
function panelPoint(panel,detail='near') {
  const f=facade(),spec=detail==='medium'?f.mediumGeometry:f.geometry,start=detail==='medium'?panel.mediumVertexStart:panel.vertexStart;
  assert.notEqual(start,null);const p=spec.positions.slice(start*3,start*3+12);
  // A triangle-interior point avoids the quad's diagonal and thin overlays at
  // its centre. Its source vertex colours are uniform within this painted quad.
  // The front board's one-third height coincides with its third intentional
  // slat. Other panel witnesses use the triangle centroid; the board uses a
  // clear space between slats rather than testing the overlaid slat's colour.
  const weights=panel.kind==='closed-low-shop-front'?[.37,.42,.21]:[1/3,1/3,1/3];
  const q=[0,1,2].map(k=>p[k]*weights[0]+p[3+k]*weights[1]+p[6+k]*weights[2]);
  return{point:point([q[0],q[2]],q[1]),colour:spec.colors.slice(start*3,start*3+3)};
}
function checkColour(hit,expected,message) {
  assert.ok(hit,message);const attr=hit.object.geometry.attributes.color;assert.ok(attr,'original paint colours survive batching');
  for(const i of [hit.face.a,hit.face.b,hit.face.c])for(let k=0;k<3;k++)assert.ok(Math.abs(attr.array[i*3+k]-expected[k])<1e-6,message);
}
function checkActualModels(root,detail) {
  root.updateMatrixWorld(true);
  for(const id of ids) {
    const b=building(id),r=roof(id),sections=r.bodySections||[{rings:b.rings,topHeight:b.wallHeight+.1}];
    for(const section of sections) {
      const p=centroid(section.rings),hit=ray(root,point(p,25),point(p,section.topHeight));
      assert.ok(hit&&Math.abs(hit.point.y-section.topHeight)<.003,'actual '+detail+' local native roof matches the section collider');
    }
  }
  // High-spur joining wall is a real opaque body step, not a tall low-crossbar
  // shell. Select a midpoint of its artificial split edge independently.
  const stepped=roof(585974966),high=stepped.bodySections.find(s=>s.role==='high'),low=stepped.bodySections.find(s=>s.role==='low');
  const candidates=high.rings[0].slice(1).map((b,i)=>({a:high.rings[0][i],b})).filter(({a,b})=>{
    const mid=a.map((v,k)=>(v+b[k])/2);return areaInside(offsetMetres(mid,.03,0),low.rings)||areaInside(offsetMetres(mid,-.03,0),low.rings)
      ||areaInside(offsetMetres(mid,0,.03),low.rings)||areaInside(offsetMetres(mid,0,-.03),low.rings);
  }).sort((a,b)=>point(a.a,0).distanceTo(point(a.b,0))-point(b.a,0).distanceTo(point(b.b,0)));
  const edge=candidates.at(-1);assert.ok(edge,'native split edge found');const middle=edge.a.map((v,k)=>(v+edge.b[k])/2),a=point(edge.a,0),b=point(edge.b,0),normal=new T.Vector3(-(b.z-a.z),0,b.x-a.x).normalize();
  const center=point(middle,9),hit=ray(root,center.clone().addScaledVector(normal,.35),center.clone().addScaledVector(normal,-.35));
  assert.ok(hit&&Math.abs(hit.point.y-9)<.001,'actual high body wall closes the height step above low roof');
  const above=point(middle,15.4);assert.equal(ray(root,above.clone().addScaledVector(normal,.35),above.clone().addScaledVector(normal,-.35)),undefined,'step wall ends below its bounded cap');

  const selectedKinds=['grid-paired-window','grid-red-inset','grid-pier','selected-ground-blue-insert','observed-blue-corner','observed-long-slit','observed-high-small-slit','closed-low-shop-front'];
  for(const kind of selectedKinds) {
    const panel=facade().panels.find(p=>p.kind===kind&&(detail!=='medium'||p.mediumVertexStart!==null));assert.ok(panel,kind+' retained');
    const frame=facade().faces.find(f=>f.sourceId===panel.sourceId&&f.faceIndex===panel.faceIndex),q=panelPoint(panel,detail),normal=new T.Vector3(frame.normal[0],0,-frame.normal[1]);
    const hit=ray(root,q.point.clone().addScaledVector(normal,.15),q.point,.01);
    assert.ok(hit&&hit.point.distanceTo(q.point)<.004,'actual '+kind+' panel occupies only its bound native face');checkColour(hit,q.colour,kind+' original colour');
  }
  const hidden=facade().faces.find(f=>f.sourceId===585974966&&f.faceIndex===9),ring=building(585974966).rings[0];
  const midpoint=ring[9].map((v,k)=>(v+ring[10][k])/2),target=point(midpoint,2.4),normalHidden=new T.Vector3(hidden.normal[0],0,-hidden.normal[1]);
  const hiddenHit=ray(root,target.clone().addScaledVector(normalHidden,.15),target,.01);
  assert.ok(hiddenHit&&hiddenHit.point.distanceTo(target)<.004,'actual tank-obscured return is the native low body');
  const colours=hiddenHit.object.geometry.attributes.color;assert.ok(colours);
  const tone=[0,1,2].map(k=>colours.array[hiddenHit.face.a*3+k]);
  assert.ok(tone.every(v=>v>.3)&&Math.max(...tone)-Math.min(...tone)<.2,'hidden face9 retains neutral pale body rather than copying black tanks/shop cladding');
}

test('western partial bodies preserve both full native IDs/names/4.5m defaults and explicit historical face scope',()=>{
  const f=facade();assert.deepEqual(f.sourceIds,ids);assert.equal(f.paintOnly,true);assert.deepEqual(f.colliders,[]);
  assert.equal(f.currentAppearanceVerified,false);assert.equal(f.publicAdmissionVerified,false);assert.equal(f.hiddenFacadesNeutral,true);assert.equal(f.historicalTextOnly,true);
  assert.ok(f.counts.nearVertices<=1500);assert.ok(f.counts.mediumVertices<=900);
  assert.deepEqual(f.faces.map(p=>[p.sourceId,p.faceIndex]),[[585974964,0],[585974964,5],[585974964,4],[585974966,2],[585974966,8],[585974966,9]]);
  for(const id of ids) {
    const b=building(id),original=source(id);assert.deepEqual(b.rings,original.geometry.coordinates);assert.equal(b.name,original.properties.name);
    assert.equal(original.properties.height,4.5);assert.equal(b.sourceWallHeight,4.5);assert.equal(b.wallHeight,15.2);
    assert.equal(b.family,id===585974964?'finance-west-five-tier':'finance-west-stepped');assert.equal(b.currentAppearanceVerified,false);
    assert.equal(CITY_LANDMARKS.filter(s=>(s.sourceIds||[s.sourceId]).includes(id)).length,1);assert.equal(roadside.CIVIC_PREPARED_ROOFS.filter(r=>r.sourceId===id).length,1);
  }
  assert.ok(f.panels.filter(p=>p.kind==='observed-high-small-slit').every(p=>p.sourceId===585974966&&p.faceIndex===2));
  assert.ok(f.panels.filter(p=>[8,9].includes(p.faceIndex)&&p.sourceId===585974966).every(p=>p.top<=4.5),'historical shop stays low; no all-wing tall wall assignment');
  assert.equal(f.shop.sideObserved,false,'ribbed foreground objects are water tanks, not observed face9 cladding');
  assert.equal(f.faces.find(p=>p.sourceId===585974966&&p.faceIndex===9).observed,false);
  assert.equal(f.panels.filter(p=>p.sourceId===585974966&&p.faceIndex===9).length,0,'tank-obscured native return stays neutral rather than receiving copied shop paint/slats');
  assert.equal(f.shop.text,'CUSTOMS SHOP','dated inscription is retained without a new shop service');
  const ref=references.find(r=>r.id===f.referenceId);assert.ok(ref);assert.equal(ref.captured_month,'2024-09');assert.equal(ref.captured_on,null);
  assert.equal(ref.published_on,null);assert.equal(ref.uploaded_on,null);assert.ok(ref.license&&ref.credit&&ref.source_url);
  for(const spec of [f.geometry,f.mediumGeometry])for(let i=0;i<spec.uv.length;i+=2){assert.equal(spec.uv[i],style.solid[0]);assert.equal(spec.uv[i+1],style.solid[1]);}
});

test('stepped spur sections exactly cover native966, preserve its tiny notch and share finite collision tops with the bodies',()=>{
  const r=roof(585974966),native=source(585974966).geometry.coordinates,sections=r.bodySections;assert.equal(r.kind,'sectioned-flat');assert.equal(sections.length,2);
  const all=sections.map(s=>metre(s.rings)),union=pc.union(...all);
  assert.ok(area(pc.difference(metre(native),...union))<1e-6);assert.ok(area(pc.difference(union,metre(native)))<1e-6);assert.ok(area(pc.intersection(...all))<1e-6);
  const raw=native[0],quad=[raw[2],raw[3],raw[4],raw[5],raw[2]],outside=pc.difference(metre([quad]),metre(native));
  assert.ok(area(outside)>.1,'independent candidate quad crosses a real source indentation');assert.ok(area(pc.intersection(union,outside))<1e-6,'tiny native indentation remains outside both sections');
  const high=sections.find(s=>s.role==='high'),low=sections.find(s=>s.role==='low');assert.equal(high.wallHeight,15.2);assert.equal(low.wallHeight,4.5);
  for(const faceIndex of [8,9])assert.ok(r.wallSpans.filter(s=>s.faceIndex===faceIndex).length&&r.wallSpans.filter(s=>s.faceIndex===faceIndex).every(s=>s.wallHeight===4.5));
  assert.ok(r.wallSpans.some(s=>s.faceIndex===2&&s.wallHeight===15.2));
  const p=physics(),colliders=civicColliders(site);
  for(const id of ids) {
    const b=building(id),rr=roof(id),parts=rr.bodySections||[{rings:b.rings,topHeight:15.3}],cs=colliders.filter(c=>c.id==='civic:'+id||c.id.startsWith('civic:'+id+':section:'));
    assert.equal(cs.length,parts.length,'paint adds no second set of physical bodies');
    for(const part of parts) {
      const body=cs.find(c=>area(pc.intersection(metre(c.rings),metre(part.rings)))>.01);assert.ok(body);assert.ok(Math.abs(body.height-part.topHeight)<1e-9);assert.equal(body.minHeight,0);
      const pos=centroid(part.rings);p.refresh(pos,true);assert.equal(p.collision(pos,.01,part.topHeight-.05)?.id,body.id);assert.equal(p.collision(pos,.01,part.topHeight+.05),null);
    }
  }
});

test('actual near and authored-medium models retain local roof heights, high step and selected original face colours',()=>{
  for(const detail of ['near','medium']){const model=createCivicNeighbourhood(site,{detail});try{checkActualModels(model.group,detail);}finally{disposeScene(model.group);}}
});

test('old and closer source-facing rays retain real foreground occlusion at low and high facade targets',t=>{
  const model=createCivicNeighbourhood(site,{detail:'near'});model.group.updateMatrixWorld(true);
  try {
    const reports=[];
    for(const position of [[-.19782,5.5486861],[-.1977732,5.5488791]]) {
      const rows=[];
      for(const kind of ['grid-paired-window','selected-ground-blue-insert','observed-blue-corner','observed-long-slit','observed-high-small-slit','closed-low-shop-front']) {
        const eligible=facade().panels.filter(p=>p.kind===kind),chosen=[eligible[0],eligible.at(-1)];
        for(const panel of chosen) {
          assert.ok(panel);const q=panelPoint(panel),from=point(position,2.5),hit=ray(model.group,from,q.point,.005);assert.ok(hit,'source ray reaches facade or real foreground');
          const remaining=hit.point.distanceTo(q.point),visible=remaining<.004;
          assert.ok(hit.distance<=from.distanceTo(q.point)+.01,'source target never bypasses a closer visible solid');
          if(visible)checkColour(hit,q.colour,'source-visible selected face retains colour');
          rows.push({sourceId:panel.sourceId,kind,targetHeight:q.point.y,visible,remainingMetres:Number(remaining.toFixed(3))});
        }
      }
      // This unobserved rear/east face is behind the existing native bodies.
      // It must remain occluded; source-visible front paint is not an excuse to
      // see through a foreground wing or fabricate unseen source observations.
      const ring=building(585974966).rings[0],back=ring[6].map((v,k)=>(v+ring[7][k])/2),target=point(back,2.4);
      const hidden=ray(model.group,point(position,2.5),target,.005);assert.ok(hidden);
      assert.ok(hidden.point.distanceTo(target)>1,'actual foreground native body hides the unobserved back face');
      rows.push({sourceId:585974966,kind:'unobserved-back-face-occlusion',targetHeight:2.4,visible:false,
        remainingMetres:Number(hidden.point.distanceTo(target).toFixed(3))});
      reports.push({position,rows});
    }
    assert.ok(reports.flatMap(r=>r.rows).some(r=>r.visible&&r.sourceId===585974964&&r.targetHeight>5),'at least one upper964 target is genuinely source-visible');
    assert.ok(reports.flatMap(r=>r.rows).some(r=>r.visible&&r.sourceId===585974966&&r.targetHeight>5),'high966 source binding is tested at height, not inferred from a ground-plane hit');
    assert.ok(reports.flatMap(r=>r.rows).some(r=>!r.visible&&r.remainingMetres>1),'real foreground occlusion is retained; a tiny facade slat offset is not counted as foreground');
    t.diagnostic(JSON.stringify(reports.map(r=>({position:r.position,visibleTargets:r.rows.filter(p=>p.visible).length,
      upperVisibleNativeIds:[...new Set(r.rows.filter(p=>p.visible&&p.targetHeight>5).map(p=>p.sourceId))],
      hiddenBackFaceMetres:r.rows.find(p=>p.kind==='unobserved-back-face-occlusion').remainingMetres}))));
  }finally{disposeScene(model.group);}
});

test('shipped packed western bodies preserve native section tops, step walls and authored-medium face colours',()=>{
  const base=new URL('../public/game/assets/lods/',import.meta.url),header=JSON.parse(readFileSync(new URL('independence-west-south.json',base)));
  const raw=readFileSync(new URL(header.binary,base)),buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),root=new T.Group();
  for(const spec of header.meshes)root.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide,
    vertexColors:!!spec.material.vertexColors,color:new T.Color().fromArray(spec.material.color)})));
  try{checkActualModels(root,'medium');}finally{disposeScene(root);}
});
