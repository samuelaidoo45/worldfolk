// Native roadside inventory and clipped ground are prepared offline.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import pc from 'polygon-clipping';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';
import {roadWidth} from '../../public/game/street-safety.js';
import {projectOnSegment,distanceMetres,offsetMetres} from '../../public/game/motion.js';
const root=new URL('../../',import.meta.url),bounds=[-.1877,5.5469,-.1825,5.5491];
const ids=[1759524886,1759524888,1759524890,1759524892,1761621502,1759492246,1261612792,1261612788];
const context={buildings:[],roads:[]},hashes={},points=c=>typeof c[0]==='number'?[c]:c.flatMap(points);
for(const layer of ['building','road'])for(const name of fs.readdirSync(new URL('public/maps/accra-v1/',root)).sort().filter(n=>n.startsWith('source-'+layer+'-')&&n.endsWith('.geojson.gz'))){
 const path='public/maps/accra-v1/'+name,raw=fs.readFileSync(new URL(path,root));let used=false;
 for(const f of JSON.parse(gunzipSync(raw)).features){const p=points(f.geometry.coordinates),xs=p.map(p=>p[0]),ys=p.map(p=>p[1]);if(Math.max(...xs)<bounds[0]||Math.min(...xs)>bounds[2]||Math.max(...ys)<bounds[1]||Math.min(...ys)>bounds[3])continue;context[layer==='building'?'buildings':'roads'].push(f);used=true;}
 if(used)hashes[path]=createHash('sha256').update(raw).digest('hex');
}
const native=ids.map(id=>{const f=context.buildings.find(f=>f.id===id);if(!f)throw Error('Missing native plate '+id);return f;});
const origin=[-.1852,5.54765],to=p=>[(p[0]-origin[0])*110800,(origin[1]-p[1])*111320],from=p=>[+(origin[0]+p[0]/110800).toFixed(10),+(origin[1]-p[1]/111320).toFixed(10)],local=rs=>rs.map(r=>r.map(p=>to(p).map(v=>+v.toFixed(3)))),snap=polys=>polys.map(rs=>rs.map(r=>r.map(p=>p.map(v=>+v.toFixed(3)))));
const rect=(x0,y0,x1,y1)=>[[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]]];
const styles={1759524888:[4.5,1.1,'hip','#b6af93','#898978'],1759524890:[4.5,1.5,'hip','#bea590','#8b6254'],1759524892:[4.5,1.1,'hip','#b6af93','#8c8c7c'],1761621502:[4.5,0,'flat','#e3e0d3','#a5a59a'],1759492246:[4.5,0,'flat','#e3e0d3','#9c9e93']};
const masses=[];
for(const f of native){
 if(f.properties.class==='roof'){masses.push({id:f.id,zone:'castle-eastern-frontage',rings:f.geometry.coordinates,wallHeight:4.5,roofRise:.3,roof:'canopy',wallColor:'#b8b5a7',roofColor:'#a7a18b'});continue;}
 if(f.id===1759524886){
  const high=pc.intersection(f.geometry.coordinates,rect(-.187,5.547,-.18608,5.549)),low=pc.difference(f.geometry.coordinates,...high);
  for(const [kind,polys,height,rise] of [['west-wing',high,7.8,1.6],['low-wing',low,4.5,.9]])for(const [i,rings] of polys.entries())masses.push({id:`${f.id}:${kind}:${i}`,sourceId:f.id,zone:'castle-eastern-frontage',rings,wallHeight:height,roofRise:rise,roof:'hip',wallColor:'#b6af93',roofColor:'#8b8a78'});
 }else{const [wallHeight,roofRise,roof,wallColor,roofColor]=styles[f.id];masses.push({id:f.id,zone:'castle-eastern-frontage',rings:f.geometry.coordinates,wallHeight,roofRise,roof,wallColor,roofColor});}
}
function strip(a,b,width){const A=to(a),B=to(b),dx=B[0]-A[0],dz=B[1]-A[1],n=Math.hypot(dx,dz),x=-dz/n*width/2,z=dx/n*width/2;return [[[A[0]+x,A[1]+z],[B[0]+x,B[1]+z],[B[0]-x,B[1]-z],[A[0]-x,A[1]-z],[A[0]+x,A[1]+z]]];}
const disc=(p,r)=>{const [x,z]=to(p),ring=Array.from({length:16},(_,i)=>[+(x+Math.cos(i*Math.PI/8)*r).toFixed(3),+(z+Math.sin(i*Math.PI/8)*r).toFixed(3)]);return [[...ring,ring[0]]];};
const roads=context.roads.filter(r=>r.geometry.type==='LineString'),lanes=roads.flatMap(r=>[...r.geometry.coordinates.slice(1).map((b,i)=>strip(r.geometry.coordinates[i],b,roadWidth(r.properties.class)+.6)),...r.geometry.coordinates.map(p=>disc(p,(roadWidth(r.properties.class)+.6)/2))]);
const hard=snap(pc.union(...lanes,...context.buildings.map(f=>local(f.geometry.coordinates))));
const roadIds=[13515927,1105989337,622231594,622231595,622231598,622231599,622231600,13516619];
const bands=roads.filter(r=>roadIds.includes(r.id)).flatMap(r=>r.geometry.coordinates.slice(1).map((b,i)=>strip(r.geometry.coordinates[i],b,roadWidth(r.properties.class)+9)));
const scope=local(rect(bounds[0],5.54710,-.1827,5.54828));
// The memorial parcel is outside the roadside ground scope; do not repaint it.
const memorial=local(rect(-.1885,5.5467,-.18674,5.54827));
const ground=pc.difference(snap(pc.intersection(snap(pc.union(...bands)),scope)),hard,memorial).map(rings=>({kind:'earth',rings:rings.map(r=>r.map(from))}));
const loop=roads.find(r=>r.id===13516619);if(!loop)throw Error('Native junction loop missing');
const islands=pc.difference(local([loop.geometry.coordinates]),hard).map(rings=>({kind:'dry-grass',rings:rings.map(r=>r.map(from))}));
const roadClear=(p,r=.3)=>!roads.some(f=>f.geometry.coordinates.slice(1).some((b,i)=>projectOnSegment(p,f.geometry.coordinates[i],b).distance<roadWidth(f.properties.class)/2+r));
const buildingClear=(p,r=.3)=>!context.buildings.some(f=>areaInside(p,f.geometry.coordinates)||f.geometry.coordinates.some(q=>q.slice(1).some((b,i)=>projectOnSegment(p,q[i],b).distance<r)));
const posts=[];
for(const f of native.filter(f=>f.properties.class==='roof')){const ring=f.geometry.coordinates[0].slice(0,-1),centre=[0,1].map(k=>ring.reduce((n,p)=>n+p[k],0)/ring.length);for(const [i,corner] of ring.entries()){
 const a=to(corner),b=to(centre),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
 for(const inset of [.35,.8,1.2,1.8,2.8]){const q=from(a.map((v,k)=>v+(b[k]-v)*Math.min(inset/len,.8)));if(areaInside(q,f.geometry.coordinates)&&roadClear(q,.45)){posts.push({id:`castle-east-post-${f.id}-${i}`,position:q,height:4.5});break;}}
}}
// Historical fret-wall rhythm; estimated alignment is explicitly provisional.
const wallSeeds=[[-.18629,5.54800],[-.18623,5.54794],[-.18616,5.547888],[-.18596,5.547812]],walls=[];
for(let i=1;i<wallSeeds.length;i++){const A=wallSeeds[i-1],B=wallSeeds[i],n=Math.ceil(distanceMetres(A,B)/2);for(let j=0;j<n;j++){const a=A.map((v,k)=>v+(B[k]-v)*j/n),b=A.map((v,k)=>v+(B[k]-v)*(j+1)/n),p=a.map((v,k)=>(v+b[k])/2);if(p[0]>-.186065&&p[0]<-.186035)continue;if([a,p,b].every(p=>roadClear(p,.5)&&buildingClear(p,.5)))walls.push({a,b,height:1.85});}}
const trees=[];for(const r of roads.filter(r=>r.id===13515927))for(let i=1;i<r.geometry.coordinates.length;i++){const A=r.geometry.coordinates[i-1],B=r.geometry.coordinates[i],len=distanceMetres(A,B),n=Math.floor(len/22);for(let j=0;j<n;j++){const p=A.map((v,k)=>v+(B[k]-v)*(j+.5)/n),v=to(B).map((v,k)=>v-to(A)[k]),length=Math.hypot(...v),q=offsetMetres(p,v[1]/length*8,v[0]/length*8);if(roadClear(q,1.2)&&buildingClear(q,1.2))trees.push(q);}}
hashes['scripts/realism/build-castle-east.mjs']=createHash('sha256').update(fs.readFileSync(new URL('scripts/realism/build-castle-east.mjs',root))).digest('hex');
const data={CASTLE_EAST_HASHES:hashes,CASTLE_EAST_BOUNDS:bounds,CASTLE_EAST_NATIVE:native,CASTLE_EAST_MASSES:masses,CASTLE_EAST_ROADS:roads,CASTLE_EAST_GROUND:ground,CASTLE_EAST_ISLANDS:islands,CASTLE_EAST_WALLS:walls,CASTLE_EAST_TREES:trees,CASTLE_EAST_POSTS:posts};
fs.writeFileSync(new URL('public/game/castle-east-map.js',root),'// Generated by scripts/realism/build-castle-east.mjs; native OSM/ODbL plates and estimated historical detail.\n'+Object.entries(data).map(([k,v])=>'export const '+k+'='+JSON.stringify(v)+';').join('\n')+'\n');
fs.writeFileSync(new URL('tests/fixtures/castle-east-context.json',root),JSON.stringify(context)+'\n');
console.log({plates:native.length,masses:masses.length,verges:ground.length,islands:islands.length,walls:walls.length,palms:trees.length,posts:posts.length});
