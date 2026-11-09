import {groupedAttributeBlocks} from './attribute-layout.mjs';
import {createMinistriesCourtyard} from '../../public/game/ministries-courtyard.js';
import {createLandsFrontage} from '../../public/game/lands-frontage.js';
import {createStateHouse} from '../../public/game/state-house.js';
import {createAicc} from '../../public/game/aicc.js';
import {createGeeseEntrance} from '../../public/game/geese-entrance.js';
import {createGeeseFrontage} from '../../public/game/geese-frontage.js';
import {createCastleAsomdwe} from '../../public/game/castle-asomdwe.js';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import * as T from '../../public/game/three.module.js';
import {GLTFLoader} from '../../public/game/humanoid-loader.js';
import {prepareHumanTemplate} from '../../public/game/human-character.js';
import {disposeScene} from '../../public/game/render-utils.js';
import {SKY_SITES} from '../../public/game/senchi-skyline-data.js';
import {BOUND_SITES} from '../../public/game/airport-bound-data.js';
import {AREA_SITES} from '../../public/game/mahama-neighbourhood-data.js';
import {POLO_SITES} from '../../public/game/polo-senchi-data.js';
import {MAHAMA_SITES} from '../../public/game/mahama-bypass-data.js';
import {CITY_LANDMARKS,createCityLandmark} from '../../public/game/city-landmarks.js';
import {createCivicNeighbourhood} from '../../public/game/independence-neighbourhood.js';
import {createVillaggio} from '../../public/game/villaggio.js';
import {BUSINESS_SITES} from '../../public/game/airport-business-data.js';
import {AIRPORT_CITY_SITES} from '../../public/game/airport-city-data.js';
import {KOFI_SITES} from '../../public/game/kofi-annan-data.js';
import {modelCost} from '../../public/game/world-streaming.js';
import {simplifyGeometry,packGeometry,removeSubpixelComponents} from './lod-geometry.mjs';
globalThis.ProgressEvent??=class{constructor(type,data){this.type=type;Object.assign(this,data)}};
const output=new URL('../../public/game/assets/lods/',import.meta.url),humanBase=new URL('../../public/game/assets/humans/',import.meta.url),hash=b=>createHash('sha256').update(b).digest('hex');await fs.mkdir(output,{recursive:true});
const manifest={version:1,generator:'meshoptimizer 1.1.1; attribute-aware offline simplification',date:'2026-10-21',static:{},humans:{}};
// Index width affects gzip entropy. Compare both lossless encodings offline;
// keep the smaller complete asset, including its matching offsets and types.
// Build-time only: tune gzip's match-table memory for these numeric buffers.
// Decoded bytes stay exact and the browser keeps its existing gzip decoder.
function compressSmallest(bin,id){let best=gzipSync(bin,{level:9});for(const memLevel of [3,4,5,6,7]){const candidate=gzipSync(bin,{level:9,memLevel});if(candidate.length<best.length)best=candidate;}// The stadium geometry benefits from a smaller match window. This is a lossless, build-only alternative.
 if(id==='accra-stadium'){const candidate=gzipSync(bin,{level:9,windowBits:13,memLevel:5});if(candidate.length<best.length)best=candidate;}
 return best;}
// These packages have adjacent meshes with repeated index and colour
// patterns. Group the existing aligned buffers without changing any values or
// triangle order. The same decoder still resolves every buffer by its offset.
function groupedAttributeLayout(header,bin){
 const candidate=structuredClone(header),ordered=['index','position','color','normal'],parts=[];
 let offset=0;
 for(const name of ordered){
  for(const {geometry} of candidate.meshes){
   const view=name==='index'?geometry.index:geometry.attributes[name];
   if(!view)continue;
   const width=view.type==='Uint16Array'?2:4;
   const bytes=bin.subarray(view.offset,view.offset+view.length*width);
   view.offset=offset;
   parts.push(bytes);
   offset+=bytes.length;
   const padding=(4-offset%4)%4;
   if(padding){parts.push(Buffer.alloc(padding));offset+=padding;}
  }
 }
 // Keep the ordinary layout if a package gains a new buffer type.
 if(offset!==bin.length)return null;
 return {header:candidate,bin:Buffer.concat(parts,offset)};
}
function compressedLayout(id,header,chunks){
 const bin=Buffer.concat(chunks),original={header,bin,gzip:compressSmallest(bin,id)};
 if(id!=='accra-stadium'&&id!=='independence-west-south')return original;
 const reordered=groupedAttributeLayout(header,bin);
 if(!reordered)return original;
 const gzip=compressSmallest(reordered.bin,id);
 let best=gzip.length<original.gzip.length?{...reordered,gzip}:original;
 if(id==='independence-west-south'){const alternative=groupedAttributeBlocks(header,bin);if(alternative){const gzip=compressSmallest(alternative.bin,id);if(gzip.length<best.gzip.length)best={...alternative,gzip};}}
 return best;
}
async function write(id,header,chunks,wide){
 let choice=compressedLayout(id,header,chunks);
 if(wide){
  const alternative=compressedLayout(id,wide.header,wide.chunks);
  if(alternative.gzip.length<=choice.gzip.length)choice=alternative;
 }
 const {bin,gzip}=choice,digest=hash(bin);
 await fs.writeFile(new URL(id+'.bin.gz',output),gzip);
 await fs.writeFile(new URL(id+'.bin',output),bin);
 await fs.writeFile(new URL(id+'.json',output),JSON.stringify({...choice.header,binary:id+'.bin',bytes:bin.length,sha256:digest})+'\n');
 return {json:id+'.json',binary:id+'.bin',compressed:id+'.bin.gz',compressedBytes:gzip.length,bytes:bin.length,sha256:digest};
}
for(const sex of ['Male','Female']){
 const raw=await fs.readFile(new URL(`Superhero_${sex}_FullBody.gltf`,humanBase)),data=JSON.parse(raw);for(const buffer of data.buffers)buffer.uri='data:application/octet-stream;base64,'+(await fs.readFile(new URL(buffer.uri,humanBase))).toString('base64');
 for(const m of data.materials){delete m.normalTexture;delete m.pbrMetallicRoughness?.baseColorTexture;delete m.pbrMetallicRoughness?.metallicRoughnessTexture;}delete data.images;delete data.textures;
 const scene=prepareHumanTemplate((await new GLTFLoader().parseAsync(JSON.stringify(data),'')).scene);let body;scene.traverse(o=>{if(o.isSkinnedMesh&&Array.isArray(o.material))body=o;});
 const {geometry,errors}=await simplifyGeometry(body.geometry,{ratio:.25,error:.008,skinned:true}),chunks=[],wideChunks=[],packed=packGeometry(geometry,chunks),widePacked=packGeometry(geometry,wideChunks,{prefer16:false}),nearTriangles=body.geometry.attributes.position.count/3,triangles=geometry.index.count/3;
 manifest.humans[sex]={...await write('human-'+sex.toLowerCase(),{kind:'skinned-civilian-body',sex,geometry:packed,sourceGltfSha256:hash(raw),errors},chunks,{header:{kind:'skinned-civilian-body',sex,geometry:widePacked,sourceGltfSha256:hash(raw),errors},chunks:wideChunks}),nearTriangles,triangles,vertices:geometry.attributes.position.count};console.log('human',sex,nearTriangles,'->',triangles);disposeScene(scene);geometry.dispose();
}
// These updates only animate pool materials (or are no-ops). Freeze them at
// distance; moving vehicles and other genuinely dynamic packages stay authored.
const staticSnapshots=new Set(['villaggio-vista','the-signature','the-gallery',...BUSINESS_SITES.map(s=>s.id),...AIRPORT_CITY_SITES.map(s=>s.id),...KOFI_SITES.map(s=>s.id),...POLO_SITES.map(s=>s.id)]);
const sites=[...new Map([...SKY_SITES,...BOUND_SITES,...AREA_SITES,...POLO_SITES,...MAHAMA_SITES,...CITY_LANDMARKS.filter(s=>s.height>=25||['osu-liberia-west-notched-building','osu-liberia-west-pale-annex','osu-starlets-l-annex','osu-trade-red-gate','osu-trade-west-east-annex','osu-trade-west-west-link','osu-trade-west-north-slab','osu-trade-west-south-office','osu-trade-west-carport','osu-trade-northern-office','osu-trade-projecting-office','osu-trade-drive-small-annex','osu-starlets-south-office','osu-ministries-raised-courtyard','osu-lands-frontage','independence-finance','independence-commission','independence-club','independence-west-north','independence-west-south','independence-east-north','asomdwe-park','geese-park-frontage','geese-park-entrance','accra-conference-centre'].includes(s.id))].map(s=>[s.id,s])).values()];
for(const site of sites){
 const result=createCityLandmark(site);if(result.update&&!staticSnapshots.has(site.id)){console.log('Keep authored dynamic model:',site.id);disposeScene(result.group);continue;}const nearCost=modelCost(result.group);let before=0;result.group.traverse(o=>{if(o.isMesh)before+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;});
 const root=site.id==='osu-ministries-raised-courtyard'?createMinistriesCourtyard(site,{detail:'medium'}).group:site.id==='osu-lands-frontage'?createLandsFrontage(site,{detail:'medium'}).group:site.id==='parliament-state-house'?createStateHouse(site,{detail:'medium'}).group:site.id==='accra-conference-centre'?createAicc(site,{detail:'medium'}).group:site.id==='geese-park-entrance'?createGeeseEntrance(site,{detail:'medium'}).group:site.id==='geese-park-frontage'?createGeeseFrontage(site,{detail:'medium'}).group:site.id==='asomdwe-park'?createCastleAsomdwe(site,{detail:'medium'}).group:['accra-stadium','independence-finance','independence-commission','independence-club','independence-west-north','independence-west-south','independence-east-north'].includes(site.id)?createCivicNeighbourhood(site,{detail:'medium'}).group:site.id==='villaggio-vista'?createVillaggio({detail:'medium'}).group:result.group;if(root!==result.group)disposeScene(result.group);
 root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),meshes=[],wideMeshes=[],chunks=[],wideChunks=[];let after=0,vertices=0;
 const nodes=[];root.traverse(o=>{if(o.isMesh){if(o.isSkinnedMesh||o.isInstancedMesh||Array.isArray(o.material)||o.userData.dynamic)throw Error('Unsupported dynamic mesh: '+site.id);nodes.push(o);}});
 for(const mesh of nodes){
  // This hand-prepared batch includes thin court paint and coloured street
  // elements. Permissive reduction can bridge a parking U and fill its space;
  // retain the authored medium topology/colour boundaries instead.
  const material=mesh.material,preserveStreetPaint=material.userData.civicStreetSolarPaint===true&&material.userData.civicStreetExactTopology!==false;
  // Prepared native roof planes are already sparse. Permissive reduction can
  // erase a shallow hip/ridge and disagree with its retained physical top.
  const preserveAuthored=preserveStreetPaint||material.userData.civicPreparedRoof===true||material.userData.authoredFacadeScreens===true||material.userData.nativeCourtyardTopology===true||material.userData.nativeContourTopology===true;
  const input=mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)),filtered=preserveAuthored?input.clone():removeSubpixelComponents(input);
  const {geometry}=preserveAuthored?{geometry:filtered.clone()}:await simplifyGeometry(filtered,{ratio:.18,error:.12});delete geometry.attributes.uv;
  after+=geometry.index.count/3;vertices+=geometry.attributes.position.count;
  if(geometry.index.count){const color=material.color?.toArray()||[1,1,1];meshes.push({geometry:packGeometry(geometry,chunks),material:{...(material.userData.nativeContourTopology===true?{flatShading:material.flatShading}:{}),color,roughness:material.roughness??.9,metalness:material.metalness??0,opacity:material.opacity,transparent:material.transparent,side:material.side,depthWrite:material.depthWrite,vertexColors:material.vertexColors,emissive:material.emissive?.toArray(),emissiveIntensity:material.emissiveIntensity},castShadow:false,receiveShadow:mesh.receiveShadow});wideMeshes.push({...meshes.at(-1),geometry:packGeometry(geometry,wideChunks,{prefer16:false})});}input.dispose();filtered.dispose();geometry.dispose();
 }
 manifest.static[site.id]={...await write(site.id,{kind:'static-exterior-medium',id:site.id,sourceIds:site.sourceIds||[],meshes},chunks,{header:{kind:'static-exterior-medium',id:site.id,sourceIds:site.sourceIds||[],meshes:wideMeshes},chunks:wideChunks}),nearTriangles:before,nearVertices:nearCost.vertices,nearDraws:nearCost.draws,triangles:after,vertices,draws:meshes.length};console.log(site.id,before,'->',after);disposeScene(root);
}
manifest.sourceFiles={};for(const file of ['scripts/assets/lod-geometry.mjs','scripts/assets/build-render-lods.mjs',...['liberia-kerb-cover','liberia-kerb-cover-data','liberia-verge-tree','liberia-verge-tree-data','traffic-routing','ground-detail','map-release','local-road-section','liberia-road-section-data','street-safety','road-geometry','map-style','city-life','pedestrian-paths','road-surface','liberia-wave','liberia-wave-data','trade-west-north','trade-west-north-data','starlets-l-annex','starlets-l-annex-data','trade-red-gate','trade-red-gate-data','trade-west-properties','trade-west-properties-data','trade-west-carport','trade-west-carport-data','trade-west-carport-layout','trade-drive-rows','trade-drive-rows-data','trade-drive-small-annex','trade-drive-small-annex-data','independence-neighbourhood','starlets-road-presentation-data','road-presentation','road-cache','finance-road-presentation-data','starlets-south','starlets-south-data','indexed-static-geometry','ministries-visit-data','ministries-roadside','ministries-courtyard','ministries-courtyard-data','lands-boundary','lands-frontage','lands-frontage-data','state-house','state-house-data','state-house-map','aicc','aicc-data','aicc-map','oak-plaza-model','human-garments','human-character','graphics-materials','material-animation','pbr-materials','render-utils','city-landmarks','world-streaming','motion','popular-landmarks','popular-landmarks-data','coastal-precinct','coastal-precinct-data','coastal-precinct-map','geese-entrance','geese-entrance-data','geese-frontage','geese-frontage-data','geese-frontage-map','castle-east','castle-east-data','castle-east-map','osu-castle','osu-castle-data','osu-castle-map','castle-asomdwe','asomdwe-garden','castle-asomdwe-data','castle-asomdwe-map','castle-asomdwe-layout','finance-frontages','finance-frontage-data','finance-frontage-map','civic-roadside','malam-awudu-data','malam-awudu-boundary-data','kinbu-starlets-data','kinbu-neighbour-data','kinbu-bend-data','starlets-west-passage-data','starlets-junction-data','valco-clogsag-data','valco-main-forecourt-data','valco-roadside-paving-data','valco-main-tree-data','valco-roadside-utility-data','valco-roadside-utility','valco-pwd-link-data','valco-yellow-frontage','valco-yellow-frontage-data','valco-north-shops','valco-north-shops-data','valco-supermarket-main','valco-supermarket-main-data','valco-supermarket-entrance','valco-supermarket-entrance-data','civic-west-office','civic-valco-compound','civic-street-elements','civic-street-style','civic-roadside-data','civic-roadside-map','independence-neighbourhood','independence-neighbourhood-data','independence-neighbourhood-map','independence-public-spaces','stadium-may-nine','stadium-gate-wings','independence-public-space-data','independence-public-space-map','independence-precinct','precinct-navigation',...['villaggio','signature','gallery','airport-business','airport-city','kofi-annan'].flatMap(n=>[n,n+'-data']),...['senchi-skyline','airport-bound','mahama-neighbourhood','mahama-bypass','polo-senchi'].flatMap(n=>[n,n+'-data',n+'-map'])].map(n=>'public/game/'+n+'.js'),...['Male','Female'].flatMap(sex=>['gltf','bin'].map(ext=>'public/game/assets/humans/Superhero_'+sex+'_FullBody.'+ext))])manifest.sourceFiles[file]=hash(await fs.readFile(new URL('../../'+file,import.meta.url)));
await fs.writeFile(new URL('manifest.json',output),JSON.stringify(manifest,null,2)+'\n');
await fs.writeFile(new URL('../../public/game/lod-catalog.js',import.meta.url),'// Generated by scripts/assets/build-render-lods.mjs; geometry is authored, not photographic.\nexport const STATIC_LODS='+JSON.stringify(manifest.static)+';\nexport const HUMAN_LODS='+JSON.stringify(manifest.humans)+';\n');
await fs.copyFile(new URL('../../node_modules/meshoptimizer/LICENSE.md',import.meta.url),new URL('MESHOPTIMIZER-LICENSE.txt',output));
console.log('Built',Object.keys(manifest.static).length,'static LODs and two civilian body LODs');
