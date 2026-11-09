import {MINISTRIES_COURTYARD,ministriesRoadsidePoint,courtyardWestPoint} from './ministries-courtyard-data.js';

// Selected exterior viewpoint outside the authored fence. Ground elevation0 is
// the existing shared floor, not acceptance of the held pavement or estate access.
export const MINISTRIES_PUBLIC_VISIT={
 id:'ministries-courtyard-public-visit',site:'ministries-courtyard',
 name:'Raised Ministries courtyard exterior',
 aliases:["Ministry of Women & Children's Affairs",'Raised timber courtyard','Liberia Road courtyard exterior'],
 sourceId:MINISTRIES_COURTYARD.sourceId,position:ministriesRoadsidePoint(0,23.2),
 target:courtyardWestPoint(.5),elevation:0,emoji:'📷',type:'attraction',area:'Osu · Ministries roadside',
 text:'Take in the raised timber frontage from Liberia Road. Stay on the roadside for this view.',
 ambientVisitors:false,accessScope:'selected-public-roadside-exterior',
 placementEstimated:true,currentAppearanceAccepted:false,publicAdmissionGranted:false,
 referenceIds:[MINISTRIES_COURTYARD.referenceIds[0]],legacyAliasNotCurrentTenant:true,
};
export const MINISTRIES_PUBLIC_ACTIVITIES=[{
 id:'ministries-courtyard-photo',kind:'photo',label:'Photograph the raised courtyard exterior',
 position:ministriesRoadsidePoint(-2.2,23.2),target:courtyardWestPoint(.5),elevation:0,
 sourceId:MINISTRIES_COURTYARD.sourceId,accessScope:'selected-public-roadside-exterior',
 placementEstimated:true,publicAdmissionGranted:false,
 text:'Frame the timber frontage from the roadside. Choose Stop activity when you are ready to continue.',
}];
