// Build-time registration hypothesis only. No runtime camera or map mutation.
export function fitPanoramaControl(cameras,pixelsX,{maximumResidualMetres=.2}={}) {
  if(!Array.isArray(cameras)||cameras.length<2||cameras.length>16||pixelsX.length!==cameras.length)throw Error('Sightlines require2–16 matching cameras');
  const origin=cameras[0].position,longitudeScale=111320*Math.cos(origin[1]*Math.PI/180),rays=[];
  if(!origin.every(Number.isFinite)||Math.abs(origin[1])>=85)throw Error('Invalid local camera origin');
  let aa=0,ab=0,bb=0,ac=0,bc=0;
  cameras.forEach((c,i)=>{
    const x=pixelsX[i];if(x===null)return;
    if(!Array.isArray(c.position)||c.position.length!==2||!c.position.every(Number.isFinite)||!Array.isArray(c.viewport)||c.viewport.length!==2||!c.viewport.every(v=>Number.isFinite(v)&&v>0)||!Number.isFinite(x)||x<0||x>c.viewport[0]||c.pitchDegrees!==0||!Number.isFinite(c.headingDegrees)||!Number.isFinite(c.verticalFovDegreesEstimated)||c.verticalFovDegreesEstimated<=10||c.verticalFovDegreesEstimated>=140)throw Error('Invalid upright sightline');
    const p=[(c.position[0]-origin[0])*longitudeScale,(c.position[1]-origin[1])*111320];
    if(Math.hypot(...p)>200)throw Error('Sightline frame exceeds200m');
    if(rays.some(r=>Math.hypot(p[0]-r.p[0],p[1]-r.p[1])<.25||c.pano&&r.pano===c.pano))throw Error('Parallel or weakly conditioned sightlines: duplicate camera origin/panorama');
    const focal=c.viewport[1]/2/Math.tan(c.verticalFovDegreesEstimated*Math.PI/360),angle=(c.headingDegrees+Math.atan((x-c.viewport[0]/2)/focal)*180/Math.PI)*Math.PI/180;
    const normal=[Math.cos(angle),-Math.sin(angle)],direction=[Math.sin(angle),Math.cos(angle)],v=normal[0]*p[0]+normal[1]*p[1];
    aa+=normal[0]**2;ab+=normal[0]*normal[1];bb+=normal[1]**2;ac+=normal[0]*v;bc+=normal[1]*v;
    rays.push({cameraId:c.id,pano:c.pano,normal,direction,p,v});
  });
  const determinant=aa*bb-ab**2;
  if(rays.length<2||determinant/(rays.length**2)<.01)throw Error('Parallel or weakly conditioned sightlines');
  const point=[(ac*bb-bc*ab)/determinant,(bc*aa-ac*ab)/determinant];
  const residuals=rays.map(r=>Math.abs(r.normal[0]*point[0]+r.normal[1]*point[1]-r.v));
  if(!Number.isFinite(maximumResidualMetres)||maximumResidualMetres<=0||maximumResidualMetres>2||Math.max(...residuals)>maximumResidualMetres)throw Error('Inconsistent control; inspect correspondence rather than force a fit');
  for(const r of rays){const v=point.map((n,k)=>n-r.p[k]),distance=v[0]*r.direction[0]+v[1]*r.direction[1];if(distance<=0||distance>200)throw Error('Control behind camera or beyond200m');}
  return {position:[origin[0]+point[0]/longitudeScale,origin[1]+point[1]/111320],residuals,maxResidualMetres:Math.max(...residuals),independentThirdRay:rays.length>2,estimated:true,absoluteAccuracyMetres:null,currentAppearanceAccepted:false};
}
