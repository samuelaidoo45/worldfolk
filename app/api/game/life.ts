import {mapIdentity} from '../../../public/game/map-release.js';
import {persistentPrecinctActivity,precinctActivityStartError} from '../../../public/game/persistent-precinct-activity.js';
import {assertSavedMap,savedMapIdentity,stampSavedMapLife,savedMapCompatible} from '../../../public/game/map-save.js';
import {FRONTAGE_PLACE,atFrontageCounter} from '../../../public/game/mall-frontage-data.js';
import {MALL_TERMINAL,TERMINAL_SERVICES,terminalBoardingPoint,terminalDeparture} from '../../../public/game/mall-terminal-data.js';
import {PUBLIC_PLACE_COORDS} from '../../../public/game/place-coordinates.js';
import {CASUAL_OUTFITS} from '../../../public/game/outfit-catalog.js';
import {inAccra} from '../../../public/game/map-region.js';
import {EXPERIENCES,shiftCanMove,canUseVehicle,taskSeconds,workStep,workReady,restoreWorkVehicle,jobPay} from '../../../public/game/work-catalog.js';
import {MAX_RIDE_PROGRESS_SPEED} from '../../../public/game/ride-speed.js';
import {canShopHere} from '../../../server/maps/venues';
import {routePoint} from '../../../public/game/transit.js';
import {STREET_SERVICES,exchangeMoMo} from '../../../public/game/street-services.js';
import {roadRoute,type Ride} from './ride';
import {rideFare} from '../../../public/game/life-catalog.js';
import {pedestrianDamage} from '../../../public/game/street-safety.js';
import transit from '../../../public/game/transit-routes.json';
import {crashDamage} from '../../../public/game/motion.js';
import {GOODS,HOMES,JOBS,TERMINALS,propertyId} from '../../../public/game/life-catalog.js';
export type LifePlayer={id:string;name:string;life_json:string;revision:number;money:number;energy:number;hunger:number;fun:number;social:number;hygiene:number;xp:number;jobs_done:number;job:string;place_id:string;pos_lng:number|null;pos_lat:number|null;driving:number;last_move_at:number;last_action_at:number};
type Flight={mapRelease?:{id:string;sourceSha256:string};from:string;to:string;startedAt:number;endsAt:number};
type WorkShift={jobId:string;endsAt:number;drove?:boolean;version?:number;id?:string;step?:number;nextTaskAt?:number;vehicle?:string;previousVehicle?:string};
type Life={precinctActivity?:{id:string;startedAt:number}|null;mapRelease:{id:string;sourceSha256:string};elevation?:number;rest:{kind:'sleep'|'relax';placeId:string;startedAt:number}|null;explorationPending?:boolean;startPlaceId?:string|null;autoDriveRate:number;lastDriveSkipAt:number;career:Record<string,{shifts:number;earned:number}>;lastServiceAt:number;wanted:number;arrested:boolean;arrests:number;lastTheftAt:number;momo:number;health:number;deaths:number;lastTrafficHitAt:number;lastVitalAt:number;lastCrashAt:number;drivingSince:number;transit:Ride|null;home:string;inventory:Record<string,number>;vehicles:string[];vehicle:string;properties:string[];job:string|null;shift:WorkShift|null;flight:Flight|null;outfit:string|null;device?:string|null;furnished:string[]};
export function readLife(p:LifePlayer):Life {let saved;try{saved=JSON.parse(p.life_json||'{}')}catch{saved={}}if(!saved||typeof saved!=='object'||Array.isArray(saved))saved={};return {mapRelease:savedMapIdentity(saved),precinctActivity:null,rest:null,autoDriveRate:1,lastDriveSkipAt:0,career:{},lastServiceAt:0,wanted:0,arrested:false,arrests:0,lastTheftAt:0,momo:0,health:100,deaths:0,lastTrafficHitAt:0,lastVitalAt:0,lastCrashAt:0,drivingSince:0,transit:null,home:'starter',inventory:{},vehicles:['car'],vehicle:'car',properties:['starter'],job:null,shift:null,flight:null,outfit:null,furnished:[],...saved}}
export function lifeView(p:LifePlayer){const life=readLife(p);return {...life,homeId:propertyId(p.id,life.home),homeName:HOMES.find(h=>h.id===life.home)?.name,apartment:p.id.slice(0,6).toUpperCase()}}
export const metres=(a:number[],b:number[])=>Math.hypot((a[0]-b[0])*111320*Math.cos(a[1]*Math.PI/180),(a[1]-b[1])*111320);
const publicCoords=PUBLIC_PLACE_COORDS;
const here=(p:LifePlayer,place:string)=>place===FRONTAGE_PLACE.id?atFrontageCounter(p):!p.driving&&!!publicCoords[place]&&metres([p.pos_lng??-.1949,p.pos_lat??5.5682],publicCoords[place])<=85;
const fail=(message:string,status=400)=>Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});
export async function propertyInfo(db:D1Database,id:string){const match=/^p_([a-f0-9-]{36})_([a-z-]+)$/.exec(id);if(!match)return null;const owner=await db.prepare('SELECT *, (SELECT username FROM accounts WHERE player_id=players.id) AS handle FROM players WHERE id=?').bind(match[1]).first<LifePlayer>();const home=HOMES.find(h=>h.id===match[2]);if(!owner||!home||!readLife(owner).properties.includes(home.id))return null;return {id,ownerId:owner.id,ownerName:owner.name,home,coords:[home.lng,home.lat] as [number,number]}}
export async function canEnter(db:D1Database,p:LifePlayer,id:string){const property=await propertyInfo(db,id);if(!property)return false;if(property.ownerId===p.id)return true;return !!await db.prepare('SELECT id FROM property_invites WHERE property_id=? AND guest_id=? AND expires_at>? LIMIT 1').bind(id,p.id,Date.now()).first()}
export async function residences(db:D1Database,ownerId?:string){const rows=await db.prepare('SELECT id,name,life_json FROM players WHERE id=? UNION ALL SELECT id,name,life_json FROM (SELECT id,name,life_json FROM players WHERE id!=? ORDER BY last_seen_at DESC LIMIT 60)').bind(ownerId||'',ownerId||'').all<LifePlayer>();return rows.results.flatMap(p=>readLife(p).properties.map(id=>{const h=HOMES.find(h=>h.id===id);return h?{...h,id:propertyId(p.id,id),ownerId:p.id,ownerName:p.name,name:`${p.name} · ${h.name}`} :null}).filter(Boolean))}
async function hash(code:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code)))).map(x=>x.toString(16).padStart(2,'0')).join('')}
export async function handleLife(db:D1Database,p:LifePlayer,input:Record<string,unknown>,view:(p:any)=>unknown):Promise<Response|null>{
 assertSavedMap(p.life_json);
 const type=String(input.type),life=stampSavedMapLife(readLife(p)) as Life,now=Date.now();
 const kinds=['precinct-activity-start','precinct-activity-end','outfit-change','rest-end','drive-speed','drive-skip','momo','buy','consume','equip','furnish','vehicle-select','job-apply','shift-start','work-task','experience-buy','shift-complete','shift-cancel','property-buy','home-set','pass-create','pass-redeem','pass-revoke','flight-book','flight-arrive','cook-inventory','vitals','crash','respawn','recover','terminal-board','ride-book','ride-progress','ride-skip','ride-exit','ride-social','bus-board','bus-arrive','traffic-hit'];
 if(!kinds.includes(type))return null;
 if((life.health<=0||life.arrested)&&!['precinct-activity-end','respawn','vitals'].includes(type))return fail('Restart at home to continue');
 if(life.transit&&!['precinct-activity-end','respawn','bus-arrive','ride-progress','ride-skip','ride-exit','ride-social','vitals'].includes(type))return fail('Your bus is travelling');
 if(life.flight&&!['precinct-activity-end','respawn','flight-arrive','vitals'].includes(type))return fail('Finish your flight before doing this');
 const next={...p};let event='',extra:Record<string,unknown>={};
 async function homeAccess(){const property=await propertyInfo(db,p.place_id);return !!property&&!p.driving&&metres([p.pos_lng??0,p.pos_lat??0],property.coords)<=85&&await canEnter(db,p,p.place_id)}
 async function save(touchAction=true){const result=await db.prepare('UPDATE players SET money=?,life_json=?,place_id=?,energy=?,hunger=?,fun=?,social=?,hygiene=?,xp=?,job=?,jobs_done=?,revision=revision+1,last_action_at=?,last_seen_at=? WHERE id=? AND revision=?').bind(next.money,JSON.stringify(life),next.place_id,next.energy,next.hunger,next.fun,next.social,next.hygiene,next.xp,next.job,next.jobs_done,touchAction?now:p.last_action_at,now,p.id,p.revision).run();if(!result.meta.changes)return fail('Your state changed. Please try again.',409);const updated=await db.prepare('SELECT *, (SELECT username FROM accounts WHERE player_id=players.id) AS handle FROM players WHERE id=?').bind(p.id).first();return Response.json({self:view(updated),event,...extra},{headers:{'Cache-Control':'no-store'}})}

 if(type==='precinct-activity-end'){
  if(!life.precinctActivity)return Response.json({self:view(p),event:'Ready to explore'},{headers:{'Cache-Control':'no-store'}});
  life.precinctActivity=null;event='Activity stopped. Continue exploring.';return save(false);
 }
 if(type==='precinct-activity-start'){
  if(life.precinctActivity)return fail('Stop your current outdoor activity first');
  const spot=persistentPrecinctActivity(input.activityId),error=precinctActivityStartError(spot,p,life);
  if(error)return fail(error);
  life.precinctActivity={id:spot.id,startedAt:now};
  // A late movement must not start an activity at the position read earlier.
  const result=await db.prepare('UPDATE players SET life_json=?,heading=?,last_seen_at=?,revision=revision+1 WHERE id=? AND revision=? AND last_move_at=? AND pos_lng=? AND pos_lat=?').bind(JSON.stringify(life),spot.heading,now,p.id,p.revision,p.last_move_at,p.pos_lng,p.pos_lat).run();
  if(!result.meta.changes)return fail('Your position changed. Approach the activity again.',409);
  const updated=await db.prepare('SELECT *, (SELECT username FROM accounts WHERE player_id=players.id) AS handle FROM players WHERE id=?').bind(p.id).first();
  return Response.json({self:view(updated),event:spot.kind==='sit'?'Seated. Choose Stand up when ready.':spot.label+' · choose Stop activity when finished.'},{headers:{'Cache-Control':'no-store'}});
 }
 if(type==='outfit-change'){
  if(life.explorationPending)return fail('Choose a starting place before using your home wardrobe');
  const outfit=CASUAL_OUTFITS.find(o=>o.id===input.outfitId);if(!outfit)return fail('Choose an outfit from your wardrobe');
  if(!p.place_id.startsWith(`p_${p.id}_`)||!await homeAccess())return fail('Enter your own home to change clothes');
  if(life.rest||life.shift)return fail('Finish your current activity before changing clothes');
  life.outfit=outfit.id;event=`Changed into ${outfit.name}`;return save(false);
 }
 if(type==='rest-end'){
  if(!life.rest)return fail('You are already standing');
  event=life.rest.kind==='sleep'?'You woke up':'You stood up';life.rest=null;life.lastVitalAt=now;return save(false);
 }
 if(type==='drive-speed'||type==='drive-skip'){
  if(!p.driving||!canUseVehicle(life)||!shiftCanMove(life.shift))return fail('Enter a vehicle before using auto-drive');
  if(type==='drive-speed'){
   const rate=Number(input.rate);if(![1,2,4,8].includes(rate))return fail('Choose 1×, 2×, 4× or 8×');
   life.autoDriveRate=rate;return save(false);
  }
  if(now-life.lastDriveSkipAt<2000)return fail('Please wait before skipping another drive',429);
  const lng=Number(input.lng),lat=Number(input.lat);
  if(!Number.isFinite(lng)||!Number.isFinite(lat)||!inAccra(lng,lat))return fail('Choose a destination inside Accra');
  let route;try{route=await roadRoute([p.pos_lng??0,p.pos_lat??0],[lng,lat])}catch{return fail('No road route to this destination. Choose a nearby street.',503)}
  const end=route.coordinates.at(-1)!,before=route.coordinates.at(-2)||end;
  const heading=(Math.atan2((end[0]-before[0])*Math.cos(end[1]*Math.PI/180),end[1]-before[1])*180/Math.PI+360)%360;
  life.lastDriveSkipAt=now;life.autoDriveRate=1;
  const result=await db.prepare('UPDATE players SET life_json=?,pos_lng=?,pos_lat=?,heading=?,last_move_at=?,last_action_at=?,last_seen_at=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(life),end[0],end[1],heading,now,now,now,p.id,p.revision).run();
  if(!result.meta.changes)return fail('Your drive changed. Please try again.',409);
  const updated=await db.prepare('SELECT *, (SELECT username FROM accounts WHERE player_id=players.id) AS handle FROM players WHERE id=?').bind(p.id).first();
  return Response.json({self:view(updated),event:'Arrived by road. Park and leave the vehicle to explore.'},{headers:{'Cache-Control':'no-store'}});
 }
 if(type==='momo'){
  if(p.driving||life.shift||!STREET_SERVICES.some(s=>metres([p.pos_lng??0,p.pos_lat??0],[s.lng,s.lat])<=45))return fail('Visit a MoMo agent on foot first');
  const result=exchangeMoMo(p.money,life.momo,Number(input.amount),String(input.operation));if(!result)return fail('Choose a valid amount within your available balance');next.money=result.cash;life.momo=result.balance;event=input.operation==='deposit'?'Game cash deposited into your MoMo balance':'Game cash withdrawn from your MoMo balance';return save();
 }
 if(type==='vitals'){
  const gap=life.lastVitalAt?Math.max(0,(now-life.lastVitalAt)/1000):0,elapsed=gap>90?0:gap;
  if(gap<15&&life.lastVitalAt)return Response.json({self:view(p)});
  life.lastVitalAt=now;
  // Rest remains safe until manually ended; it grants no repeated rewards.
  // Only active, awake sessions consume needs; offline time never drains them.
  if(life.health>0&&!life.rest){next.hunger=Math.max(0,p.hunger-elapsed/45);next.energy=Math.max(0,p.energy-elapsed/90);if(next.hunger===0)life.health=Math.max(0,life.health-elapsed/10);if(!life.health){life.deaths++;restoreWorkVehicle(life);life.shift=null}}
  return save();
 }
 if(type==='traffic-hit'||type==='crash'){event='Contact · no health lost';return save(false)}
 if(type==='recover'){if(!p.place_id.startsWith(`p_${p.id}_`)||!await homeAccess())return fail('Rest inside your own home to recover');if(life.health>=100)return fail('You are already healthy');life.health=100;event='Rested and recovered at home';return save()}
 if(type==='respawn'){
  if(life.health>0&&!life.arrested)return fail('You are still alive');life.wanted=0;life.arrested=false;life.rest=null;life.precinctActivity=null;const home=HOMES.find(h=>h.id===life.home)!;life.health=100;restoreWorkVehicle(life);life.shift=null;life.flight=null;life.transit=null;life.drivingSince=0;life.autoDriveRate=1;life.lastVitalAt=now;
  const result=await db.prepare('UPDATE players SET life_json=?,pos_lng=?,pos_lat=?,place_id=?,driving=0,energy=80,hunger=80,last_move_at=?,last_action_at=?,last_seen_at=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(life),home.lng,home.lat,propertyId(p.id,home.id),now,now,now,p.id,p.revision).run();if(!result.meta.changes)return fail('Please try again',409);const updated=await db.prepare('SELECT *, (SELECT username FROM accounts WHERE player_id=players.id) AS handle FROM players WHERE id=?').bind(p.id).first();return Response.json({self:view(updated),event:'A new day at home. Your belongings are safe.'});
 }
 if(type==='ride-social'){
  if(!life.transit)return fail('Board a vehicle first');if(now-p.last_action_at<8000)return fail('Give your fellow passenger a moment',429);
  next.social=Math.min(100,p.social+5);next.fun=Math.min(100,p.fun+2);event='You shared a conversation with a fellow passenger';return save();
 }
 if(type==='terminal-board'){
  const service=TERMINAL_SERVICES.find(s=>s.id===input.serviceId),from=[p.pos_lng??0,p.pos_lat??0];
  if(!service||input.terminalId!==MALL_TERMINAL.id)return fail('Choose a service at the mall terminal');
  if(p.driving||life.shift||life.rest||!terminalBoardingPoint(from,service))return fail('Walk to the marked boarding bay and finish your current activity first');
  const fare=rideFare(metres(service.vehiclePosition,service.destination),'trotro');if(p.money<fare)return fail(`You need ₵${fare} for this ticket`);
  if(now-p.last_action_at<2000)return fail('Please wait a moment before boarding',429);
  const gate=await db.prepare('UPDATE players SET last_action_at=? WHERE id=? AND revision=? AND last_action_at<?').bind(now,p.id,p.revision,now-2000).run();if(!gate.meta.changes)return fail('A boarding request is already being processed',429);
  const approach=terminalDeparture(service);let route;try{route=await roadRoute(approach.at(-1)!,service.destination)}catch(error){console.warn('Terminal road routing unavailable',error);return fail('This road service is unavailable. Please try again.',503)}
  if(metres(approach.at(-1)!,route.coordinates[0])>15)return fail('The terminal road connection is unavailable. Please try again.',503);
  const coordinates=[...approach,...route.coordinates.slice(1)],rideId=crypto.randomUUID(),departure=now+8000;
  life.transit={mapRelease:mapIdentity(),routeId:'pickup',rideId,kind:'trotro',vehicle:'minibus',vehicleColor:service.color,terminalId:MALL_TERMINAL.id,serviceId:service.id,destinationId:service.place,name:service.name,fare,progress:0,progressAt:departure,coordinates,startedAt:departure,endsAt:departure+(route.seconds+30)*1000};
  const waiting=await db.prepare("SELECT life_json FROM players WHERE last_seen_at>? AND place_id LIKE 'ride_%' LIMIT 50").bind(now-60000).all<LifePlayer>();
  for(const other of waiting.results){const trip=readLife(other).transit;if(savedMapCompatible(other.life_json)&&trip?.terminalId===MALL_TERMINAL.id&&trip.serviceId===service.id&&trip.startedAt>now+2000){life.transit={...trip,fare};break}}
  next.money-=fare;next.place_id=`ride_${life.transit.rideId}`;event=`Boarded bay ${service.bay} for ${service.name} · ₵${fare} in game. Departure in ${Math.ceil((life.transit.startedAt-now)/1000)} seconds.`;return save();
 }
 if(type==='ride-book'){
  const kind=input.kind==='taxi'?'taxi':input.kind==='trotro'?'trotro':null,lng=Number(input.lng),lat=Number(input.lat),from=[p.pos_lng??0,p.pos_lat??0];
  if(!kind||!Number.isFinite(lng)||!Number.isFinite(lat)||!inAccra(lng,lat))return fail('Choose a destination in Accra');
  if(p.driving||life.shift)return fail('Park or finish work before requesting pickup');
  const distance=metres(from,[lng,lat]);if(distance<100)return fail('You are already close enough to walk');
  const fare=rideFare(distance,kind);if(p.money<fare)return fail(`You need ₵${fare} for this ride`);
  if(now-p.last_action_at<2000)return fail('Please wait a moment before booking',429);
  const gate=await db.prepare('UPDATE players SET last_action_at=? WHERE id=? AND revision=? AND last_action_at<?').bind(now,p.id,p.revision,now-2000).run();if(!gate.meta.changes)return fail('A ride request is already being processed',429);
  let route;try{route=await roadRoute(from,[lng,lat])}catch{return fail('No road pickup route is available here. Try a nearby street.',503)}
  const name=String(input.name||'Your destination').slice(0,70),rideId=crypto.randomUUID();
  life.transit={mapRelease:mapIdentity(),routeId:'pickup',rideId,kind,name,fare,progress:0,progressAt:now+15000,coordinates:route.coordinates,startedAt:now+15000,endsAt:now+15000+route.seconds*1000};
  // Nearby tro-tro bookings can share a vehicle while it is waiting for departure.
  if(kind==='trotro'){
   const waiting=await db.prepare("SELECT life_json FROM players WHERE last_seen_at>? AND place_id LIKE 'ride_%' LIMIT 50").bind(now-60000).all<LifePlayer>();
   for(const other of waiting.results){const trip=readLife(other).transit,coords=trip?.coordinates;if(savedMapCompatible(other.life_json)&&trip?.kind==='trotro'&&trip.startedAt>now+3000&&coords&&metres(from,coords[0])<40&&metres([lng,lat],coords[coords.length-1])<100){life.transit={...trip,fare};break}}
  }
  next.money-=fare;next.place_id=`ride_${life.transit.rideId}`;event=`${kind==='taxi'?'Taxi':'Tro-tro'} booked · ₵${fare}. Pickup in ${Math.ceil((life.transit.startedAt-now)/1000)} seconds.`;return save();
 }
 if(type==='ride-progress'){
  const trip=life.transit,progress=Number(input.progress);if(!trip?.coordinates||trip.progress===undefined||!Number.isFinite(progress)||progress<0||progress>1)return fail('Invalid journey progress');
  const length=trip.coordinates.slice(1).reduce((sum,point,i)=>sum+metres(trip.coordinates![i],point),0),elapsed=Math.max(0,(now-(trip.progressAt||trip.startedAt))/1000);
  if(progress<trip.progress||((progress-trip.progress)*length)>elapsed*MAX_RIDE_PROGRESS_SPEED+2)return fail('Journey progress is too fast');
  if(now<(trip.progressAt||trip.startedAt)+1000)return fail('Wait for the next journey checkpoint',429);
  trip.progress=progress;trip.progressAt=now;return save(false);
 }
 if(type==='bus-board'){
  const route=transit.routes.find(r=>r.id===input.routeId);if(!route)return fail('Choose a bus route');const stop=transit.stops.find(s=>s.id===route.from)!;
  if(p.driving||life.shift||metres([p.pos_lng??0,p.pos_lat??0],[stop.lng,stop.lat])>85)return fail('Walk to this bus stop before boarding');if(p.money<route.fare)return fail('A ticket costs ₵10');
  const destination=transit.stops.find(s=>s.id===route.to)!;let detailed;try{detailed=await roadRoute([stop.lng,stop.lat],[destination.lng,destination.lat])}catch{return fail('Road routing is unavailable. Please try again.',503)}
  next.money-=route.fare;const departure=Math.ceil((now+2000)/30000)*30000;life.transit={mapRelease:mapIdentity(),routeId:route.id,startedAt:departure,endsAt:departure+detailed.seconds*1000,coordinates:detailed.coordinates,progress:0,progressAt:departure};event='Ticket purchased. Boarded the tro-tro; departure within 30 seconds.';return save();
 }
 if(type==='bus-arrive'||type==='ride-exit'||type==='ride-skip'){
  const trip=life.transit;if(type==='ride-skip'&&(!trip||input.rideId!==(trip.rideId||String(trip.startedAt))))return fail('This ride is no longer active');const route=transit.routes.find(r=>r.id===trip?.routeId);if(!trip||(!route&&!trip.coordinates)||type==='bus-arrive'&&(trip.progress===undefined?now<trip.endsAt:trip.progress<1))return fail('Your vehicle has not arrived');const to=route?transit.stops.find(s=>s.id===route.to)!:{id:trip.destinationId||'home',name:trip.name||'Your destination'},coords=trip.coordinates||route!.coordinates,point=type==='ride-exit'?routePoint(coords,trip.progress??Math.max(0,(now-trip.startedAt)/(trip.endsAt-trip.startedAt))).position:coords[coords.length-1];life.transit=null;
  const result=await db.prepare('UPDATE players SET life_json=?,pos_lng=?,pos_lat=?,place_id=?,driving=0,last_move_at=?,last_action_at=?,last_seen_at=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(life),point[0],point[1],type==='ride-exit'?'home':to.id==='ridge'?'home':to.id,now,now,now,p.id,p.revision).run();if(!result.meta.changes)return fail('Please try again',409);const updated=await db.prepare('SELECT *, (SELECT username FROM accounts WHERE player_id=players.id) AS handle FROM players WHERE id=?').bind(p.id).first();return Response.json({self:view(updated),event:type==='ride-exit'?'You left the vehicle at the roadside':`Arrived at ${to.name}`});
 }
 const item=GOODS.find(g=>g.id===input.itemId);
 if(type==='buy'){
  if(!item)return fail('Choose an item from the shop');if(!item.shops.some(shop=>here(p,shop))){if(!p.place_id.startsWith('g_'))return fail('Walk into a market or shop that sells this item');let available=false;try{available=await canShopHere(item,p)}catch{return fail('The shop directory is loading. Please retry.',503)}if(!available)return fail('Walk into a market or shop that sells this item');}
  if(life.shift)return fail('Finish or cancel your shift first');if(next.money<item.price)return fail(`You need ₵${item.price} for ${item.name}`);
  if(item.kind==='vehicle'&&life.vehicles.includes(item.id))return fail('You already own this vehicle');if((life.inventory[item.id]||0)>=99)return fail('Your bag already has enough of this item');
  next.money-=item.price;if(item.kind==='vehicle')life.vehicles.push(item.id);else life.inventory[item.id]=(life.inventory[item.id]||0)+1;event=`Bought ${item.name} for ₵${item.price}`;return save();
 }
 if(['consume','equip','furnish'].includes(type)){
  if(!item||!(life.inventory[item.id]>0))return fail('You do not own this item');
  if(type==='consume'){if(item.kind!=='food')return fail('Choose food or a drink');life.inventory[item.id]--;next.hunger=Math.min(100,p.hunger+(item.hunger||0));next.energy=Math.min(100,p.energy+(item.energy||0));event=`Enjoyed ${item.name}`}
  if(type==='equip'){if(!['clothing','device'].includes(item.kind))return fail('This item cannot be equipped');if(item.kind==='clothing'){if(!p.place_id.startsWith(`p_${p.id}_`)||!await homeAccess())return fail('Enter your own home to change clothes');if(life.rest||life.shift)return fail('Finish your current activity before changing clothes');if(life.outfit===item.id)return fail('This item is already equipped');life.outfit=item.id;}else{if(life.device===item.id)return fail('This device is already equipped');life.device=item.id;}next.fun=Math.min(100,p.fun+(item.fun||0));next.social=Math.min(100,p.social+(item.social||0));event=`Using ${item.name}`}
  if(type==='furnish'){if(item.kind!=='furniture')return fail('Choose furniture');if(!p.place_id.startsWith(`p_${p.id}_`)||!await homeAccess())return fail('Enter your own home to place furniture');if(life.furnished.includes(item.id))return fail('This furniture is already placed');life.furnished.push(item.id);life.inventory[item.id]--;event=`Placed ${item.name} in your home`}
  return save();
 }
 if(type==='cook-inventory'){if(p.driving)return fail('Leave the vehicle first');if(!await homeAccess())return fail('Use the kitchen inside an accessible home');if(!(life.inventory.groceries>0))return fail('Buy cooking ingredients at the market first');life.inventory.groceries--;life.inventory.jollof=(life.inventory.jollof||0)+2;event='Cooked two portions of jollof. Find them in your bag.';return save()}
 if(type==='vehicle-select'){if(life.shift?.vehicle)return fail('Finish your driving shift before changing vehicles');const vehicle=String(input.vehicle);if(p.driving)return fail('Park before changing vehicles');if(!life.vehicles.includes(vehicle))return fail('You do not own that vehicle');life.vehicle=vehicle;event=`Selected your ${vehicle}`;return save()}
 if(type==='job-apply'){const job=JOBS.find(j=>j.id===input.jobId);if(!job)return fail('Choose a job');if(!here(p,job.place))return fail('Visit the workplace to apply');if(life.shift)return fail('Finish your current shift');life.job=job.id;next.job=job.name;next.place_id=job.place;event=`Hired as ${job.name}. Start a shift to receive your assignment.`;return save()}
 if(type==='shift-start'){
  const job=JOBS.find(j=>j.id===life.job);if(!job||!here(p,job.place))return fail('Visit your workplace first');if(life.shift)return fail('A shift is already running');if(p.energy<job.energy+5)return fail('Rest before starting work');
  next.place_id=job.place;life.shift={jobId:job.id,id:crypto.randomUUID(),version:2,step:0,nextTaskAt:now+taskSeconds(job)*1000,endsAt:now+job.seconds*1000,vehicle:job.vehicle,previousVehicle:life.vehicle};if(job.vehicle)life.vehicle=job.vehicle;
  event=`${job.name}: ${job.steps[0].label}.${job.vehicle?' A work vehicle is available for this shift.':''}`;return save();
 }
 if(type==='work-task'){
  const shift=life.shift,job=JOBS.find(j=>j.id===shift?.jobId),task=job&&workStep(job,shift);
  if(!shift||shift.version!==2||!task||!job||input.shiftId!==shift.id||input.step!==shift.step)return fail('This task is no longer current');
  if(!here(p,task.place))return fail('Go to the task location and park first');if(now<(shift.nextTaskAt||0))return fail('Your task is still in progress');
  if(job.vehicle&&(shift.step||0)>0&&!shift.drove)return fail('Drive the work vehicle to the destination first');
  if(input.choice!==task.answer)return fail('Try again: '+task.prompt);
  shift.step=(shift.step||0)+1;shift.nextTaskAt=now+taskSeconds(job)*1000;
  event=shift.step>=job.steps.length?'Assignment complete. Collect your wages.':`Task complete. Next: ${job.steps[shift.step].label}`;return save(false);
 }
 if(type==='shift-complete'){
  const shift=life.shift,job=JOBS.find(j=>j.id===shift?.jobId);if(!shift||!job)return fail('Start a shift first');if(!workReady(job,shift,now))return fail('Complete every task and finish your shift first');
  const destination=shift.version===2?job.steps.at(-1)!.place:job.id==='driver'?'osu':job.place;
  if(!here(p,destination))return fail('Return to your last task location and park to collect pay');if((job.vehicle||job.id==='driver')&&!shift.drove)return fail('Complete the driving assignment first');
  const wage=jobPay(job,life.career),record=life.career[job.id]||{shifts:0,earned:0};life.career[job.id]={shifts:record.shifts+1,earned:record.earned+wage};restoreWorkVehicle(life);life.shift=null;next.money+=wage;next.energy=Math.max(0,p.energy-job.energy);next.hunger=Math.max(0,p.hunger-8);next.xp+=20;next.jobs_done++;event=`${job.name} shift complete. Earned ₵${wage}.`;return save();
 }
 if(type==='shift-cancel'){if(p.driving)return fail('Park before ending your shift');restoreWorkVehicle(life);life.shift=null;event='Shift cancelled. Work vehicle returned; no wage earned.';return save()}
 if(type==='experience-buy'){
  const experience=EXPERIENCES.find(e=>e.id===input.experienceId);if(!experience)return fail('Choose a service or experience');if(life.shift)return fail('Finish your shift first');if(!here(p,experience.place))return fail('Visit this venue on foot first');if(p.money<experience.price)return fail(`You need ₵${experience.price}`);if(now-life.lastServiceAt<30000)return fail('Enjoy this experience before buying another',429);
  next.money-=experience.price;next.place_id=experience.place;life.lastServiceAt=now;for(const key of ['energy','hunger','fun','social','hygiene'] as const)next[key]=Math.min(100,next[key]+(Number((experience as any)[key])||0));next.xp+=Number((experience as any).xp)||0;life.health=Math.min(100,life.health+(Number((experience as any).health)||0));event=`${experience.name} · paid ₵${experience.price}. Enjoy!`;return save();
 }
 if(type==='property-buy'){const h=HOMES.find(h=>h.id===input.homeId);if(!h||!h.price)return fail('Choose a listed home');if(life.properties.includes(h.id))return fail('You already own this home');if(p.driving||metres([p.pos_lng??0,p.pos_lat??0],[h.lng,h.lat])>85)return fail('Visit the property to purchase it');if(p.money<h.price)return fail(`This home costs ₵${h.price}`);next.money-=h.price;life.properties.push(h.id);event=`You now own ${h.name}`;return save()}
 if(type==='home-set'){const id=String(input.homeId);if(!life.properties.includes(id))return fail('Choose a home you own');life.home=id;event='Your primary home is updated';return save()}
 if(type==='pass-create'||type==='pass-revoke'){
  const id=String(input.propertyId),property=await propertyInfo(db,id);if(!property||property.ownerId!==p.id)return fail('Only the property owner can manage passes',403);
  if(type==='pass-revoke'){await db.prepare('DELETE FROM property_invites WHERE property_id=? AND owner_id=?').bind(id,p.id).run();return Response.json({event:'All guest passes for this property have been revoked.'})}
  const count=await db.prepare('SELECT COUNT(*) AS n FROM property_invites WHERE owner_id=? AND expires_at>?').bind(p.id,now).first<{n:number}>();if((count?.n||0)>=20)return fail('Revoke old passes before creating more');
  const code=crypto.randomUUID().replaceAll('-','').slice(0,16).toUpperCase();await db.prepare('INSERT INTO property_invites (id,property_id,owner_id,code_hash,expires_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),id,p.id,await hash(code),now+86400000).run();return Response.json({event:'One guest can redeem this pass. It expires in 24 hours.',pass:code,propertyId:id});
 }
 if(type==='pass-redeem'){const code=String(input.code||'').trim().toUpperCase();if(!/^[A-F0-9]{16}$/.test(code))return fail('Enter a valid invitation pass');const digest=await hash(code);const result=await db.prepare('UPDATE property_invites SET guest_id=? WHERE code_hash=? AND guest_id IS NULL AND expires_at>?').bind(p.id,digest,now).run();if(!result.meta.changes)return fail('That pass is expired or has already been used');const pass=await db.prepare('SELECT property_id FROM property_invites WHERE code_hash=? AND guest_id=?').bind(digest,p.id).first<{property_id:string}>();return Response.json({event:'Guest access granted for 24 hours from issue.',propertyId:pass?.property_id})}
 if(type==='flight-book'){
  if(life.shift)return fail('Finish or cancel your shift before travelling');const from=TERMINALS.find(t=>here(p,t.id)),to=TERMINALS.find(t=>t.id===input.destination);if(!from||!to||from.id===to.id)return fail('Visit a game air terminal and choose another terminal');if(p.money<65)return fail('A shuttle ticket costs ₵65');next.money-=65;life.flight={mapRelease:mapIdentity(),from:from.id,to:to.id,startedAt:now,endsAt:now+60000};event='Boarded the city air shuttle · 60 seconds to arrival';return save();
 }
 if(type==='flight-arrive'){
  if(!life.flight)return fail('No flight is in progress');if(now<life.flight.endsAt)return fail('The aircraft has not arrived yet');const to=TERMINALS.find(t=>t.id===life.flight!.to)!;life.flight=null;
  // The flight completion and wallet revision are committed in one conditional update.
  const result=await db.prepare('UPDATE players SET life_json=?,pos_lng=?,pos_lat=?,place_id=?,driving=0,last_move_at=?,last_seen_at=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(life),to.lng,to.lat,to.id,now,now,p.id,p.revision).run();if(!result.meta.changes)return fail('Your state changed. Please try again.',409);const updated=await db.prepare('SELECT *, (SELECT username FROM accounts WHERE player_id=players.id) AS handle FROM players WHERE id=?').bind(p.id).first();return Response.json({self:view(updated),event:`Arrived at ${to.name}`});
 }
 return null;
}
