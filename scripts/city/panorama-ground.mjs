import {fitPanoramaControl} from './panorama-sightlines.mjs';
const fail=m=>{throw Error('Ground correspondence: '+m);};
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const validSize=p=>pair(p)&&p.every(v=>Number.isInteger(v)&&v>=64&&v<=16384);
// Read bounded image headers only. This is frame provenance, not image decoding,
// optical calibration, source identity or a licence to redistribute research media.
export function captureDimensions(input){
 if(!(input instanceof Uint8Array)||input.length>8*1024*1024)fail('unsupported/unbounded image bytes');const b=Buffer.from(input);if(b.length<24||b.length>8*1024*1024)fail('missing/unbounded image');
 if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.length>=33&&b.readUInt32BE(8)===13&&b.toString('ascii',12,16)==='IHDR'){const size=[b.readUInt32BE(16),b.readUInt32BE(20)];if(!validSize(size))fail('invalid PNG frame');return{format:'png',width:size[0],height:size[1]};}
 if(b[0]!==255||b[1]!==216)fail('unsupported capture format');
 let i=2;for(let count=0;count<4096&&i<b.length;count++){
  if(b[i++]!==255)fail('malformed JPEG marker');while(b[i]===255)i++;const marker=b[i++];if(marker===217||marker===218)break;
  if(marker===1||marker>=208&&marker<=215)continue;
  if(i+2>b.length)fail('truncated JPEG length');const len=b.readUInt16BE(i);if(len<2||i+len>b.length)fail('truncated JPEG segment');
  if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){if(len<8)fail('truncated JPEG frame');const size=[b.readUInt16BE(i+5),b.readUInt16BE(i+3)];if(!validSize(size))fail('invalid JPEG frame');return{format:'jpeg',width:size[0],height:size[1]};}i+=len;
 }fail('no bounded image frame');
}
export function auditCaptureFrame(camera,bytes){
 if(!validSize(camera.viewport)||!camera.pixelFrame||!validSize(camera.pixelFrame.beforeViewport)||!validSize(camera.pixelFrame.afterViewport))fail('explicit before/after viewport required');
 const actual=captureDimensions(bytes),declared=camera.viewport;
 if([camera.pixelFrame.beforeViewport,camera.pixelFrame.afterViewport,[actual.width,actual.height],[camera.pixelFrame.imageWidth,camera.pixelFrame.imageHeight]].some(s=>s.some((v,k)=>v!==declared[k])))fail('capture/viewport mismatch; do not rescale observations');
 return{format:actual.format,imageDimensions:[actual.width,actual.height],viewport:[...declared],frameMatches:true,opticsCalibrated:false};
}
export function auditGroundControl(cameras,pixels,{maximumResidualMetres=.2,maximumHeightSpreadMetres=.25}={}){
 if(!Array.isArray(cameras)||cameras.length<2||cameras.length>16)fail('2–16 cameras required');
 if(!Array.isArray(pixels)||pixels.length!==cameras.length||pixels.some((p,i)=>p!==null&&(!pair(p)||p.some((v,k)=>v<0||v>cameras[i].viewport[k]))))fail('bounded matching pixel pairs required');
 if(!Number.isFinite(maximumHeightSpreadMetres)||maximumHeightSpreadMetres<=0||maximumHeightSpreadMetres>1)fail('explicit bounded relative-height spread required');
 const fit=fitPanoramaControl(cameras,pixels.map(p=>p?.[0]??null),{maximumResidualMetres}),sx=111320*Math.cos(cameras[0].position[1]*Math.PI/180),perCamera=[];
 cameras.forEach((c,i)=>{const p=pixels[i];if(p===null)return;if(c.pitchDegrees!==0)fail('pitched ground observations require independent rectification');const angle=c.headingDegrees*Math.PI/180,forward=(fit.position[0]-c.position[0])*sx*Math.sin(angle)+(fit.position[1]-c.position[1])*111320*Math.cos(angle),f=c.viewport[1]/2/Math.tan(c.verticalFovDegreesEstimated*Math.PI/360);if(forward<=0||p[1]<=c.viewport[1]/2)fail('ground point must be in front and below the declared horizon');const height=(c.viewport[1]/2-p[1])/f*forward;perCamera.push({cameraId:c.id,forwardMetres:forward,relativeHeightMetres:height});});
 const heights=perCamera.map(c=>c.relativeHeightMetres),spread=Math.max(...heights)-Math.min(...heights);
 return{position:fit.position,horizontalResidualsMetres:fit.residuals,maxHorizontalResidualMetres:fit.maxResidualMetres,independentThirdRay:fit.independentThirdRay,perCamera,relativeHeightSpreadMetres:spread,status:spread<=maximumHeightSpreadMetres?'relative-consistency-only':'relative-height-datum-review-required',cameraLevelDatumVerified:false,absoluteAccuracyMetres:null,opticsCalibrated:false,groundHeightAssigned:null,currentConditionAccepted:false,runtimeActivationAllowed:false};
}
export function auditGroundEdge({cameras,pixels,control,span,estimatedHeightAboveControlMetres,maximumCrossViewSpreadMetres=.35}){
 if(!Array.isArray(span)||span.length!==2||span.some(p=>!pair(p))||!Array.isArray(pixels)||pixels.length!==cameras.length||pixels.some((line,i)=>!Array.isArray(line)||line.length!==2||line.some(p=>!pair(p)||p.some((v,k)=>v<0||v>cameras[i].viewport[k]))))fail('bounded edge and span controls required');
 if(!Number.isFinite(estimatedHeightAboveControlMetres)||Math.abs(estimatedHeightAboveControlMetres)>.5||!Number.isFinite(maximumCrossViewSpreadMetres)||maximumCrossViewSpreadMetres<=0||maximumCrossViewSpreadMetres>1)fail('explicit bounded edge estimates required');
 const origin=cameras[0].position,sx=111320*Math.cos(origin[1]*Math.PI/180),metric=p=>[(p[0]-origin[0])*sx,(p[1]-origin[1])*111320],global=p=>[origin[0]+p[0]/sx,origin[1]+p[1]/111320],ends=span.map(metric),delta=ends[1].map((v,k)=>v-ends[0][k]),length=Math.hypot(...delta);if(length<1||length>100)fail('edge span outside1–100m');const normal=[delta[1]/length,-delta[0]/length],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const rows=cameras.map((c,i)=>{if(c.pitchDegrees!==0)fail('pitched edge observations require rectification');const h=control.perCamera.find(p=>p.cameraId===c.id)?.relativeHeightMetres;if(!Number.isFinite(h))fail('ground reference missing this camera');const angle=c.headingDegrees*Math.PI/180,f=c.viewport[1]/2/Math.tan(c.verticalFovDegreesEstimated*Math.PI/360),ray=([x,y])=>[Math.sin(angle)+(x-c.viewport[0]/2)/f*Math.cos(angle),Math.cos(angle)-(x-c.viewport[0]/2)/f*Math.sin(angle),(c.viewport[1]/2-y)/f],n=cross(...pixels[i].map(ray)),den=n[0]*normal[0]+n[1]*normal[1];if(Math.hypot(...n)<1e-8||Math.abs(den)<1e-5)fail('degenerate/weak edge line');const p=metric(c.position),k=n[0]*p[0]+n[1]*p[1]-n[2]*(h+estimatedHeightAboveControlMetres),offsets=ends.map(e=>(k-n[0]*e[0]-n[1]*e[1])/den);if(offsets.some(v=>!Number.isFinite(v)||Math.abs(v)>30))fail('unbounded edge projection');return{cameraId:c.id,offsetsMetres:offsets,positions:ends.map((e,j)=>global(e.map((v,k)=>v+normal[k]*offsets[j])))};});
 const spreads=[0,1].map(k=>Math.max(...rows.map(r=>r.offsetsMetres[k]))-Math.min(...rows.map(r=>r.offsetsMetres[k]))),max=Math.max(...spreads);
 return{span,spanLengthMetres:length,normalEastNorth:normal,perCamera:rows,crossViewSpreadsMetres:spreads,maxCrossViewSpreadMetres:max,status:max<=maximumCrossViewSpreadMetres?'relative-consistency-only':'unregistered-cross-view-disagreement',averagedPolygonCreated:false,actualPavingHeightMeasured:false,currentConditionAccepted:false,runtimeActivationAllowed:false};
}
