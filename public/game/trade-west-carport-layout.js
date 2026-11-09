import {TRADE_CARPORT as site} from './trade-west-carport-data.js';
import {offsetMetres} from './motion.js';
// Bilinear selected roof controls: u west→east, v north→south. All heights metres.
export function carportPoint(u, v, height) {
  const [nw,ne,se,sw] = site.rings[0];
  return [0,1].map(k => (1-v)*((1-u)*nw[k]+u*ne[k])+v*((1-u)*sw[k]+u*se[k])).concat(height);
}
export const carportRoofHeight = u => site.westEaves + (site.eastEaves-site.westEaves)*u;
export const CARPORT_SUPPORTS = site.frameStations.flatMap(v => site.supportFeet.map(u => ({
  from:carportPoint(u,v,0), to:carportPoint(site.supportApex,v,carportRoofHeight(site.supportApex)-site.roofThickness)
})));
const closed = points => [...points,points[0]];
function supportStrip(a,b,radius) {
  const east=(b[0]-a[0])*111320*Math.cos(site.position[1]*Math.PI/180),north=(b[1]-a[1])*111320;
  const length=Math.hypot(east,north),x=east/length,y=north/length;
  return closed([offsetMetres(a,-x*radius+y*radius,-y*radius-x*radius),offsetMetres(b,x*radius+y*radius,y*radius-x*radius),offsetMetres(b,x*radius-y*radius,y*radius+x*radius),offsetMetres(a,-x*radius-y*radius,-y*radius+x*radius)]);
}
// Built once, shared with nearby building physics; no frame-loop geometry work.
export const CARPORT_COLLIDERS = [
  ...Array.from({length:site.collisionSegments},(_,i) => {
    const u=i/site.collisionSegments,w=(i+1)/site.collisionSegments;
    return {id:site.id+':roof:'+i,rings:[closed([carportPoint(u,0),carportPoint(w,0),carportPoint(w,1),carportPoint(u,1)].map(p=>p.slice(0,2)))],minHeight:carportRoofHeight(u)-site.roofThickness-.01,height:carportRoofHeight(w)+.01,noDoor:true};
  }),
  ...CARPORT_SUPPORTS.flatMap((support,index) => Array.from({length:site.collisionSegments},(_,i) => {
    const lerp=t=>support.from.map((v,k)=>v+(support.to[k]-v)*t),a=lerp(i/site.collisionSegments),b=lerp((i+1)/site.collisionSegments),r=site.supportRadius*1.25;
    return {id:site.id+':support:'+index+':'+i,rings:[supportStrip(a,b,r)],minHeight:Math.max(0,a[2]-r),height:b[2]+r,noDoor:true};
  }))
];
export const tradeCarportColliders = () => CARPORT_COLLIDERS;
