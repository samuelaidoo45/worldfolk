// Offline relative registration. Fixed estimated optics; never a surveyed pose.
const rad = x => x * Math.PI / 180;
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
function frame(c) {
 if (!c || c.pitchDegrees !== 0 || !Array.isArray(c.position) || c.position.length !== 2 || !c.position.every(Number.isFinite) || Math.abs(c.position[0]) > 180 || Math.abs(c.position[1]) >= 85 || !Array.isArray(c.viewport) || c.viewport.length !== 2 || !c.viewport.every(v => Number.isFinite(v) && v > 0 && v <= 16384) || !Number.isFinite(c.headingDegrees) || !Number.isFinite(c.verticalFovDegreesEstimated) || c.verticalFovDegreesEstimated <= 10 || c.verticalFovDegreesEstimated >= 140) throw Error('Invalid upright panorama frame');
 return {sx:111320 * Math.cos(rad(c.position[1])), focal:c.viewport[1] / 2 / Math.tan(rad(c.verticalFovDegreesEstimated / 2))};
}
export function projectPanoramaX(c, position) {
 const {sx, focal} = frame(c);
 if (!Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite)) throw Error('Invalid control position');
 const x = (position[0] - c.position[0]) * sx, y = (position[1] - c.position[1]) * 111320, h = rad(c.headingDegrees), forward = x * Math.sin(h) + y * Math.cos(h);
 if (forward <= 0 || Math.hypot(x,y) > 200) throw Error('Control behind camera or beyond200m');
 return c.viewport[0] / 2 + focal * (x * Math.cos(h) - y * Math.sin(h)) / forward;
}
function solve3(matrix, values) {
 const a = matrix.map((r,i) => [...r,values[i]]);
 for (let i=0;i<3;i++) {
  let pivot=i; for(let j=i+1;j<3;j++) if(Math.abs(a[j][i])>Math.abs(a[pivot][i])) pivot=j;
  [a[i],a[pivot]]=[a[pivot],a[i]];
  const d=a[i][i]; if(Math.abs(d)<1e-12) throw Error('Degenerate resection');
  for(let j=i;j<4;j++) a[i][j]/=d;
  for(let k=0;k<3;k++) if(k!==i) {const v=a[k][i];for(let j=i;j<4;j++) a[k][j]-=v*a[i][j];}
 }
 return a.map(r=>r[3]);
}
export function registerPanoramaPose(capture, controls, {validationControls, maximumPositionCorrectionMetres=5, maximumHeadingCorrectionDegrees=3, maximumHeldOutPixels=8}={}) {
 const {sx,focal}=frame(capture);
 if (!Array.isArray(controls) || controls.length !== 3 || !Array.isArray(validationControls) || validationControls.length < 1 || validationControls.length > 8) throw Error('Three controls and a separate held-out witness required');
 if (![maximumPositionCorrectionMetres,maximumHeadingCorrectionDegrees,maximumHeldOutPixels].every(v=>Number.isFinite(v)&&v>0) || maximumPositionCorrectionMetres>10 || maximumHeadingCorrectionDegrees>10 || maximumHeldOutPixels>32) throw Error('Unbounded registration tolerance');
 const ids=new Set();
 const read = c => {
  if (!c || typeof c.id!=='string' || !c.id || ids.has(c.id) || !Array.isArray(c.position) || c.position.length!==2 || !c.position.every(Number.isFinite) || !Number.isFinite(c.pixelX) || c.pixelX<0 || c.pixelX>capture.viewport[0]) throw Error('Invalid or duplicate control');
  ids.add(c.id);
  const p=[(c.position[0]-capture.position[0])*sx,(c.position[1]-capture.position[1])*111320];
  if(Math.hypot(...p)>200) throw Error('Control beyond200m');
  return {...c,p,angle:Math.atan((c.pixelX-capture.viewport[0]/2)/focal)};
 };
 const fit=controls.map(read), held=validationControls.map(read), [A,B,C]=fit.map(c=>c.p);
 if(held.some(h=>fit.some(c=>Math.hypot(h.p[0]-c.p[0],h.p[1]-c.p[1])<.25))) throw Error('Held-out witness repeats fitted position');
 if (Math.abs((B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]))<1) throw Error('Degenerate control triangle');
 const starts=[[0,0],[5,5],[-5,-5],[0,-5],[-5,0]], candidates=[];
 for(const start of starts) {
  let p=[...start,rad(capture.headingDegrees)], converged=false;
  try {
   for(let iteration=0;iteration<80;iteration++) {
    const j=[], residual=[];
    for(const c of fit) {
     const x=c.p[0]-p[0],y=c.p[1]-p[1],d=x*x+y*y;
     if(d<.0625) throw Error('Camera coincides with control');
     j.push([-y/d,x/d,-1]); residual.push(wrap(Math.atan2(x,y)-p[2]-c.angle));
    }
    const m=Array.from({length:3},(_,i)=>Array.from({length:3},(_,k)=>j.reduce((n,r)=>n+r[i]*r[k],0)));
    const b=Array.from({length:3},(_,i)=>j.reduce((n,r,k)=>n-r[i]*residual[k],0)), delta=solve3(m,b);
    const scale=Math.max(1,Math.hypot(delta[0],delta[1])/5,Math.abs(delta[2])/.2);
    p=p.map((v,k)=>v+delta[k]/scale);
    if(Math.hypot(...delta)<1e-8) {converged=true;break;}
   }
   const correction=Math.hypot(p[0],p[1]), headingCorrection=wrap(p[2]-rad(capture.headingDegrees))*180/Math.PI;
   if(!converged || correction>maximumPositionCorrectionMetres || Math.abs(headingCorrection)>maximumHeadingCorrectionDegrees) continue;
   const camera={...capture,position:[capture.position[0]+p[0]/sx,capture.position[1]+p[1]/111320],headingDegrees:capture.headingDegrees+headingCorrection};
   const residuals=fit.map(c=>projectPanoramaX(camera,c.position)-c.pixelX);
   if(Math.max(...residuals.map(Math.abs))>1e-5) continue;
   candidates.push({camera,positionCorrectionMetres:correction,headingCorrectionDegrees:headingCorrection,fitResidualPixels:residuals});
  } catch { /* Reject an unbounded/degenerate starting solution. */ }
 }
 if(!candidates.length) throw Error('No bounded resection; inspect frame and correspondence');
 const result=candidates[0];
 for(const other of candidates) if(Math.hypot((other.camera.position[0]-result.camera.position[0])*sx,(other.camera.position[1]-result.camera.position[1])*111320)>.01 || Math.abs(wrap(rad(other.camera.headingDegrees-result.camera.headingDegrees)))>rad(.01)) throw Error('Ambiguous bounded camera solutions');
 const witnesses=held.map(c=>({id:c.id,observedPixelX:c.pixelX,projectedPixelX:projectPanoramaX(result.camera,c.position)}));
 for(const c of witnesses) if(Math.abs(c.projectedPixelX-c.observedPixelX)>maximumHeldOutPixels) throw Error('Held-out witness rejects resection');
 return {...result,convergedSeeds:candidates.length,heldOut:witnesses,estimated:true,absoluteAccuracyMetres:null,currentAppearanceAccepted:false,opticsCalibrated:false};
}
