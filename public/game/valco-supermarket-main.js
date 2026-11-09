import {CIVIC_NOTICE_GLYPHS} from './civic-street-elements.js';
import * as T from './three.module.js';
import {officeWindowMap} from './civic-west-office.js';
import {VALCO_SUPERMARKET_MAIN as main} from './valco-supermarket-main-data.js';

let headerAtlas;
export function applyPorchHeaderAtlas(group,baseMap){
 if(!headerAtlas){const base=baseMap(),width=base.image.width,height=112,data=new Uint8Array(width*height*4);data.set(base.image.data);for(let i=base.image.data.length;i<data.length;i+=4)data.set([235,232,220,255],i);const text='CLOGSAG WELFARE SHOP',left=Math.floor((width-text.length*12)/2);[...text].forEach((letter,i)=>{if(letter===' ')return;const glyph=CIVIC_NOTICE_GLYPHS[letter];if(!glyph)throw Error('Missing porch header glyph');glyph.forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='1')for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)data.set([35,40,39,255],((65+(6-y)*2+dy)*width+left+i*12+x*2+dx)*4);}));});const green=[45,110,63,255];for(let y=100;y<110;y++)for(let x=122;x<134;x++){const d=Math.hypot((x-127.5)/5.5,(y-104.5)/4.5);if(d>.6&&d<1)data.set(green,(y*width+x)*4);}for(const [word,Y]of [['CASH',91],['OUT',81]]){const left=128-word.length*3;[...word].forEach((letter,i)=>{const glyph=CIVIC_NOTICE_GLYPHS[letter];glyph.forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='1')data.set(green,((Y+6-y)*width+left+i*6+x)*4);}));});}
 headerAtlas=new T.DataTexture(data,width,height);headerAtlas.name='worldfolk-original-starlets-dated-lettering';headerAtlas.repeat.y=80/112;headerAtlas.colorSpace=T.SRGBColorSpace;headerAtlas.magFilter=headerAtlas.minFilter=T.LinearFilter;headerAtlas.generateMipmaps=false;headerAtlas.needsUpdate=true;headerAtlas.userData.shared=true;}
 // Extend only this package's atlas. Original80 rows remain unchanged; retain
 // the old UVs and use80/112 texture repeat. Header occupies64–79; utility80–111.
 const meshes=[];group.traverse(o=>{if(o.isMesh&&o.material.map===baseMap())meshes.push(o);});for(const o of meshes){const uv=o.geometry.attributes.uv;if(!uv)throw Error('Lettering requires UVs');for(let i=0;i<uv.count;i++)uv.setY(i,uv.getY(i)*.8);uv.needsUpdate=true;}for(const material of new Set(meshes.map(o=>o.material)))material.map=headerAtlas;
}
export function renderValcoSupermarketMain(b,rings,k,h,signMap,detail='near'){
 if(![...main.fragmentIds,main.neutralRearSourceId].includes(b.id))return false;
 // Both original fragments stay in the map/collision ledger. One owner draws
 // their connected reference-backed mass so the internal join has no wall.
 if(b.id===main.fragmentIds[1])return true;
 const paint=h.material('#d8d5c7','paint');paint.userData.civicFrontagePrepared=true;
 const quad=(points,colour,material=paint,region)=>{
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
  if(region)g.setAttribute('uv',new T.Float32BufferAttribute([region[2],region[1],region[0],region[1],region[0],region[3],region[2],region[3]],2));
  g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();const mesh=k.mesh(g,material);if(material===paint)mesh.userData.civicPaintColour=colour;return mesh;
 };
 const walls=(localRings,height,colour,base=0,buriedRear=false)=>{
  for(const ring of localRings)for(let i=1;i<ring.length;i++){
   // Rear fin/band face coincides with the closed body and is invisible.
   if(buriedRear&&i===1)continue;
   const A=ring[i-1],B=ring[i];quad([[A[0],base,A[1]],[B[0],base,B[1]],[B[0],height,B[1]],[A[0],height,A[1]]],colour);
  }
 };
 if(b.id===main.neutralRearSourceId){
  // Canopy hides this independent rear native record. Keep its raw solid and
  // height, without the former unsupported generic openings/rooftop fixtures.
  walls(rings,b.wallHeight,'#c7c2af');h.plate(rings,paint,0,b.wallHeight).userData.civicPaintColour='#898d84';return true;
 }
 const body=main.bodyRings.map(r=>r.map(h.local));walls(body,main.wallHeight,main.wallColour);
 const porch=main.porch;
 const indexed=(spec,colour)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(spec.positions.flatMap(p=>{const[x,z]=h.local([p[0],p[2]]);return[x,p[1],z];}),3));g.setIndex(spec.indices);g.computeVertexNormals();const mesh=k.mesh(g,paint);mesh.userData.civicPaintColour=colour;return mesh;};
 indexed(porch.stairMesh,'#b8b5a8').userData.civicPorchStairs=true;
 for(const post of porch.posts){const ring=post.rings[0].slice(0,-1).map(h.local),positions=[...ring.map(p=>[p[0],post.minHeight,p[1]]),...ring.map(p=>[p[0],post.height,p[1]])],indices=[];for(let i=0;i<4;i++){const j=(i+1)%4;indices.push(i,j,j+4,i,j+4,i+4);}indices.push(0,2,1,0,3,2,4,5,6,4,6,7);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions.flat(),3));g.setIndex(indices);g.computeVertexNormals();k.mesh(g,paint).userData.civicPaintColour='#425c6b';}
 const [P,Q]=porch.edge.map(h.local),vx=Q[0]-P[0],vz=Q[1]-P[1],length=Math.hypot(vx,vz),ox=-vz/length,oz=vx/length,front=(u,y,out=.014)=>[P[0]+vx*u/length+ox*out,y,P[1]+vz*u/length+oz*out];
 const frontGlass=h.material('#607074','glass');frontGlass.map=officeWindowMap();frontGlass.userData.civicFrontagePrepared=true;
 for(const opening of porch.frontage.openings){const u=opening.fraction*length,L=u-opening.width/2,R=u+opening.width/2;quad([front(L,porch.frontage.glassLow),front(R,porch.frontage.glassLow),front(R,porch.frontage.glassHigh),front(L,porch.frontage.glassHigh)],null,frontGlass,[0,0,1,.75]);}
 if(detail!=='medium'){const header=h.material('#ffffff','paint');header.map=signMap();header.userData.civicFrontagePrepared=true;quad([front(.05,porch.frontage.headerLow),front(length-.05,porch.frontage.headerLow),front(length-.05,porch.frontage.headerHigh),front(.05,porch.frontage.headerHigh)],null,header,[1,1,0,1.25]);}

 h.roof(b,body,h.material(main.roof.roofColor,'roof-metal',true),{fascia:false});
 for(const fin of main.fins)walls(fin.rings.map(r=>r.map(h.local)),fin.height,main.wallColour,0,true);
 const band=main.band;walls(band.rings.map(r=>r.map(h.local)),band.height,main.wallColour,band.minHeight,true);
 h.plate(band.rings.map(r=>r.map(h.local)),paint,0,band.minHeight).userData.civicPaintColour=main.wallColour;
 h.plate(band.rings.map(r=>r.map(h.local)),paint,0,band.height).userData.civicPaintColour=main.wallColour;
 const E=main.eastFrontage,[A,B]=E.edge.map(h.local),dx=B[0]-A[0],dz=B[1]-A[1],len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
 const at=(f,y,out=.012)=>[A[0]+dx*f+nx*out,y,A[1]+dz*f+nz*out];
 for(const fin of E.fins){
  // Closed exposed sides/top with shared corners give these shallow moulded
  // pilasters soft edges. The buried rear and ground bottom add no faces.
  const r=fin.rings[0].slice(0,-1).map(h.local),points=[...r.map(p=>[p[0],0,p[1]]),...r.map(p=>[p[0],fin.height,p[1]])],indices=[];
  for(const i of [1,2,3]){const j=(i+1)%4;indices.push(i,j+4,j,i,i+4,j+4);}
  indices.push(4,6,5,4,7,6);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setIndex(indices);g.computeVertexNormals();k.mesh(g,paint).userData.civicPaintColour=main.wallColour;
 }
 const glazing=h.material('#607074','glass');glazing.map=officeWindowMap();glazing.userData.civicFrontagePrepared=true;
 const edges=[E.windowBounds[0],...E.finFractions,E.windowBounds[1]];
 for(let i=1;i<edges.length;i++){
  const l=edges[i-1]+(i>1?E.width/2/len:0),r=edges[i]-(i<edges.length-1?E.width/2/len:0);
  // Sampling three panels reuses the existing original window atlas and draw.
  quad([at(l,E.windowLow),at(r,E.windowLow),at(r,E.windowHigh),at(l,E.windowHigh)],null,glazing,[0,0,1,.75]);
 }
 quad([at(0,.02),at(1,.02),at(1,E.plinthHeightEstimated),at(0,E.plinthHeightEstimated)],E.plinthColour);
 h.faces(rings,face=>{
  if(face.ringIndex||face.faceIndex!==1)return;
  const D=main.finDimensions;
  // Three deep fins divide four glazed columns; the previous tree-obscured
  // interpretation incorrectly made four fins and only three openings.
  const edges=[D.windowBounds[0],...D.fractions,D.windowBounds[1]];
  for(let i=1;i<edges.length;i++){
   const L=(edges[i-1]-.5)*face.len+(i>1?D.width/2:0),R=(edges[i]-.5)*face.len-(i<edges.length-1?D.width/2:0);
   quad([face.at(L,D.windowLow,.012),face.at(R,D.windowLow,.012),face.at(R,D.windowHigh,.012),face.at(L,D.windowHigh,.012)],'#526573');
   if(detail!=='medium')for(const y of D.transoms)quad([face.at(L,y-D.transomHeight/2,.016),face.at(R,y-D.transomHeight/2,.016),face.at(R,y+D.transomHeight/2,.016),face.at(L,y+D.transomHeight/2,.016)],main.wallColour);
  }
  // Preserve the established far policy, including its draw count.
  if(detail==='medium')return;
  const sign=h.material('#ffffff','paint');sign.map=signMap();sign.userData.civicFrontagePrepared=true;
  const S=D.sign,left=(S.leftFraction-.5)*face.len,right=(S.rightFraction-.5)*face.len;
  quad([face.at(left,S.low,D.bandProjection+.004),face.at(right,S.low,D.bandProjection+.004),face.at(right,S.high,D.bandProjection+.004),face.at(left,S.high,D.bandProjection+.004)],null,sign,[0,.5,1,1]);
 });
 return true;
}
