import {env} from 'cloudflare:workers';
import {canBuyAtMappedVenue} from '../../public/game/venue-shopping.js';
import {mapAssetPath} from '../../public/game/map-release.js';
let venues:Promise<Array<{name:string;type:string;lng:number;lat:number}>>|undefined;
export async function canShopHere(item:unknown,player:unknown){
 venues??=(async()=>{if(!env.MAP_ASSETS)throw Error('Map assets unavailable');const response=await env.MAP_ASSETS.fetch('https://localhost'+mapAssetPath('places.json'));if(!response.ok)throw Error('Places unavailable');return response.json() as Promise<Array<{name:string;type:string;lng:number;lat:number}>>})().catch(error=>{venues=undefined;throw error});
 return canBuyAtMappedVenue(item,player,await venues);
}
