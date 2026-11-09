// Released way157017164/published314034328. The northern yellow lower face
// and blue-grey upper block belong to this same stepped native property.
// Aug2024 photo; height/setback/hidden roof and sides remain estimates.
export const STARLETS_SOUTH={id:'osu-starlets-south-office',name:'Starlets south stepped office exterior',position:[-.19817,5.55078],width:38,depth:48,height:10.5,rotation:0,sourceIds:[314034328],currentAppearanceAccepted:false,publicAdmissionGranted:false,wholePropertyAccepted:false};
export const STARLETS_SOUTH_BUILDINGS=[
  {
    "sourceId": 314034328,
    "osmType": "way",
    "osmId": 157017164,
    "rings": [
      [
        [
          -0.198151,
          5.5508932
        ],
        [
          -0.1981001,
          5.5507597
        ],
        [
          -0.198047,
          5.5507797
        ],
        [
          -0.1980161,
          5.5506987
        ],
        [
          -0.1980692,
          5.5506786
        ],
        [
          -0.1980518,
          5.5506329
        ],
        [
          -0.1981422,
          5.5505988
        ],
        [
          -0.1981584,
          5.5506415
        ],
        [
          -0.1981991,
          5.5506261
        ],
        [
          -0.1982328,
          5.5507145
        ],
        [
          -0.1981921,
          5.5507299
        ],
        [
          -0.1982414,
          5.5508591
        ],
        [
          -0.198151,
          5.5508932
        ]
      ]
    ],
    "frontFace": 11,
    "height": 10.5,
    "eaves": 3.3,
    "kind": "stepped-roadside-office",
    "referenceIds": [
      "starlets-south-stepped-2024",
      "starlets-south-stepped-overhead-unknown"
    ],
    "dimensionsEstimated": true,
    "currentAppearanceAccepted": false,
    "publicAdmissionGranted": false,
    "hiddenFacadesNeutral": true,
    "roofAssemblyUnverified": true,
    "upperBase": 3.3,
    "upperSetback": 3,
    "upperDepth": 10,
    "upperRing": [
      [
        -0.1982317866672143,
        5.550833906438217
      ],
      [
        -0.19820935555738076,
        5.550775121460722
      ],
      [
        -0.19811897798984918,
        5.550809212998917
      ],
      [
        -0.19814139339695475,
        5.550868003899675
      ],
      [
        -0.1982317866672143,
        5.550833906438217
      ]
    ],
    "roofStrip": [
      [
        -0.1982414,
        5.5508591
      ],
      [
        -0.1982317866672143,
        5.550833906438217
      ],
      [
        -0.19814139339695475,
        5.550868003899675
      ],
      [
        -0.198151,
        5.5508932
      ],
      [
        -0.1982414,
        5.5508591
      ]
    ],
    "roofRise": 0.5,
    "sourceHeight": 4.5,
    "sourceHeightProvenance": "legacy map default/mapped distinction unavailable",
    "upperPlacementEstimated": true
  }
];
export const starletsSouthColliders=()=>STARLETS_SOUTH_BUILDINGS.flatMap(b=>[
 {id:STARLETS_SOUTH.id+':'+b.sourceId,rings:b.rings,minHeight:0,height:b.eaves,noDoor:true},
 {id:STARLETS_SOUTH.id+':'+b.sourceId+':upper',rings:[b.upperRing],minHeight:b.upperBase,height:b.height,noDoor:true},
 {id:STARLETS_SOUTH.id+':'+b.sourceId+':selected-roof',rings:[b.roofStrip],minHeight:b.eaves,height:b.eaves+b.roofRise,noDoor:true},
 ...STARLETS_ROOF_DISHES.items.map(starletsRoofDishCollider),
]);

// Two selected visible roof dishes from Aug2024. Sizes/tilts/mount placement
// are estimates; no operator, frequency, active service or hidden wiring claimed.
export const STARLETS_ROOF_DISHES={sourceId:314034328,referenceId:'starlets-south-stepped-2024',poleRadius:.035,poleHeight:.38,centreAboveRoof:.5,bowlDepth:.05,axisOut:.35,axisTangent:.75,axisUp:Math.sqrt(1-.35*.35-.75*.75),placementEstimated:true,dimensionsEstimated:true,currentAppearanceAccepted:false,items:[{id:'selected-west-dish',u:.78,inset:1.3,radius:.28},{id:'selected-east-dish',u:.49,inset:1.3,radius:.42}]};
export function starletsFrontagePoint(u,out){const b=STARLETS_SOUTH_BUILDINGS[0],a=b.rings[0][b.frontFace],z=b.rings[0][(b.frontFace+1)%(b.rings[0].length-1)],sx=111320*Math.cos(a[1]*Math.PI/180),dx=(z[0]-a[0])*sx,dy=(z[1]-a[1])*111320,L=Math.hypot(dx,dy);return[a[0]+(z[0]-a[0])*u-dy/L*out/sx,a[1]+(z[1]-a[1])*u+dx/L*out/111320];}
export const starletsSelectedRoofHeight=inset=>{const b=STARLETS_SOUTH_BUILDINGS[0];return b.eaves+inset/b.upperSetback*b.roofRise;};
export function starletsRoofDishCollider(d){const b=STARLETS_SOUTH_BUILDINGS[0],a=b.rings[0][b.frontFace],z=b.rings[0][0],L=Math.hypot((z[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),(z[1]-a[1])*111320),r=d.radius,depth=r*Math.sqrt(1-STARLETS_ROOF_DISHES.axisOut**2)+STARLETS_ROOF_DISHES.bowlDepth*STARLETS_ROOF_DISHES.axisOut,roof=starletsSelectedRoofHeight(d.inset);return{id:STARLETS_SOUTH.id+':'+d.id,rings:[[[d.u-r/L,-d.inset-depth],[d.u+r/L,-d.inset-depth],[d.u+r/L,-d.inset+depth],[d.u-r/L,-d.inset+depth],[d.u-r/L,-d.inset-depth]].map(([u,out])=>starletsFrontagePoint(u,out))],minHeight:roof,height:roof+STARLETS_ROOF_DISHES.centreAboveRoof+r*Math.sqrt(1-STARLETS_ROOF_DISHES.axisUp**2),noDoor:true};}
