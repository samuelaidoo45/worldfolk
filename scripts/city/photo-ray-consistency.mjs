// Offline diagnostic only. Fitting requested view parameters to an image mark
// does not establish a calibrated camera or authorize construction at that ID.
const radians = x => x * Math.PI / 180;
const degrees = x => x * 180 / Math.PI;
const wrap = x => ((x + 180) % 360 + 360) % 360 - 180;
const pair = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const boundedGeo = p => pair(p) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) < 85;
const fail = message => { throw Error('Photo correspondence: ' + message); };
const bearing = (a, b) => degrees(Math.atan2(
  wrap(b[0] - a[0]) * 111320 * Math.cos(radians(a[1])), (b[1] - a[1]) * 111320));

export function pixelBearing(view, fov) {
  if (typeof view?.id !== 'string' || !view.id || view.id.length>128 || !boundedGeo(view?.position) || !pair(view.viewport)
    || view.viewport.some(v => v < 16 || v > 8192)
    || !pair(view.observedPixel) || view.observedPixel.some((v, k) => v < 0 || v >= view.viewport[k])
    || !Number.isFinite(view.pixelSelectionUncertainty) || view.pixelSelectionUncertainty < .5 || view.pixelSelectionUncertainty > 64
    || !Number.isFinite(view.requestedHeading) || Math.abs(view.requestedHeading) > 360
    || !Number.isFinite(view.requestedPitch) || Math.abs(view.requestedPitch) > 75
    || !Number.isFinite(fov) || fov < 10 || fov > 100) fail('bounded requested view/pixel/FOV required');
  const focal = view.viewport[0] / (2 * Math.tan(radians(fov / 2)));
  const side = (view.observedPixel[0] - view.viewport[0] / 2) / focal;
  const up = (view.viewport[1] / 2 - view.observedPixel[1]) / focal;
  const pitch = radians(view.requestedPitch), forward = Math.cos(pitch) - up * Math.sin(pitch);
  if (forward <= 0) fail('pixel ray falls behind the requested horizontal view');
  return wrap(view.requestedHeading + degrees(Math.atan2(side, forward)));
}

export function auditPhotoRayConsistency({views, candidates, fit}) {
  if (!Array.isArray(views) || views.length !== 2 || views[0]?.id === views[1]?.id) fail('two distinct views required');
  if (!Array.isArray(candidates) || !candidates.length || candidates.length > 512) fail('bounded native samples required');
  if (!fit || ![fit.minFov, fit.maxFov, fit.stepFov, fit.maxSharedHeadingBias, fit.maxResidualDegrees].every(Number.isFinite)
    || fit.minFov < 10 || fit.maxFov > 100 || fit.maxFov < fit.minFov
    || fit.stepFov < .05 || fit.stepFov > 5 || (fit.maxFov-fit.minFov)/fit.stepFov > 1800
    || fit.maxSharedHeadingBias < 0 || fit.maxSharedHeadingBias > 30
    || fit.maxResidualDegrees <= 0 || fit.maxResidualDegrees > 5) fail('bounded fit grid required');
  views.forEach(v => pixelBearing(v, v.requestedFov));
  const names = new Set();
  for (const c of candidates) {
    if (!Number.isSafeInteger(c.nativeId) || c.nativeId <= 0 || typeof c.id !== 'string' || !c.id || names.has(c.id)
      || !boundedGeo(c.position)) fail('unique native sample identity required');
    names.add(c.id);
    for (const v of views) {
      const distance = Math.hypot(wrap(c.position[0]-v.position[0])*111320*Math.cos(radians(v.position[1])), (c.position[1]-v.position[1])*111320);
      if (distance < .5 || distance > 500) fail('sample distance must remain within0.5–500m');
    }
  }
  const solve = (expected, rays, fov) => {
    const required = expected.map((b,i) => wrap(b-rays[i]));
    const mean = wrap(required[0]+wrap(required[1]-required[0])/2);
    const bias = Math.max(-fit.maxSharedHeadingBias, Math.min(fit.maxSharedHeadingBias, mean));
    const residuals = required.map(b => wrap(b-bias));
    const pixelResiduals = views.map((view,i) => {
      const focal=view.viewport[0]/(2*Math.tan(radians((fov??view.requestedFov)/2)));
      const up=(view.viewport[1]/2-view.observedPixel[1])/focal,pitch=radians(view.requestedPitch);
      const forward=Math.cos(pitch)-up*Math.sin(pitch),angle=wrap(expected[i]-view.requestedHeading-bias);
      if(Math.abs(angle)>=89)return 1e6;
      return view.viewport[0]/2+focal*forward*Math.tan(radians(angle))-view.observedPixel[0];
    });
    return {fovDegrees:fov, sharedHeadingBiasDegrees:bias, requiredIndependentBiasDegrees:required,
      residualPixels:pixelResiduals,maxNormalizedPixelResidual:Math.max(...pixelResiduals.map((x,i)=>Math.abs(x)/views[i].pixelSelectionUncertainty)),
      residualDegrees:residuals, maxResidualDegrees:Math.max(...residuals.map(Math.abs))};
  };
  const grid = [];
  for (let i=0;fit.minFov+i*fit.stepFov<=fit.maxFov+1e-8;i++) {
    const fov = Math.min(fit.maxFov, fit.minFov+i*fit.stepFov);
    grid.push({fov, rays:views.map(v => pixelBearing(v,fov))});
  }
  const results = candidates.map(c => {
    const expected = views.map(v => bearing(v.position,c.position));
    const requested = solve(expected, views.map(v=>pixelBearing(v,v.requestedFov)), null);
    let best = null;
    for (const step of grid) {
      const result = solve(expected,step.rays,step.fov);
      if (!best || result.maxNormalizedPixelResidual < best.maxNormalizedPixelResidual) best=result;
    }
    return {...c, expectedBearingDegrees:expected, requestedParameterFit:requested, bestSharedFit:best,
      consistentUnderSharedAssumptions:best.maxResidualDegrees<=fit.maxResidualDegrees&&best.maxNormalizedPixelResidual<=1,
      requestedConsistentUnderSharedAssumptions:requested.maxResidualDegrees<=fit.maxResidualDegrees&&requested.maxNormalizedPixelResidual<=1,
      independentRequestedBiasFits:requested.requiredIndependentBiasDegrees.every(b=>Math.abs(b)<=fit.maxSharedHeadingBias),
      appearanceBound:false, constructionAuthorized:false, currentConditionAccepted:false};
  });
  return {status:'conditional-pose-consistency-not-identity-proof', method:'bounded FOV grid with common angular-bias trials, not calibrated photogrammetry',constructionAuthorized:false, results,
    fitSamples:grid.length, nativeSamples:results.length,
    summary:[...new Set(results.map(c=>c.nativeId))].map(nativeId=>{
      const rows=results.filter(c=>c.nativeId===nativeId),best=rows.reduce((a,b)=>a.bestSharedFit.maxNormalizedPixelResidual<b.bestSharedFit.maxNormalizedPixelResidual?a:b);
      return {nativeId,bestSampleId:best.id,bestSharedFit:best.bestSharedFit,
        consistentSamples:rows.filter(r=>r.consistentUnderSharedAssumptions).length,
        requestedConsistentSamples:rows.filter(r=>r.requestedConsistentUnderSharedAssumptions).length,
        independentRequestedBiasSamples:rows.filter(r=>r.independentRequestedBiasFits).length,
        appearanceBound:false,constructionAuthorized:false};
    }), appearanceBound:false, currentConditionAccepted:false, wholeFeatureAccepted:false};
}
