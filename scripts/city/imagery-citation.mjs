const fail=message=>{throw Error('Imagery citation: '+message);};
function day(value,label){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))fail('invalid '+label);
 const stamp=Date.parse(value+'T00:00:00Z');
 if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==value)fail('invalid '+label);
 return stamp;
}
export function auditImageryCitation(attributes,reviewedOn,preferCaptureWithinDays=365){
 if(!attributes||typeof attributes!=='object'||!Number.isInteger(preferCaptureWithinDays)||preferCaptureWithinDays<1||preferCaptureWithinDays>3650)fail('bounded citation/policy required');
 const review=day(reviewedOn,'review date');let integerDate=null,epochDate=null;
 if(attributes.SRC_DATE!=null&&![0,99999].includes(attributes.SRC_DATE)){
  const raw=String(attributes.SRC_DATE);if(!Number.isInteger(attributes.SRC_DATE)||!/^\d{8}$/.test(raw))fail('invalid source calendar date');
  integerDate=raw.slice(0,4)+'-'+raw.slice(4,6)+'-'+raw.slice(6);day(integerDate,'capture date');
 }
 if(attributes.SRC_DATE2!=null&&![0,99999].includes(attributes.SRC_DATE2)){
  if(!Number.isSafeInteger(attributes.SRC_DATE2)||attributes.SRC_DATE2<0||attributes.SRC_DATE2>8640000000000000)fail('invalid source epoch date');
  epochDate=new Date(attributes.SRC_DATE2).toISOString().slice(0,10);day(epochDate,'capture date');
 }
 if(integerDate&&epochDate&&integerDate!==epochDate)fail('source capture dates disagree');
 const capturedOn=integerDate||epochDate,stamp=capturedOn?day(capturedOn,'capture date'):null;
 if(stamp!==null&&stamp>review)fail('capture is after review');
 const measurement=(field,allowZero)=>{
  const value=attributes[field];if(value==null||value===99999)return null;
  if(!Number.isFinite(value)||value<(allowZero?0:.001)||value>10000)fail('invalid '+field);
  return value;
 };
 const ageDays=stamp===null?null:(review-stamp)/86400000;
 return {capturedOn,publishedOn:null,uploadedOn:null,reviewedOn,ageDays,
  recentConfirmedCapture:ageDays===null?null:ageDays<=preferCaptureWithinDays,
  sourceResolutionMetres:measurement('SRC_RES',false),sourceAccuracyMetres:measurement('SRC_ACC',true),
  releaseLabel:typeof attributes.ReleaseName==='string'?attributes.ReleaseName:null,
  captureDateNotReleaseOrReview:true,sourcePositionSurveyVerified:false,currentConditionAccepted:false};
}
export function projectCachedTilePoint(position,frame){
 if(!Array.isArray(position)||position.length!==2||!position.every(Number.isFinite)||Math.abs(position[0])>180||Math.abs(position[1])>=85.05112878
  ||!frame||frame.kind!=='web-mercator-cached-display-tiles'||!Number.isInteger(frame.level)||frame.level<0||frame.level>23
  ||frame.tileSize!==256||!Array.isArray(frame.originTile)||frame.originTile.length!==2||frame.originTile.some(v=>!Number.isInteger(v)||v<0||v>=2**frame.level))fail('bounded cached-tile georeference required');
 const n=2**frame.level,[lon,lat]=position;
 return [((lon+180)/360*n-frame.originTile[0])*256,((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n-frame.originTile[1])*256];
}
