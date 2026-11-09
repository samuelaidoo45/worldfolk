import {lineMayBeNear} from './road-proximity.js';
import {createCollisionIndex} from './collision-index.js';
import {roadHeight} from './road-elevation.js';
import {vehicleSpec} from './vehicle-catalog.js';
const vehicleSampleCache=new Map();
import {precinctCollision,moveOnPrecinct} from './precinct-navigation.js';
import {isCityLandmark,landmarkColliders} from './city-landmarks.js';
// The polygons come from the rendered OpenStreetMap building layer.
// All distances below are computed in a small, local metre coordinate system.
import {BUILDING_LAYER} from './real-buildings.js';
import {gameplayProfiler} from './gameplay-profiler.js';
import {bundledTileQuery} from './native-tile-bounds.js';
const buildCollisionIndex=gameplayProfiler.wrap('physics.indexSnapshot',createCollisionIndex);
const M=111320;
const target={featuresetId:'buildings',importId:'basemap'};
function local(origin,point){return [(point[0]-origin[0])*M*Math.cos(origin[1]*Math.PI/180),(point[1]-origin[1])*M]}
function global(origin,x,y){return [origin[0]+x/(M*Math.cos(origin[1]*Math.PI/180)),origin[1]+y/M]}
function inRing(point,ring){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside}return inside}
function inPolygon(point,rings){return rings.length>0&&inRing(point,rings[0])&&!rings.slice(1).some(ring=>inRing(point,ring))}
function segments(ring){const out=[];for(let i=0;i<ring.length-1;i++)out.push([ring[i],ring[i+1]]);return out}
function closestSegment(point,a,b){const vx=b[0]-a[0],vy=b[1]-a[1],length=vx*vx+vy*vy,t=length?Math.max(0,Math.min(1,((point[0]-a[0])*vx+(point[1]-a[1])*vy)/length)):0;const x=a[0]+t*vx,y=a[1]+t*vy;return {x,y,distance:Math.hypot(point[0]-x,point[1]-y)}}
function polygons(feature){const g=feature.geometry;if(g?.type==='Polygon')return [g.coordinates];if(g?.type==='MultiPolygon')return g.coordinates;return []}
// Native buildings already carry bounds. Authored walls, platforms and towers
// often do not; cache their immutable rings once instead of walking every edge
// for every camera probe. Weak keys release streamed-out collider geometry.
const derivedBounds=new WeakMap();
function withinCollisionBounds(feature,position,radius){
  let bounds=feature.bounds;
  if(!bounds){
    bounds=derivedBounds.get(feature.rings);
    if(!bounds){
      bounds=[Infinity,Infinity,-Infinity,-Infinity];
      for(const ring of feature.rings)for(const [lng,lat] of ring){
        bounds[0]=Math.min(bounds[0],lng);bounds[1]=Math.min(bounds[1],lat);
        bounds[2]=Math.max(bounds[2],lng);bounds[3]=Math.max(bounds[3],lat);
      }
      derivedBounds.set(feature.rings,bounds);
    }
  }
  const pad=radius/110000;
  // Preserve existing explicit bounds exactly. Derived bounds must contain the
  // full metre-radius circle, including longitude's latitude-dependent scale.
  const lngPad=feature.bounds?pad:Math.max(pad,radius/(M*Math.abs(Math.cos(position[1]*Math.PI/180))))+1e-12;
  return !(position[0]<bounds[0]-lngPad||position[0]>bounds[2]+lngPad||position[1]<bounds[1]-pad||position[1]>bounds[3]+pad);
}
export function nativeCollisionSnapshot(raw,position){
    const seen=new Set(),next=[],dx=90/(M*Math.cos(position[1]*Math.PI/180)),dy=90/M,tileMayBeNear=bundledTileQuery(position,90);
    for(const feature of raw){
      // querySourceFeatures has a lazy geometry getter. Reject whole distant
      // clipped tiles before decoding every building's coordinates on the UI
      // thread. Missing/invalid tile metadata conservatively keeps the feature.
      if(!tileMayBeNear(feature.tile))continue;
      if(isCityLandmark(feature.id))continue;
      if(Number(feature.properties?.min_height||0)>1.5||String(feature.properties?.extrude)==='false')continue;
      for(const rings of polygons(feature)){
        const first=rings[0]?.[0];if(!first||rings[0].length<4)continue;
        let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
        for(const point of rings[0]){west=Math.min(west,point[0]);south=Math.min(south,point[1]);east=Math.max(east,point[0]);north=Math.max(north,point[1]);}
        if(west>position[0]+dx||east<position[0]-dx||south>position[1]+dy||north<position[1]-dy)continue;
        const key=`${feature.id||''}:${first[0].toFixed(6)}:${first[1].toFixed(6)}:${rings[0].length}`;
        if(seen.has(key))continue;seen.add(key);
        next.push({id:key,rings,bounds:[west,south,east,north],height:Number(feature.properties?.height||4.5)});
      }
    }
    return next;
}
const buildNativeSnapshot=gameplayProfiler.wrap('physics.nativeSnapshot',nativeCollisionSnapshot);
const buildAuthoredSnapshot=gameplayProfiler.wrap('physics.authoredSnapshot',landmarkColliders);
export function createBuildingPhysics(map,getContext=()=>({})){
  let features=[],environment=[],active=[],lastCenter=null,lastScan=0,index=createCollisionIndex([]),indexedCount=0,refreshError=null;
  const syncFeatures=()=>{active=environment.length?[...features,...environment]:features;index=buildCollisionIndex(active);indexedCount=active.length;};
  function nearbyCandidates(position,radius){if(indexedCount!==active.length){index=createCollisionIndex(active);indexedCount=active.length}return index.query(position,radius)}
  function refresh(position,force=false){
    if(!map?.queryRenderedFeatures||!position)return active;
    const now=performance.now();
    if(!force&&lastCenter&&Math.hypot(...local(lastCenter,position))<12&&now-lastScan<1400)return active;
    lastCenter=[...position];lastScan=now;
    try{
      const p=map.project(position),bounds=[[p.x-250,p.y-250],[p.x+250,p.y+250]];
      const rendered=()=>map.queryRenderedFeatures(bounds,map.getLayer?.(BUILDING_LAYER)?{layers:[BUILDING_LAYER]}:{target});
      const source=map.getSource?.('accralife-streets')?map.querySourceFeatures('accralife-streets',{sourceLayer:'building'}):[];
      const next=buildNativeSnapshot(source.length?source:rendered(),position);
      next.push(...buildAuthoredSnapshot(position,getContext()));
      if(next.length||!features.length||map.isSourceLoaded?.('accralife-streets'))features=next;
      syncFeatures();
      refreshError=null;
    }catch(error){refreshError=error;console.warn('Building collision data',error);}
    return active;
  }
  function collision(position,radius=.6,elevation=null,vehicle=false){if(elevation!==null&&precinctCollision(position,radius,elevation))return {id:"precinct-surface",rings:[]};for(const feature of nearbyCandidates(position,radius)){if(feature.minHeight!==undefined&&((elevation||0)>=feature.height-.02||(elevation||0)+1.75<=feature.minHeight+.02))continue;if(feature.pedestrianSurface&&!vehicle)continue;if(elevation!==null&&feature.precinctWalkable)continue;if(!withinCollisionBounds(feature,position,radius))continue;const rings=feature.rings;if(inPolygon(position,rings))return feature;const p=local(position,position);for(const ring of rings)for(const [a,b] of segments(ring)){const aa=local(position,a),bb=local(position,b);if(closestSegment(p,aa,bb).distance<radius)return feature}}return null}
  function penetration(position,radius=.6,elevation=null,vehicle=false){let total=0;for(const feature of nearbyCandidates(position,radius)){if(feature.minHeight!==undefined&&((elevation||0)>=feature.height-.02||(elevation||0)+1.75<=feature.minHeight+.02))continue;if(feature.pedestrianSurface&&!vehicle)continue;if(elevation!==null&&feature.precinctWalkable)continue;if(!withinCollisionBounds(feature,position,radius))continue;let nearest=Infinity;for(const ring of feature.rings)for(const [a,b] of segments(ring))nearest=Math.min(nearest,closestSegment([0,0],local(position,a),local(position,b)).distance);total+=inPolygon(position,feature.rings)?nearest+radius:Math.max(0,radius-nearest)}return total}
  function move(from,to,radius=.6,elevation=null){
    const delta=local(from,to),steps=Math.max(1,Math.ceil(Math.hypot(...delta)/.28));let current=[...from],blocked=false;
    for(let i=0;i<steps;i++){
      const next=global(current,delta[0]/steps,delta[1]/steps),hit=collision(next,radius,elevation);
      if(!hit){current=next;continue}
      blocked=true;const startDepth=penetration(current,radius,elevation),endDepth=penetration(next,radius,elevation);
      if(startDepth>0&&endDepth<=startDepth+1e-7){current=next;continue}
      let edge=null;for(const ring of hit.rings)for(const [a,b] of segments(ring)){const aa=local(current,a),bb=local(current,b),closest=closestSegment([0,0],aa,bb);if(!edge||closest.distance<edge.distance)edge={a:aa,b:bb,distance:closest.distance}}
      if(edge){const dx=edge.b[0]-edge.a[0],dy=edge.b[1]-edge.a[1],len=Math.hypot(dx,dy)||1,along=(delta[0]*dx+delta[1]*dy)/len/steps,slide=global(current,dx/len*along,dy/len*along);if(!collision(slide,radius,elevation)||startDepth>0&&penetration(slide,radius,elevation)<=startDepth+1e-7){current=slide;continue}}
      break;
    }
    return {position:current,blocked};
  }
  function vehicleSamples(kind){if(vehicleSampleCache.has(kind))return vehicleSampleCache.get(kind);const spec=vehicleSpec(kind),radius=spec.width*.48,length=Math.max(0,spec.length/2-radius),count=Math.max(2,Math.ceil(2*length/radius));const samples={radius,offsets:Array.from({length:count+1},(_,i)=>-length+2*length*i/count)};vehicleSampleCache.set(kind,samples);return samples}
  function vehicleCollision(position,heading,kind='car',roadId=null){const elevation=roadHeight(position,heading,roadId),angle=heading*Math.PI/180,{radius,offsets}=vehicleSamples(kind);return offsets.some(d=>collision(global(position,Math.sin(angle)*d,Math.cos(angle)*d),radius,elevation,true))}
  function vehicleDepth(position,heading,kind='car',roadId=null){const elevation=roadHeight(position,heading,roadId),angle=heading*Math.PI/180,{radius,offsets}=vehicleSamples(kind);return offsets.reduce((sum,d)=>sum+penetration(global(position,Math.sin(angle)*d,Math.cos(angle)*d),radius,elevation,true),0)}
  function moveVehicle(from,to,heading,kind='car',roadId=null){
    const delta=local(from,to),steps=Math.max(1,Math.ceil(Math.hypot(...delta)/.2));let current=[...from],blocked=false;
    for(let i=0;i<steps;i++){
      const dx=delta[0]/steps,dy=delta[1]/steps,startDepth=vehicleCollision(current,heading,kind,roadId)?vehicleDepth(current,heading,kind,roadId):0;
      const allowed=p=>!vehicleCollision(p,heading,kind,roadId)||startDepth>0&&vehicleDepth(p,heading,kind,roadId)<=startDepth+1e-7;
      const next=global(current,dx,dy);if(allowed(next)){current=next;continue}
      blocked=true;
      // Keep tangential motion at glancing impacts. A head-on contact stops;
      // reversing away remains possible even when streamed geometry overlaps.
      let best=null,bestProgress=0;
      for(const feature of nearbyCandidates(current,4.00001))for(const ring of feature.rings){
        // Only edges within four metres can supply the existing slide tangent.
        // Reject distant rings before allocating/traversing all their edges.
        if(!lineMayBeNear(current,ring,4.00001))continue;
        for(let edge=1;edge<ring.length;edge++){
        const a=ring[edge-1],b=ring[edge];
        const aa=local(current,a),bb=local(current,b);if(closestSegment([0,0],aa,bb).distance>4)continue;
        const ex=bb[0]-aa[0],ey=bb[1]-aa[1],len=Math.hypot(ex,ey)||1,along=(dx*ex+dy*ey)/len;
        const candidate=global(current,ex/len*along,ey/len*along);
        if(Math.abs(along)>bestProgress&&allowed(candidate)){best=candidate;bestProgress=Math.abs(along)}
        }
      }
      if(!best||bestProgress<.00001)break;current=best;
    }
    return {position:current,blocked};
  }
  function findOpen(position,radius=.7){
    const hit=collision(position,radius,0);if(!hit)return position;
    // A newly source-bound compound wall can intersect an older saved public
    // approach. Recover walkers toward its known public side before the generic
    // spiral, which could otherwise put them inside the private compound.
    const n=hit.walkerRecoveryNormal;
    if(radius<=.8&&Array.isArray(n)&&n.length===2&&n.every(Number.isFinite)&&Math.abs(Math.hypot(...n)-1)<.005){
      for(const metres of [.6,1,1.6,2.4]){const candidate=global(position,n[0]*metres,n[1]*metres);if(!collision(candidate,radius,0))return candidate;}
    }
    for(let metres=2;metres<=36;metres+=2)for(let i=0;i<24;i++){const angle=i*Math.PI/12,candidate=global(position,Math.cos(angle)*metres,Math.sin(angle)*metres);if(!collision(candidate,radius,0))return candidate}return position;
  }
  function vehicleExit(position,heading){for(const distance of [2.2,3.2,3.8])for(const turn of [90,-90,180,0,135,-135,45,-45]){const a=(heading+turn)*Math.PI/180,point=global(position,Math.sin(a)*distance,Math.cos(a)*distance);if(!collision(point,.7))return point}return null}
  function nearestDoor(position,maxDistance=24){let best=null;for(const feature of active){if(feature.precinctWalkable||feature.noDoor)continue;const ring=feature.rings[0];for(const [a,b] of segments(ring)){const aa=local(position,a),bb=local(position,b),point={x:(aa[0]+bb[0])/2,y:(aa[1]+bb[1])/2,distance:Math.hypot((aa[0]+bb[0])/2,(aa[1]+bb[1])/2)};if(Math.hypot(bb[0]-aa[0],bb[1]-aa[1])<3)continue;if(point.distance>maxDistance+3||best&&point.distance>=best.distance)continue;const dx=bb[0]-aa[0],dy=bb[1]-aa[1],len=Math.hypot(dx,dy)||1;let nx=-dy/len,ny=dx/len;let door=global(position,point.x+nx*1.5,point.y+ny*1.5);if(inPolygon(door,feature.rings)){nx=-nx;ny=-ny;door=global(position,point.x+nx*1.5,point.y+ny*1.5)}if(collision(door,.4))door=global(position,point.x+nx*2.5,point.y+ny*2.5);if(collision(door,.62))continue;best={id:feature.id,position:door,facade:global(position,point.x+nx*.12,point.y+ny*.12),heading:(Math.atan2(nx,ny)*180/Math.PI+360)%360,distance:Math.hypot(...local(position,door)),height:feature.height}}}return best&&best.distance<=maxDistance?best:null}
  return {refresh,setEnvironmentColliders(items){if(!Array.isArray(items)||items.length>192||items.some(item=>!item.noDoor||!item.rings?.length))throw Error('Invalid environment collider batch');environment=items.slice();syncFeatures()},collision,move,moveWalker:(from,to,elevation=0)=>moveOnPrecinct(from,to,elevation,(a,b,y)=>move(a,b,.28,y)),vehicleCollision,moveVehicle,vehicleDepth,vehicleExit,findOpen,nearestDoor,get count(){return active.length},get nearby(){return active},get refreshError(){return refreshError}};
}
