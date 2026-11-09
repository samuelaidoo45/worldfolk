import {ACTIVE_MAP_RELEASE} from './map-release.js';
// Gameplay envelope, not certification of current legal MMDA boundaries.
const [west,south,east,north]=ACTIVE_MAP_RELEASE.bounds;
export const ACCRA_BOUNDS=Object.freeze({west,south,east,north});
export const inAccra=(lng,lat)=>Number.isFinite(lng)&&Number.isFinite(lat)&&lng>=ACCRA_BOUNDS.west&&lng<=ACCRA_BOUNDS.east&&lat>=ACCRA_BOUNDS.south&&lat<=ACCRA_BOUNDS.north;
