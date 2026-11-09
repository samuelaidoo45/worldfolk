// Native southern wing way206834938 / area413669876, plus northern context
// way206834998 / area413669996. Native central projection resolves the source binding. Aug2024 Street View
// supports the south frontage only; heights/projection and hidden sides estimated.
export const LANDS_FRONTAGE = {
 id:'osu-lands-frontage',name:'Starlets Road · Lands Ministry frontage',
 position:[-.197487,5.5516398],width:86,depth:92,height:8.4,rotation:0,
 sourceId:413669876,sourceIds:[413669876,413669996],
 rings:[[[-.1971194,5.5515816],[-.1971114,5.5514897],[-.1974347,5.5514617],[-.1974306,5.5514148],[-.1975171,5.5514073],[-.1975212,5.5514543],[-.1978329,5.5514273],[-.1978409,5.5515192],[-.1971194,5.5515816]]],
 sourceHeightMetres:4.5,sourceHeightProvenance:'legacy mapped/default distinction unavailable',
 frontFaceIndex:1,frontFrameIndices:[1,6],frontageReferenceId:'lands-starlets-south-2024',
 dimensionsEstimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false,
 hiddenFacadesNeutral:true,roofAssemblyUnverified:true,
};
export const LANDS_FACADE = Object.freeze({height:8.4,frontFaceIndex:1,
 screenBottom:4.8,screenTop:7.8,lowerScreenBottom:1.05,lowerScreenTop:3.8,
 portalWidth:9.7,portalHeight:7.7,portalDepth:5.15,frontOffset:.08,
 note:'Original bounded geometry guided by historical August2024 south view; dimensions, placement of repeated bays, roof and rear remain estimates. No survey/private-entry claim.'});
// Selected visible south-west fence only. These are historical placement/size
// estimates, not a cadastral boundary or evidence of present compound access.
export const LANDS_BOUNDARY=Object.freeze({id:'lands-selected-south-west-fence',
 sourceId:413669876,referenceId:'lands-starlets-south-2024',span:[12,34],outwardOffset:14,
 thickness:.34,plinthHeight:.55,postHeight:2.2,fenceHeight:2.05,postWidth:.40,posts:6,
 dimensionsEstimated:true,placementEstimated:true,currentAppearanceAccepted:false,
 completePerimeterAccepted:false,publicAdmissionGranted:false});

// Selected public-side concrete walk visible in the same August 2024 view.
// Its 22 m extent follows only the selected fence span, not a complete sidewalk
// survey. Position, width and shallow rise are estimates; soil/tree/drain areas
// outside this patch remain unfilled. No compound admission is granted.
export const LANDS_PUBLIC_WALK=Object.freeze({id:'lands-selected-public-walk',
 sourceId:413669876,referenceId:'lands-starlets-south-2024',span:[12,34],
 outwardOffset:15.85,width:2.4,height:.04,surface:'concrete',
 dimensionsEstimated:true,placementEstimated:true,currentAppearanceAccepted:false,
 completeSidewalkAccepted:false,publicAdmissionGranted:false});

export function landsWalkRing(){
 const f=landsBoundaryFrame(),s=LANDS_PUBLIC_WALK,[lo,hi]=s.span;
 return [[lo,-1],[hi,-1],[hi,1],[lo,1],[lo,-1]].map(([u,side])=>f.at(u,s.outwardOffset+side*s.width/2));
}
const walkFrame=landsBoundaryFrame();
export const LANDS_WALK_FRAME=Object.freeze({id:LANDS_PUBLIC_WALK.id,
 position:walkFrame.at((LANDS_PUBLIC_WALK.span[0]+LANDS_PUBLIC_WALK.span[1])/2,LANDS_PUBLIC_WALK.outwardOffset),
 rotation:Math.atan2(walkFrame.tangent[1],walkFrame.tangent[0])*180/Math.PI,
 width:LANDS_PUBLIC_WALK.span[1]-LANDS_PUBLIC_WALK.span[0],depth:LANDS_PUBLIC_WALK.width,height:LANDS_PUBLIC_WALK.height});
export const LANDS_WALK_NAVIGATION=Object.freeze({surfaces:[{x:0,z:0,
 w:LANDS_WALK_FRAME.width,d:LANDS_WALK_FRAME.depth,y:LANDS_PUBLIC_WALK.height,base:0,kind:'platform'}],solids:[]});

export function landsFrontageColliders(){
 // Exterior footprint remains solid: no invented public interior or doorway.
 return [{id:LANDS_FRONTAGE.id,rings:LANDS_FRONTAGE.rings,height:LANDS_FACADE.height,noDoor:true},
 {id:LANDS_FRONTAGE.id+':rear-context',rings:LANDS_REAR_RINGS,height:4.5,noDoor:true},...landsBoundarySolids()];
}

// Geographic east/north frame shared by the fence renderer and authoritative
// exterior colliders. Native source rings and the building arrival remain exact.
export function landsBoundaryFrame(){
 const a=LANDS_FRONTAGE.rings[0][1],b=LANDS_FRONTAGE.rings[0][6];
 const scale=111320*Math.cos(LANDS_FRONTAGE.position[1]*Math.PI/180);
 const dx=(b[0]-a[0])*scale,dy=(b[1]-a[1])*111320,length=Math.hypot(dx,dy),t=[dx/length,dy/length],n=[-t[1],t[0]];
 return {length,tangent:t,normal:n,at:(u,out)=>[(a[0]+b[0])/2+(t[0]*u+n[0]*out)/scale,(a[1]+b[1])/2+(t[1]*u+n[1]*out)/111320]};
}

export function landsBoundarySolids(){
 const f=landsBoundaryFrame(),s=LANDS_BOUNDARY,[left,right]=s.span;
 const box=(id,lo,hi,halfDepth,height)=>({id:LANDS_FRONTAGE.id+':'+id,
  rings:[[f.at(lo,s.outwardOffset-halfDepth),f.at(hi,s.outwardOffset-halfDepth),f.at(hi,s.outwardOffset+halfDepth),f.at(lo,s.outwardOffset+halfDepth),f.at(lo,s.outwardOffset-halfDepth)]],
  height,minHeight:0,noDoor:true});
 const solids=[box('selected-fence',left,right,s.thickness/2,s.fenceHeight)];
 for(let j=0;j<s.posts;j++){
  const u=left+j*(right-left)/(s.posts-1);solids.push(box('selected-fence-post-'+j,u-s.postWidth/2,u+s.postWidth/2,s.postWidth/2,s.postHeight));
 }
 return solids;
}

// Existing northern owner retained with neutral map-height massing only; the
// observed entrance/screen facade is not duplicated onto this obscured wing.
export const LANDS_REAR_RINGS=[[[-.1971426,5.5517203],[-.1971341,5.5516151],[-.1978314,5.5515593],[-.1978399,5.5516645],[-.1971426,5.5517203]]];
