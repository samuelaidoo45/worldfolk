import {prepareNativeFlatRoof} from './native-hip-roof.mjs';

export const CIVIC_ROOF_CONTEXT_LIMITS = Object.freeze({roofs:16,rawTriangleVertices:768});
const SEED_FIELDS = new Set(['id','sourceId','kind','colour','referenceId','pitchUnresolved']);
const fail = message => {throw Error('Civic roof context: ' + message);};
const slug = (value,name) => {
  if(typeof value!=='string'||!/^[a-z0-9][a-z0-9-]{0,100}$/.test(value)) fail(name+' needs a stable lowercase ID');
};
function nativeRings(rings) {
  if(!Array.isArray(rings)||!rings.length||rings.length>16) fail('native polygon rings missing or unbounded');
  for(const ring of rings) {
    if(!Array.isArray(ring)||ring.length<4||ring.length>1000) fail('invalid native ring');
    if(ring.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>=85)) fail('invalid native WGS84 point');
    if(ring[0][0]!==ring.at(-1)[0]||ring[0][1]!==ring.at(-1)[1]) fail('native ring is not closed');
  }
}

// A batch of overhead colour/contour context, never an observed pitch survey.
// The caller binds each reference and writes its survey annotation. Existing
// logical native ownership, body heights and collider derivation stay unchanged.
export function prepareCivicNativeRoofContext(seeds,buildings) {
  if(!Array.isArray(seeds)||!seeds.length||seeds.length>CIVIC_ROOF_CONTEXT_LIMITS.roofs) fail('batch needs1–16selected roofs');
  if(!Array.isArray(buildings)) fail('native building records required');
  const source = new Map(), ids = new Set(), selected = new Set(), roofs = [];
  for(const building of buildings) {
    if(!Number.isSafeInteger(building.id)||building.id<=0||source.has(building.id)) fail('duplicate or invalid native building ID');
    source.set(building.id,building);
  }
  let rawTriangleVertices = 0;
  for(const seed of seeds) {
    if(!seed||typeof seed!=='object') fail('invalid context seed');
    for(const key of Object.keys(seed)) if(!SEED_FIELDS.has(key)) fail('unsupported seed override '+key);
    slug(seed.id,'context ID'); slug(seed.referenceId,'reference ID');
    if(ids.has(seed.id)||selected.has(seed.sourceId)) fail('duplicate context/native source ID');
    ids.add(seed.id); selected.add(seed.sourceId);
    if(!Number.isSafeInteger(seed.sourceId)||!source.has(seed.sourceId)) fail('unknown native source ID '+seed.sourceId);
    if(seed.kind!=='flat'||seed.pitchUnresolved!==true) fail('only explicitly unresolved flat context is supported; pitched forms require their own bound ridge evidence');
    if(typeof seed.colour!=='string'||!/^#[0-9a-f]{6}$/i.test(seed.colour)) fail('explicit RGB roof colour estimate required');
    const building = source.get(seed.sourceId);
    nativeRings(building.rings);
    if(!Number.isFinite(building.wallHeight)||building.wallHeight<=0) fail('invalid retained native/model body height');
    const sourceHeight = building.sourceWallHeight ?? building.wallHeight;
    if(!Number.isFinite(sourceHeight)||sourceHeight<=0) fail('invalid original source body height');
    if((building.preparedHip||building.preparedRoof)&&building.roof!=='flat') fail('cannot replace an existing authored pitched roof with unresolved flat context');
    const rings = building.rings.map(r=>r.map(p=>[...p]));
    const roof = prepareNativeFlatRoof({...building,rings,roofRise:0,roofColor:seed.colour});
    const vertices = (roof.surfaceTriangles.length+roof.capTriangles.length)*3;
    if(rawTriangleVertices+vertices>CIVIC_ROOF_CONTEXT_LIMITS.rawTriangleVertices) fail('raw triangle data exceeds the768-vertex batch allowance');
    rawTriangleVertices += vertices;
    roofs.push({...roof,contextId:seed.id,referenceId:seed.referenceId,
      referenceIds:[...new Set([...(building.referenceIds||[]),seed.referenceId])].sort(),pitchUnresolved:true,
      sourceBodyHeightMetres:sourceHeight,modelBodyHeightMetres:building.wallHeight,
      // A witness for the existing one-owner body collider, not another collider
      // to append. prepared flat tops and civicRoofTop both add exactly0.1m.
      collisionTopMetres:building.wallHeight+.1,contextOnly:true,
      dimensionsEstimated:true,currentAppearanceVerified:false});
  }
  roofs.sort((a,b)=>a.sourceId-b.sourceId);
  return {roofs,sourceIds:roofs.map(r=>r.sourceId),
    counts:{roofs:roofs.length,nativeCorners:roofs.reduce((n,r)=>n+r.nativeRings.reduce((s,p)=>s+p.length-1,0),0),
      nativeHoles:roofs.reduce((n,r)=>n+r.nativeRings.length-1,0),
      surfaceTriangles:roofs.reduce((n,r)=>n+r.surfaceTriangles.length,0),capTriangles:roofs.reduce((n,r)=>n+r.capTriangles.length,0),rawTriangleVertices},
    currentAppearanceVerified:false,
    status:'estimated-flat-roof-context-not-pitch-or-current-condition-acceptance'};
}
