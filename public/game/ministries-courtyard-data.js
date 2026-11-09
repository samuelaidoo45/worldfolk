// Released relation5259344 / published area10518689. September2024 Liberia
// Road view supports the raised western timber hall; heights/selected details
// remain estimates. Undated overhead context supports courtyard correspondence.
export const MINISTRIES_COURTYARD={
 id:'osu-ministries-raised-courtyard',name:'Ministries courtyard · raised office exterior',
 sourceId:10518689,sourceIds:[10518689],position:[-.198289,5.551648],
 width:52,depth:55,height:5.6,rotation:0,
 rings:[[[-.1981795,5.5518547],[-.1980807,5.5515411],[-.1983985,5.5514419],[-.1984973,5.5517555],[-.1981795,5.5518547]],
 [[-.198322,5.5515968],[-.1982547,5.5516193],[-.1982844,5.5517074],[-.1983517,5.551685],[-.198322,5.5515968]]],
 floorBase:2.1,westFace:2,selectedPierFractions:[.08,.25,.42,.58,.75,.92],pierWidth:.26,
 sourceHeight:4.5,sourceHeightProvenance:'legacy map default/mapped distinction unavailable',
 referenceIds:['ministries-courtyard-west-2024','ministries-courtyard-overhead-unbound-date'],
 dimensionsEstimated:true,placementEstimated:true,currentAppearanceAccepted:false,
 publicAdmissionGranted:false,wholePropertyAccepted:false,roofAssemblyUnverified:true,
 hiddenFacadesNeutral:true,sourceLabelNotCurrentTenant:true,
};
export function courtyardWestPoint(t,out=0){
 const s=MINISTRIES_COURTYARD,a=s.rings[0][s.westFace],b=s.rings[0][s.westFace+1];
 const scale=111320*Math.cos(s.position[1]*Math.PI/180),dx=(b[0]-a[0])*scale,dy=(b[1]-a[1])*111320,L=Math.hypot(dx,dy);
 return[a[0]+(b[0]-a[0])*t-dy/L*out/scale,a[1]+(b[1]-a[1])*t+dx/L*out/111320];
}
export function courtyardPierRings(t){
 const s=MINISTRIES_COURTYARD,p=courtyardWestPoint(t),r=s.pierWidth/2,scale=111320*Math.cos(s.position[1]*Math.PI/180);
 return [[[-r,-r],[r,-r],[r,r],[-r,r],[-r,-r]].map(([x,y])=>[p[0]+x/scale,p[1]+y/111320])];
}
export function ministriesCourtyardColliders(){
 const s=MINISTRIES_COURTYARD;
 return [{id:s.id,rings:s.rings,minHeight:s.floorBase,height:s.height,noDoor:true},
 ...s.selectedPierFractions.map((t,i)=>({id:s.id+':selected-pier-'+i,rings:courtyardPierRings(t),minHeight:0,height:s.floorBase,noDoor:true})),ministriesRoadsideCollider()];
}

// Selected west-side chainlink only, guided by September2024 imagery. This is
// not a cadastral perimeter: line/height/span/pole spacing remain estimates.
export const MINISTRIES_ROADSIDE=Object.freeze({id:'ministries-selected-west-chainlink',
 sourceId:10518689,referenceId:'ministries-courtyard-west-2024',span:[-6,6],
 outwardOffset:22,height:1.7,thickness:.06,poleSpacing:4,
 placementEstimated:true,dimensionsEstimated:true,currentAppearanceAccepted:false,
 completePerimeterAccepted:false,publicAdmissionGranted:false});
export function ministriesRoadsidePoint(u,out=MINISTRIES_ROADSIDE.outwardOffset){
 const a=MINISTRIES_COURTYARD.rings[0][2],b=MINISTRIES_COURTYARD.rings[0][3],scale=111320*Math.cos(MINISTRIES_COURTYARD.position[1]*Math.PI/180);
 const length=Math.hypot((b[0]-a[0])*scale,(b[1]-a[1])*111320);
 return courtyardWestPoint(.5+u/length,out);
}
export function ministriesRoadsideRing(){
 const s=MINISTRIES_ROADSIDE,[lo,hi]=s.span;
 return[[lo,-1],[hi,-1],[hi,1],[lo,1],[lo,-1]].map(([u,side])=>ministriesRoadsidePoint(u,s.outwardOffset+side*s.thickness/2));
}
export function ministriesRoadsideCollider(){
 return{id:MINISTRIES_COURTYARD.id+':selected-chainlink',rings:[ministriesRoadsideRing()],minHeight:0,height:MINISTRIES_ROADSIDE.height,noDoor:true};
}
// Streaming bounds include the selected roadside piece, without moving the
// stable native anchor or modifying its source footprint/ownership.
for(const p of ministriesRoadsideRing()){
 const x=(p[0]-MINISTRIES_COURTYARD.position[0])*111320*Math.cos(MINISTRIES_COURTYARD.position[1]*Math.PI/180),z=(p[1]-MINISTRIES_COURTYARD.position[1])*111320;
 MINISTRIES_COURTYARD.width=Math.max(MINISTRIES_COURTYARD.width,Math.abs(x)*2+2);
 MINISTRIES_COURTYARD.depth=Math.max(MINISTRIES_COURTYARD.depth,Math.abs(z)*2+2);
}
