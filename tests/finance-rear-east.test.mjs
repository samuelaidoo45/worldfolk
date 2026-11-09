import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../public/game/three.module.js';
import {CIVIC_FINANCE_EASTERN as eastern,CIVIC_FINANCE_LOW as low,CIVIC_PREPARED_ROOFS} from '../public/game/civic-roadside-map.js';
import {CIVIC_BUILDINGS,CIVIC_SITES,civicColliders} from '../public/game/independence-neighbourhood-data.js';
import {createCivicNeighbourhood} from '../public/game/independence-neighbourhood.js';
import {CITY_LANDMARKS} from '../public/game/city-landmarks.js';
import {areaLocal,areaInside} from '../public/game/mahama-neighbourhood-data.js';
import {offsetMetres} from '../public/game/motion.js';
import {CIVIC_STREET_STYLE as style} from '../public/game/civic-street-style.js';
import {decodeLodGeometry} from '../public/game/lod-assets.js';
import {createBuildingPhysics} from '../public/game/building-physics.js';
import {disposeScene} from '../public/game/render-utils.js';
const context=JSON.parse(readFileSync(new URL('fixtures/independence-neighbourhood-context.json',import.meta.url)));
const site=CIVIC_SITES.find(s=>s.zone==='west-south'),east=CIVIC_BUILDINGS.find(b=>b.id===1275502162),rear=CIVIC_BUILDINGS.find(b=>b.id===585974962);

test('rear context and eastern partial elevation retain separate native identities and height provenance',()=>{
  for(const b of [rear,east]){
    const original=context.buildings.find(f=>f.id===b.id);
    assert.deepEqual(b.rings,original.geometry.coordinates);assert.equal(b.name,original.properties.name);
    assert.equal(CITY_LANDMARKS.filter(s=>s.sourceIds?.includes(b.id)).length,1);
    assert.equal(b.currentAppearanceVerified,false);
    const roof=CIVIC_PREPARED_ROOFS.find(r=>r.sourceId===b.id);assert.deepEqual(roof.nativeRings,b.rings);assert.equal(roof.kind,'flat');
  }
  assert.equal(rear.wallHeight,4.5);assert.equal(rear.roofRise,0);assert.equal(rear.facadesNeutral,true);
  assert.equal(rear.family,'mapped-context','roof context does not certify a complete building');
  assert.equal(east.sourceWallHeight,4.5);assert.equal(east.wallHeight,14.4);
  assert.deepEqual(eastern.faces.map(f=>f.faceIndex),[3]);assert.equal(eastern.colliders.length,0,'no unsupported equipment assigned');
  assert.ok(eastern.lowerFrontageObscured);
  const body=civicColliders(site).find(c=>c.id==='civic:'+east.id);assert.deepEqual(body.rings,east.rings);assert.ok(Math.abs(body.height-14.5)<1e-9);assert.ok(body.noDoor);
  assert.equal(areaInside([-.19704,5.54902],body.rings),false,'concave western return is not filled by a new body box');
  const physics=createBuildingPhysics({project:()=>({x:0,y:0}),queryRenderedFeatures:()=>context.buildings,isSourceLoaded:()=>true});
  for(const [building,p]of [[east,[-.19694,5.549015]],[rear,[-.19732,5.54902]]]){
    const collider=civicColliders(site).find(c=>c.id==='civic:'+building.id);assert.equal(collider.minHeight,0);
    physics.refresh(p,true);assert.equal(physics.collision(p,.015,1)?.id,collider.id,'closed visible body blocks at ground');
    assert.equal(physics.collision(p,.015,collider.height+.2),null,'no invisible body extending above its shared roof top');
  }

});

test('actual and packed roofs preserve levels and concavity; only observed upper north face uses narrow-window atlas',()=>{
  const base=new URL('../public/game/assets/lods/',import.meta.url),header=JSON.parse(readFileSync(new URL('independence-west-south.json',base))),bin=readFileSync(new URL(header.binary,base)),buffer=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),packed=new T.Group();
  for(const spec of header.meshes)packed.add(new T.Mesh(decodeLodGeometry(spec.geometry,buffer),new T.MeshBasicMaterial({side:T.DoubleSide})));
  const near=createCivicNeighbourhood(site),medium=createCivicNeighbourhood(site,{detail:'medium'});
  try{
    for(const root of [near.group,medium.group,packed]){
      root.updateMatrixWorld(true);
      for(const [p,h]of [[[-.19694,5.549015],14.5],[[-.19732,5.54902],4.6]]){
        const[x,z]=areaLocal(site,p),hits=new T.Raycaster(new T.Vector3(x,h+.2,z),new T.Vector3(0,-1,0),0,.3).intersectObject(root,true);
        assert.ok(hits.some(hit=>Math.abs(hit.point.y-h)<.003),'actual roof top agrees with shared envelope');
        if(root===near.group){const roofHit=hits.find(hit=>Math.abs(hit.point.y-h)<.003);assert.ok(roofHit.object.material.userData.civicStreetSolarPaint,'flat roof shares paint,not a generic corrugated-metal texture');assert.ok(Math.abs(roofHit.uv.x-.9)<.001&&Math.abs(roofHit.uv.y-.9)<.001);}

      }
      const[x,z]=areaLocal(site,[-.19704,5.54902]);assert.equal(new T.Raycaster(new T.Vector3(x,15,z),new T.Vector3(0,-1,0),0,1).intersectObject(root,true).length,0,'no roof spanning the native notch');
    }
    const frame=eastern.faces[0],a=east.rings[0][frame.faceIndex],u=frame.length*eastern.windowFractions[2],p=offsetMetres(a,frame.axis[0]*u,frame.axis[1]*u),from=offsetMetres(p,frame.normal[0]*.6,frame.normal[1]*.6),[x,z]=areaLocal(site,from),ray=new T.Raycaster(new T.Vector3(x,7.5,z),new T.Vector3(-frame.normal[0],0,frame.normal[1]),0,1),hits=ray.intersectObject(near.group,true);
    assert.ok(hits.length);const hit=hits[0],uv=hit.uv;
    assert.ok(uv.x>=style.financeEastOffice[0]&&uv.x<=style.financeEastOffice[2]&&uv.y<=style.financeEastOffice[3],'north face samples separate eastern rhythm');
    const [cx,cz]=areaLocal(site,[-.19702,5.5492952]),target=offsetMetres(a,frame.axis[0]*frame.length*.5+frame.normal[0]*.012,frame.axis[1]*frame.length*.5+frame.normal[1]*.012),[tx,tz]=areaLocal(site,target),origin=new T.Vector3(cx,1.8,cz),aim=new T.Vector3(tx,10.4,tz).sub(origin),fromStreet=new T.Raycaster(origin,aim.clone().normalize(),0,aim.length()+.1).intersectObject(near.group,true);
    // The newly referenced shade tree can occlude this historical viewpoint.
    // Ignore only its bounded wood/leaf geometry; retain the first architectural
    // hit requirement, so a hidden-side facade cannot pass through a body wall.
    const tree=low.plants[0],treePoints=[...tree.geometry.positions,...tree.groups.wood.positions],limits=[0,1,2].map(k=>[Math.min(...treePoints.filter((_,i)=>i%3===k)),Math.max(...treePoints.filter((_,i)=>i%3===k))]);
    const architectural=fromStreet.filter(h=>{
      const p=offsetMetres(site.position,h.point.x,-h.point.z),q=[p[0],h.point.y,p[1]],inside=q.every((v,k)=>v>=limits[k][0]-1e-7&&v<=limits[k][1]+1e-7),leaf=h.uv&&h.uv.x>=style.shadeLeaves[0]&&h.uv.x<=style.shadeLeaves[2]&&h.uv.y>=style.shadeLeaves[1]&&h.uv.y<=style.shadeLeaves[3];
      return !(inside&&(leaf||['wood','foliage'].includes(h.object.material.userData.surface)));
    });
    assert.ok(architectural[0]?.uv.x>=style.financeEastOffice[0]&&architectural[0]?.uv.x<=style.financeEastOffice[2],'first architectural hit from the bound panorama is the annotated northern face');
    const tex=hit.object.material.map,pixels=tex.image.data;
    const at=(X,Y)=>[...pixels.slice((Y*style.width+X)*4,(Y*style.width+X)*4+4)];
    assert.deepEqual(at(Math.floor(.9*style.width),115),[255,255,255,255]);
    assert.notDeepEqual(at(972,50),at(972,10),'upper dark window differs from obscured lower face');
    assert.equal(tex.image.width,1024);assert.equal(tex.image.height,256);assert.equal(tex.repeat.y,.5);
  }finally{disposeScene(near.group);disposeScene(medium.group);disposeScene(packed);}
});
