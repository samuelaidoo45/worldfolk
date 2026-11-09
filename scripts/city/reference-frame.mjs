import polygonClipping from 'polygon-clipping';
import {createHash} from 'node:crypto';

const fail=message=>{throw Error('Reference frame: '+message);};
const finitePair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function date(value,label){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail('invalid '+label);
  const stamp=Date.parse(value+'T00:00:00Z');
  if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==value)fail('invalid '+label);
  return stamp;
}
const area=rings=>Math.abs(rings.reduce((sum,r,i)=>sum+(i?-1:1)*Math.abs(r.slice(1).reduce((n,p,j)=>n+r[j][0]*p[1]-p[0]*r[j][1],0)/2),0));

// A diagnostic for explicitly north-up, locally linear map views. It is not a
// perspective/Street View solver, surveyed ground control or appearance matcher.
// Fit relative to the first control to retain precision at geographic offsets.
export function legacyAreaIdentity(id){
  if(!Number.isSafeInteger(id)||id<2)fail('invalid legacy osmium area ID');
  return {osmType:id%2?'relation':'way',osmId:Math.floor(id/2)};
}

export function calibrateReferenceFrame(frame){
  if(frame.projection!=='north-up-local-linear')fail('explicit north-up-local-linear projection required');
  if(!finitePair(frame.viewport)||frame.viewport.some(v=>!Number.isInteger(v)||v<64||v>16384))fail('invalid viewport');
  if(!Array.isArray(frame.controls)||frame.controls.length<2||frame.controls.length>64)fail('needs2–64controls');
  if(!Number.isFinite(frame.alignmentUncertaintyPixels)||frame.alignmentUncertaintyPixels<0||frame.alignmentUncertaintyPixels>128)fail('explicit estimated alignment uncertainty required');
  for(const c of frame.controls)if(!finitePair(c.pixel)||!finitePair(c.position)||Math.abs(c.position[0])>180||Math.abs(c.position[1])>=85
    ||c.pixel.some((v,k)=>v<0||v>frame.viewport[k]))fail('invalid control');
  const first=frame.controls[0];
  function fit(axis){
    const points=frame.controls.map(c=>[c.position[axis]-first.position[axis],c.pixel[axis]-first.pixel[axis]]);
    const mx=points.reduce((s,p)=>s+p[0],0)/points.length,my=points.reduce((s,p)=>s+p[1],0)/points.length;
    const denominator=points.reduce((s,p)=>s+(p[0]-mx)**2,0);
    if(denominator<1e-16)fail('degenerate control span');
    const scale=points.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0)/denominator,offset=my-scale*mx;
    if(!Number.isFinite(scale)||(axis===0?scale<=0:scale>=0))fail('controls are not north-up');
    if(Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0]))>.02)fail('control span exceeds local model');
    return {scale,offset,origin:first.position[axis],pixel:first.pixel[axis]};
  }
  const axes=[fit(0),fit(1)];
  const project=position=>position.map((v,k)=>axes[k].pixel+axes[k].offset+(v-axes[k].origin)*axes[k].scale);
  const unproject=pixel=>pixel.map((v,k)=>axes[k].origin+(v-axes[k].pixel-axes[k].offset)/axes[k].scale);
  const residuals=frame.controls.map(c=>{const p=project(c.position);return Math.hypot(p[0]-c.pixel[0],p[1]-c.pixel[1]);});
  const maxResidualPixels=Math.max(...residuals);
  if(maxResidualPixels>8)fail('control residual exceeds8pixels; inspect the source/rotation rather than force a fit');
  return {project,unproject,axes,residuals,maxResidualPixels,
    uncertaintyPixelsEstimated:frame.alignmentUncertaintyPixels+maxResidualPixels,
    independentCheckAvailable:frame.controls.length>2,
    caveat:'Two controls fit by assumption; zero residual is not independent accuracy. Uncertainty excludes unmeasured camera/height/parallax/source errors.'};
}

export function auditReferenceFrame({frame,reference,targets,reviewedOn,preferCaptureWithinDays=365}){
  const reviewed=date(reviewedOn,'review date');
  if(!reference||typeof reference.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,95}$/.test(reference.id)||reference.id!==frame.id||reference.source_url!==frame.url)fail('frame and registered reference must agree');
  let url;try{url=new URL(frame.url);}catch{fail('invalid source URL');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)fail('invalid public source URL');
  if(typeof reference.license!=='string'||!reference.license.trim())fail('source rights must be recorded');
  if(!Number.isInteger(preferCaptureWithinDays)||preferCaptureWithinDays<1||preferCaptureWithinDays>3650)fail('invalid source freshness policy');
  // Publication, upload and review can never stand in for image capture.
  const captured=reference.captured_on==null?null:date(reference.captured_on,'capture date');
  if(reference.captured_month!=null){
    if(typeof reference.captured_month!=='string'||!/^\d{4}-\d{2}$/.test(reference.captured_month))fail('invalid capture month');
    const month=date(reference.captured_month+'-01','capture month');
    if(month>reviewed||(captured!==null&&!reference.captured_on.startsWith(reference.captured_month)))fail('inconsistent capture month');
  }
  if(captured!==null&&captured>reviewed)fail('capture is after review');
  const recent=captured===null?null:reviewed-captured<=preferCaptureWithinDays*86400000;
  const fit=calibrateReferenceFrame(frame),[width,height]=frame.viewport;
  const exclusions=frame.reviewExclusions??[];
  if(!Array.isArray(exclusions)||exclusions.length>64)fail('unbounded review exclusions');
  for(const cut of exclusions)if(typeof cut.reason!=='string'||!cut.reason.trim()||!Array.isArray(cut.ring)||cut.ring.length<4||cut.ring.length>256||cut.ring.some(p=>!finitePair(p)||p.some((v,k)=>v<0||v>frame.viewport[k]))||cut.ring[0].some((v,k)=>v!==cut.ring.at(-1)[k]))fail('invalid explicit review exclusion');
  const viewport=[[[0,0],[width,0],[width,height],[0,height],[0,0]]],seen=new Set();
  if(!Array.isArray(targets)||!targets.length||targets.length>1000)fail('needs1–1000native targets');
  let vertexCount=0;
  const rows=targets.map(target=>{
    if(!Number.isSafeInteger(target.id)||target.id<=0||seen.has(target.id))fail('duplicate or invalid published native ID');seen.add(target.id);
    const rings=target.rings;
    if(!Array.isArray(rings)||!rings.length||rings.length>32)fail('native rings missing/unbounded');
    for(const r of rings){
      vertexCount+=r?.length??0;if(vertexCount>100000)fail('native diagnostic exceeds100000vertices');
      if(!Array.isArray(r)||r.length<4||r.length>4000||r.some(p=>!finitePair(p)||Math.abs(p[0])>180||Math.abs(p[1])>=85))fail('invalid native ring');
      if(r[0][0]!==r.at(-1)[0]||r[0][1]!==r.at(-1)[1])fail('native ring not closed');
    }
    const pixels=rings.map(r=>r.map(fit.project)),clipped=polygonClipping.intersection(pixels,viewport),total=area(pixels),visible=clipped.reduce((n,r)=>n+area(r),0);
    if(total<1e-8)fail('degenerate projected native area');
    let reviewable=clipped;for(const cut of exclusions)reviewable=polygonClipping.difference(reviewable,[cut.ring]);
    const reviewableArea=reviewable.reduce((n,r)=>n+area(r),0);
    const points=pixels.flat(),bounds=[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))];
    const controlXs=frame.controls.map(c=>c.pixel[0]),controlYs=frame.controls.map(c=>c.pixel[1]);
    const outsideControlSpan=bounds[0]<Math.min(...controlXs)||bounds[2]>Math.max(...controlXs)||bounds[1]<Math.min(...controlYs)||bounds[3]>Math.max(...controlYs);
    return {publishedSourceId:target.id,nativeIdentity:target.nativeIdentity??null,nativeGeometrySha256:sha(rings),pixelRings:pixels,pixelBounds:bounds,
      clippedPixelRings:clipped,nativeHoles:rings.length-1,projectedAreaPixels:total,inFrameAreaPixels:visible,inFrameFraction:Math.min(1,visible/total),reviewableAreaPixels:reviewableArea,reviewableFraction:Math.min(1,reviewableArea/total),outsideControlSpan,
      intersectingReviewExclusions:exclusions.filter(c=>polygonClipping.intersection(pixels,[c.ring]).reduce((n,r)=>n+area(r),0)>1e-6).map(c=>c.reason),
      status:visible<1e-6?'outside-frame':reviewableArea/total<.15?'review-excluded':visible<total-1e-5?'partly-outside-frame':'requires-visual-correspondence',
      currentAppearanceAccepted:false,wholeFeatureAccepted:false,
      nextAction:visible<1e-6?'Obtain and calibrate a frame covering the native target.':reviewableArea/total<.15?'Obtain a source view clear of the explicitly recorded UI/canopy exclusions.':'Compare the entire contour and fixed neighbours with source pixels; inspect canopy, parallax and UI occlusion before binding any component.'};
  });
  return {schemaVersion:1,status:'source-targeting-diagnostic-not-appearance-binding-or-construction-acceptance',reviewedOn,
    reference:{id:reference.id,url:frame.url,capturedOn:reference.captured_on??null,capturedMonth:reference.captured_month??null,publishedOn:reference.published_on??null,uploadedOn:reference.uploaded_on??null,checkedOn:reference.checked_on??null,rights:reference.license,recentConfirmedCapture:recent},
    viewport:frame.viewport,projection:frame.projection,reviewExclusions:exclusions,calibration:{axes:fit.axes,residuals:fit.residuals,maxResidualPixels:fit.maxResidualPixels,uncertaintyPixelsEstimated:fit.uncertaintyPixelsEstimated,independentCheckAvailable:fit.independentCheckAvailable,caveat:fit.caveat},targets:rows,
    limitations:['Pixel overlap does not prove visual identity, roof form, building height, tenant, access or current condition.','Map-plane projection excludes roof parallax, image stitching, perspective and DEM offsets.','Out-of-frame contours and native courtyard holes remain explicit; native geometry is never clipped in gameplay.','No map, runtime assets, saved lives, terrain, completion counters or admission rules are changed.']};
}

const xml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function referenceFrameSvg(report){
  const [w,h]=report.viewport;
  const paths=report.targets.map(t=>`<path d="${t.pixelRings.map(r=>'M'+r.map(p=>p.map(n=>n.toFixed(2)).join(',')).join('L')+'Z').join(' ')}" fill="#e4b54c" fill-opacity=".3" fill-rule="evenodd" stroke="#8d391f"/><text x="${Math.max(8,Math.min(w-150,t.pixelBounds[0])).toFixed(2)}" y="${Math.max(45,Math.min(h-24,t.pixelBounds[1]-4)).toFixed(2)}">${xml(t.publishedSourceId)} · ${xml(t.status)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#f6f3e9"/><g font-family="sans-serif" font-size="12">${paths}<text x="12" y="20">${xml(report.reference.id)} · native projection only · no source pixels</text><text x="12" y="${h-8}">Diagnostic only; overlap never certifies a real building or current appearance.</text></g></svg>\n`;
}
