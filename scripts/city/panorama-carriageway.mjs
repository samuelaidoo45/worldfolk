import {auditFiniteGroundEdge} from './panorama-finite-ground.mjs';

// Offline conditional evidence only. Two sides must share a finite observed span;
// independent origins and the same declared height scenario are retained together.
export function auditCarriagewayEdges({cameras,control,span,positive,negative,planeOffsetsMetres,maximumCrossViewSpreadMetres=.35}) {
  if (!Array.isArray(cameras)||cameras.length<2||cameras.length>16||new Set(cameras.map(c=>c.id)).size!==cameras.length) throw Error('Carriageway: unique bounded camera IDs required');
  if (!Array.isArray(planeOffsetsMetres)||!planeOffsetsMetres.length||planeOffsetsMetres.length>9||new Set(planeOffsetsMetres).size!==planeOffsetsMetres.length||planeOffsetsMetres.some(h=>!Number.isFinite(h)||Math.abs(h)>.5)) throw Error('Carriageway: explicit bounded distinct height scenarios required');
  const select=side=>{
    if(!side||!Array.isArray(side.cameraIds)||side.cameraIds.length<2||new Set(side.cameraIds).size!==side.cameraIds.length)throw Error('Carriageway: each edge needs distinct observed cameras');
    const selected=side.cameraIds.map(id=>cameras.find(c=>c.id===id));if(selected.some(c=>!c))throw Error('Carriageway: unknown edge camera');
    return{cameras:selected,pixels:side.pixels};
  };
  const sides={positive:select(positive),negative:select(negative)};
  const sx=111320*Math.cos(cameras[0].position[1]*Math.PI/180),metric=p=>[(p[0]-span[0][0])*sx,(p[1]-span[0][1])*111320];
  // Let the existing finite-edge validator reject malformed or degenerate spans
  // before using their tangent to intersect the two observed support intervals.
  const run=(side,height,requestedSpan)=>auditFiniteGroundEdge({...sides[side],control,span:requestedSpan,estimatedHeightAboveControlMetres:height,maximumCrossViewSpreadMetres});
  const scenarios=planeOffsetsMetres.map(height=>{
    const initial={positive:run('positive',height,span),negative:run('negative',height,span)};
    const empty={planeOffsetMetres:height,status:'no-shared-paired-finite-span',span:null,overlapLengthMetres:0,edges:initial,widthIntervalsMetres:null};
    if(Object.values(initial).some(e=>!e.span))return empty;
    const delta=metric(span[1]),length=Math.hypot(...delta),tangent=delta.map(v=>v/length),along=p=>metric(p).reduce((n,v,i)=>n+v*tangent[i],0);
    const start=Math.max(0,...Object.values(initial).map(e=>along(e.span[0]))),end=Math.min(length,...Object.values(initial).map(e=>along(e.span[1])));
    if(end-start<1)return{...empty,overlapLengthMetres:Math.max(0,end-start)};
    const common=[start,end].map(t=>[span[0][0]+t*tangent[0]/sx,span[0][1]+t*tangent[1]/111320]);
    const edges={positive:run('positive',height,common),negative:run('negative',height,common)};
    if(Object.values(edges).some(e=>!e.span))return{...empty,edges};
    const widths=[0,1].map(i=>{
      const p=edges.positive.perCamera.map(c=>c.offsetsMetres[i]),n=edges.negative.perCamera.map(c=>c.offsetsMetres[i]);
      return[Math.min(...p)-Math.max(...n),Math.max(...p)-Math.min(...n)];
    });
    const ordered=widths.every(w=>w.every(Number.isFinite)&&w[0]>0&&w[1]<=30),consistent=Object.values(edges).every(e=>e.status==='relative-consistency-only');
    return{planeOffsetMetres:height,status:!ordered?'crossed-or-unbounded-edges':consistent?'conditional-paired-edge-estimates-only':'registration-or-datum-review-required',span:common,overlapLengthMetres:end-start,edges,widthIntervalsMetres:ordered?widths:null};
  });
  return{scenarios,status:scenarios.every(s=>s.status==='conditional-paired-edge-estimates-only')?'conditional-paired-edge-estimates-only':'registration-or-datum-review-required',acceptedWidthMetres:null,absoluteAccuracyMetres:null,averagedPolygonCreated:false,roadHeightAssigned:null,sourceIdentityCertified:false,currentConditionAccepted:false,runtimeActivationAllowed:false};
}
