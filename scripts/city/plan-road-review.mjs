const fail = message => { throw Error('Plan road review: ' + message); };
const pair = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const cross = (a,b) => a[0]*b[1]-a[1]*b[0];
const sub = (a,b) => a.map((v,i)=>v-b[i]);
const dot = (a,b) => a[0]*b[0]+a[1]*b[1];
const pixel = (p,size) => pair(p) && p.every((v,i)=>v>=0&&v<=size[i]);

// Three UI coordinates establish a local display transform; later coordinates
// are withheld checks. This never turns provider georeferencing into a survey.
export function registerPlanFrame({imageSize, controls, maximumResidualMetres=.2}) {
  if (!pair(imageSize) || imageSize.some(n=>!Number.isInteger(n)||n<64||n>4096)) fail('bounded image dimensions required');
  if (!Array.isArray(controls) || controls.length<4 || controls.length>32 || controls.some(c=>!pixel(c.pixel,imageSize)||!pair(c.position)||Math.abs(c.position[0])>180||Math.abs(c.position[1])>85)) fail('three fit controls and at least one withheld coordinate required');
  if (!Number.isFinite(maximumResidualMetres)||maximumResidualMetres<=0||maximumResidualMetres>1) fail('bounded residual allowance required');
  const origin=controls[0].position, sx=111320*Math.cos(origin[1]*Math.PI/180),
    metric=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*111320],
    u=sub(controls[1].pixel,controls[0].pixel),v=sub(controls[2].pixel,controls[0].pixel),det=cross(u,v);
  if (Math.abs(det)<imageSize[0]*imageSize[1]*.01) fail('weak or collinear fit controls');
  const a=metric(controls[1].position),b=metric(controls[2].position),
    xAxis=a.map((n,i)=>(n*v[1]-b[i]*u[1])/det),
    yAxis=a.map((n,i)=>(b[i]*u[0]-n*v[0])/det),
    xScale=Math.hypot(...xAxis),yScale=Math.hypot(...yAxis),
    anisotropy=Math.abs(xScale/yScale-1),orthogonality=Math.abs(dot(xAxis,yAxis)/(xScale*yScale)),
    maximumMetresPerPixel=Math.sqrt((xScale*xScale+yScale*yScale+Math.hypot(xScale*xScale-yScale*yScale,2*dot(xAxis,yAxis)))/2);
  if (Math.min(xScale,yScale)<.005||Math.max(xScale,yScale)>5||anisotropy>.03||orthogonality>.02||cross(xAxis,yAxis)>=0) fail('oblique, mirrored or unsupported plan transform');
  const frame={imageSize:[...imageSize],origin:[...origin],originPixel:[...controls[0].pixel],xAxisMetres:xAxis,yAxisMetres:yAxis,longitudeScale:sx};
  const withheld=controls.slice(3).map(c=>({pixel:c.pixel,position:c.position,residualMetres:Math.hypot(...sub(planPixelMetres(frame,c.pixel),metric(c.position)))})),max=Math.max(...withheld.map(c=>c.residualMetres));
  if (max>maximumResidualMetres) fail('withheld coordinate mismatch');
  return {...frame,metresPerPixel:[xScale,yScale],maximumMetresPerPixel,anisotropy,orthogonality,withheld,maxWithheldResidualMetres:max,absoluteAccuracyMetres:null,independentSurvey:false,currentConditionAccepted:false,runtimeActivationAllowed:false};
}
function planPixelMetres(frame,p) {
  if (!pixel(p,frame.imageSize)) fail('point outside recorded image');
  const d=sub(p,frame.originPixel);return frame.xAxisMetres.map((n,i)=>n*d[0]+frame.yAxisMetres[i]*d[1]);
}
export function planPixelPosition(frame,p) {
  const m=planPixelMetres(frame,p);return[frame.origin[0]+m[0]/frame.longitudeScale,frame.origin[1]+m[1]/111320];
}
export function planPositionPixel(frame,p) {
  if (!pair(p)) fail('finite position required');
  const m=[(p[0]-frame.origin[0])*frame.longitudeScale,(p[1]-frame.origin[1])*111320],d=cross(frame.xAxisMetres,frame.yAxisMetres);
  return[frame.originPixel[0]+cross(m,frame.yAxisMetres)/d,frame.originPixel[1]+cross(frame.xAxisMetres,m)/d];
}

// Only compare sampled physical edges with a complete unchanged native line.
// No road width, centreline, paving polygon, collider or world elevation is set.
// For endpoint-radius d and segment D, crossing gain is bounded by
// (|D|+2d)/(|D dot stationDirection|-2d). Reject weak/near-parallel edges.
export function reviewPlanRoad({frame,nativeLine,edgePixels,segmentIndex,stations,pixelSelectionUncertainty,retainedWidthMetres,allowNativeEndpoints=false}) {
  if (!Array.isArray(nativeLine)||nativeLine.length<2||nativeLine.length>4096||nativeLine.some(p=>!pair(p))) fail('complete bounded native line required');
  if (!Number.isInteger(segmentIndex)||segmentIndex<0||segmentIndex>=nativeLine.length-1) fail('valid native segment required');
  if (!Array.isArray(edgePixels)||edgePixels.length!==2||edgePixels.some(line=>!Array.isArray(line)||line.length<2||line.length>128||line.some(p=>!pixel(p,frame.imageSize)))) fail('two bounded physical-edge selections required');
  if (!Array.isArray(stations)||stations.length<2||stations.length>32||stations.some((t,i)=>!Number.isFinite(t)||(allowNativeEndpoints?t<0||t>1:t<=0||t>=1)||(i&&t<=stations[i-1]))) fail('ordered interior stations required');
  if (!Number.isFinite(pixelSelectionUncertainty)||pixelSelectionUncertainty<=0||pixelSelectionUncertainty>10||!Number.isFinite(retainedWidthMetres)||retainedWidthMetres<=0||retainedWidthMetres>50) fail('bounded explicit uncertainties and retained width required');
  const metric=p=>[(p[0]-frame.origin[0])*frame.longitudeScale,(p[1]-frame.origin[1])*111320],a=metric(nativeLine[segmentIndex]),b=metric(nativeLine[segmentIndex+1]),delta=sub(b,a),length=Math.hypot(...delta);
  if (length<1||length>500) fail('native segment outside supported local span');
  const direction=delta.map(v=>v/length),normal=[-direction[1],direction[0]],edges=edgePixels.map(line=>line.map(p=>planPixelMetres(frame,p))),pointAllowance=pixelSelectionUncertainty*frame.maximumMetresPerPixel;
  const samples=stations.map(t=>{
    const centre=a.map((v,i)=>v+t*delta[i]),offsets=edges.map(line=>{
      const hits=[];
      for(let i=1;i<line.length;i++){
        const p=line[i-1],d=sub(line[i],p),den=cross(d,normal);if(Math.abs(den)<1e-9)continue;
        const k=cross(sub(centre,p),normal)/den;
        if(k>=-1e-9&&k<1-1e-9 || i===line.length-1&&k>=-1e-9&&k<=1+1e-9){
          const edgeLength=Math.hypot(...d),minimumStationProjection=Math.abs(dot(d,direction))-2*pointAllowance;
          if(minimumStationProjection<=0)fail('selection uncertainty swamps edge intersection');
          const gain=(edgeLength+2*pointAllowance)/minimumStationProjection;
          if(gain>4)fail('edge too oblique to bound selection uncertainty');
          const hit=p.map((v,j)=>v+k*d[j]);hits.push({offsetMetres:dot(sub(hit,centre),normal),allowanceMetres:pointAllowance*gain});
        }
      }
      if(hits.length!==1)fail('each station must intersect each selected edge exactly once');return hits[0];
    });
    const values=offsets.map(o=>o.offsetMetres),uncertainty=offsets.reduce((n,o)=>n+o.allowanceMetres,0);
    if(values[0]*values[1]>=0)fail('physical edges do not straddle native line; alignment review required');
    const width=Math.abs(values[1]-values[0]);if(width<1||width>30)fail('unbounded physical edge span');
    return{nativeFraction:t,centre:[frame.origin[0]+centre[0]/frame.longitudeScale,frame.origin[1]+centre[1]/111320],signedEdgeOffsetsMetres:values,perEdgeSelectionAllowancesMetres:offsets.map(o=>o.allowanceMetres),widthSelectionAllowanceMetres:uncertainty,selectedEdgeSpanMetres:width,pixelSelectionOnlyIntervalMetres:[Math.max(0,width-uncertainty),width+uncertainty],retainedWidthMetres,defaultWiderThanSelectionAllowance:retainedWidthMetres>width+uncertainty};
  });
  return{completeNativeLine:nativeLine,segmentIndex,edgePixels,samples,pixelSelectionUncertainty,widthSelectionAllowanceMetres:Math.max(...samples.map(s=>s.widthSelectionAllowanceMetres)),uncertaintyIncludesGeoreferencing:false,sourceCentrelineMoved:false,sourceRoadNarrowed:false,recommendedRoadWidthMetres:null,pavingPolygonCreated:false,groundHeightAssigned:null,currentConditionAccepted:false,runtimeActivationAllowed:false};
}
