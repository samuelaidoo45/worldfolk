import {DEFAULT_RIDE_SPEED,nextRideSpeed} from './ride-speed.js';
import {JOBS} from './life-catalog.js';
import {interiorKind} from './venue-layouts.js';
import {routeOnRoads,searchMapPlaces} from './map-services.js';
import {distanceMetres,projectOnSegment} from './motion.js';
const empty={type:'FeatureCollection',features:[]};
export function routeProgress(coordinates,position){
  let best={distance:Infinity,along:0},total=0;
  for(let i=0;i<coordinates.length-1;i++){const length=distanceMetres(coordinates[i],coordinates[i+1]),p=projectOnSegment(position,coordinates[i],coordinates[i+1]);if(p.distance<best.distance)best={...p,along:total+length*p.t};total+=length}
  return {...best,total,remaining:Math.max(0,total-best.along)};
}
export function createNavigation({map,places,getPosition,getMode,onSelect,onAutoStart,onSkip,routeService=routeOnRoads}){
  let route=null,destination=null,open=false,requestId=0,controller=null,lastUpdate=0,arrived=false,routeMode=null,autoDriving=false,autoRate=DEFAULT_RIDE_SPEED,autoBusy=false,stopReason='';
  const button=document.createElement('button');button.id='destinationsButton';button.className='destinations-button';button.textContent='N · Destinations';document.getElementById('roamHud').appendChild(button);
  const panel=document.createElement('section');panel.className='destination-panel hidden';panel.setAttribute('aria-label','Choose a destination');panel.innerHTML='<div class="destination-heading"><div><small>EXPLORE ACCRA</small><h2>Where are we going?</h2></div><button aria-label="Close destinations">×</button></div><input type="search" aria-label="Find a destination" placeholder="Find a neighbourhood or place…"><select aria-label="Destination category" class="destination-category"><option value="all">All places</option><option value="work">Work · earn money</option><option value="food">Restaurants & cafés</option><option value="worship">Churches & mosques</option><option value="shopping">Markets & malls</option><option value="education">Schools & universities</option><option value="leisure">Stadiums, beaches & culture</option></select><div class="destination-list"></div><p>Walking routes avoid motorways. Cross roads carefully; switch to driving directions when you enter your car.</p>';document.getElementById('roamHud').appendChild(panel);
  const travelMode=document.createElement('select');travelMode.className='destination-travel-mode';travelMode.setAttribute('aria-label','Driving travel mode');travelMode.innerHTML='<option value="auto">Auto-drive · fast-forward 4×</option><option value="manual">Drive myself · directions only</option><option value="skip">Skip to arrival in my vehicle</option>';panel.querySelector('input').after(travelMode);
  const card=document.createElement('section');card.className='navigation-card hidden';card.setAttribute('aria-label','Route guidance');card.setAttribute('aria-live','polite');card.innerHTML='<div><span class="nav-arrow">↗</span><div><strong class="nav-title"></strong><p class="nav-instruction"></p><small class="nav-distance"></small></div><button class="nav-cancel" aria-label="Cancel route">×</button></div><button class="nav-retry hidden">Recalculate route</button>';document.getElementById('roamHud').appendChild(card);
  const autoButton=document.createElement('button');autoButton.className='nav-auto hidden';autoButton.textContent='Auto-drive';autoButton.setAttribute('aria-pressed','false');card.append(autoButton);
  function stopAuto(message){autoDriving=false;stopReason=message||'';autoButton.textContent='Auto-drive';autoButton.setAttribute('aria-pressed','false');if(message)instruction.textContent=message;}
  const driveTools=document.createElement('div');driveTools.className='nav-drive-tools hidden';card.append(driveTools);
  const rateButton=document.createElement('button'),skipButton=document.createElement('button');rateButton.textContent=`Speed ${autoRate}×`;skipButton.textContent='Skip to arrival';driveTools.append(rateButton,skipButton);
  function drivingControls(){travelMode.hidden=getMode()!=='drive';const visible=!!route&&getMode()==='drive';autoButton.classList.toggle('hidden',!visible);driveTools.classList.toggle('hidden',!visible);autoButton.disabled=rateButton.disabled=skipButton.disabled=autoBusy}
  async function startAuto(){if(!route||getMode()!=='drive'||autoBusy)return;autoBusy=true;drivingControls();try{const id=requestId;if(await onAutoStart?.(autoRate)&&id===requestId&&getMode()==='drive'){stopReason='';autoDriving=true;autoButton.textContent='Pause auto-drive';autoButton.setAttribute('aria-pressed','true')}}finally{autoBusy=false;drivingControls()}}
  autoButton.onclick=async()=>{if(!route||getMode()!=='drive'||autoBusy)return;if(autoDriving){stopAuto('Auto-drive paused');return}await startAuto();autoButton.blur()};
  rateButton.onclick=async()=>{if(autoBusy)return;const next=nextRideSpeed(autoRate);autoBusy=true;drivingControls();try{if(!autoDriving||await onAutoStart?.(next)){autoRate=next;rateButton.textContent=`Speed ${autoRate}×`}}finally{autoBusy=false;drivingControls();rateButton.blur()}};
  skipButton.onclick=async()=>{if(!route||!destination||getMode()!=='drive'||autoBusy)return;autoBusy=true;stopAuto();drivingControls();skipButton.textContent='Arriving…';const id=requestId;try{if(await onSkip?.(destination)&&id===requestId){arrived=true;instruction.textContent='Arrived · press F to park'}}finally{autoBusy=false;skipButton.textContent='Skip to arrival';drivingControls()}};

  const title=card.querySelector('.nav-title'),instruction=card.querySelector('.nav-instruction'),distance=card.querySelector('.nav-distance'),arrow=card.querySelector('.nav-arrow'),retry=card.querySelector('.nav-retry');
  async function drawList(){const q=panel.querySelector('input').value.trim().toLowerCase(),list=panel.querySelector('.destination-list');list.replaceChildren();const position=getPosition();let matches=places.filter(p=>`${p.name} ${p.area} ${p.type}`.toLowerCase().includes(q));if(q.length>=2){try{const extra=await searchMapPlaces(q);if(q!==panel.querySelector('input').value.trim().toLowerCase())return;const names=new Set(matches.map(p=>p.name.toLowerCase()));matches.push(...extra.filter(p=>!names.has(p.name.toLowerCase())).map(p=>({...p,area:p.detail,emoji:'📍'})))}catch{}}const category=panel.querySelector('.destination-category').value;matches=matches.filter(p=>{const kind=interiorKind(p);return category==='all'||category==='work'&&JOBS.some(j=>j.place===p.id)||category==='food'&&['restaurant','cafe','nightclub'].includes(kind)||category==='worship'&&['church','mosque'].includes(kind)||category==='shopping'&&['market','mall','shop'].includes(kind)||category==='education'&&['classroom','campus'].includes(kind)||category==='leisure'&&['stadium','beach','gallery','theatre','civic'].includes(kind)});if(position)matches.sort((a,b)=>distanceMetres(position,[a.lng,a.lat])-distanceMetres(position,[b.lng,b.lat]));list.replaceChildren();for(const p of matches){const b=document.createElement('button');const name=document.createElement('strong'),detail=document.createElement('small');name.textContent=`${p.emoji} ${p.name}`;detail.textContent=position?`${(distanceMetres(position,[p.lng,p.lat])/1000).toFixed(1)} km · ${p.area}`:p.area;const jobs=JOBS.filter(j=>j.place===p.id);if(jobs.length)detail.textContent+=` · Jobs from ₵${Math.min(...jobs.map(j=>j.wage))}/shift`;b.append(name,detail);b.onclick=()=>to(p,getMode()==='drive'?travelMode.value:'manual');list.appendChild(b)}if(!list.children.length)list.textContent='No matching destination. Select another place on the city map.'}
  function toggle(value=!open){open=value;panel.classList.toggle('hidden',!open);if(open){drivingControls();drawList();panel.querySelector('input').focus()}else panel.querySelector('input').blur()}
  button.onclick=()=>toggle();panel.querySelector('button').onclick=()=>toggle(false);panel.querySelector('input').oninput=drawList;panel.querySelector('.destination-category').onchange=drawList;
  function ensureLine(){if(!map.getSource('accralife-route'))map.addSource('accralife-route',{type:'geojson',data:empty});if(!map.getLayer('accralife-route-line'))map.addLayer({id:'accralife-route-line',type:'line',source:'accralife-route',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ffd366','line-width':['interpolate',['linear'],['zoom'],12,3,18,7,22,14],'line-opacity':.92}})}
  async function to(place,travel='manual'){
    stopAuto();autoButton.classList.add('hidden');driveTools.classList.add('hidden');destination=place;routeMode=getMode()==='drive'?'driving':'walking';route=null;arrived=false;toggle(false);onSelect?.();card.classList.remove('hidden');title.textContent=place.name;instruction.textContent='Finding a safe route…';distance.textContent='';retry.classList.add('hidden');arrow.textContent='↗';controller?.abort();controller=new AbortController();const id=++requestId;
    try{ensureLine();map.getSource('accralife-route').setData(empty);const start=getPosition();if(!start)throw new Error('Enter the city before choosing a route.');const data=await routeService(start,[place.lng,place.lat],routeMode,controller.signal);
      if(id!==requestId)return;if(data.code!=='Ok'||!data.routes?.[0])throw new Error('No route is available. Try another destination.');
      const result=data.routes[0];const coords=result.geometry?.coordinates;if(!Array.isArray(coords)||coords.length<2)throw new Error('No road route was returned.');
      let along=0;const steps=[];for(const leg of result.legs||[])for(const step of leg.steps||[]){steps.push({at:along,instruction:step.maneuver?.instruction||'Follow the road',modifier:step.maneuver?.modifier||'',type:step.maneuver?.type});along+=step.distance||0}
      route={coordinates:coords,steps};autoButton.classList.toggle('hidden',getMode()!=='drive');map.getSource('accralife-route').setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coords}});update(performance.now(),true);if(travel==='auto'){autoRate=DEFAULT_RIDE_SPEED;rateButton.textContent=`Speed ${autoRate}×`;await startAuto()}else if(travel==='skip')await skipButton.onclick();
    }catch(error){if(id!==requestId)return;instruction.textContent=error.name==='AbortError'?'Directions timed out. Try again.':error.message;distance.textContent='';retry.classList.remove('hidden')}
  }
  function cancel(){stopAuto();requestId++;controller?.abort();route=null;destination=null;arrived=false;card.classList.add('hidden');map.getSource('accralife-route')?.setData(empty)}
  card.querySelector('.nav-cancel').onclick=cancel;retry.onclick=()=>destination&&to(destination);
  function update(now,force=false){
    drivingControls();
    if(getMode()!=='drive'&&autoDriving)stopAuto();
    if(destination&&['walk','drive'].includes(getMode())&&routeMode!==(getMode()==='drive'?'driving':'walking')){to(destination);return}
    if(!route||!getPosition()||!force&&now-lastUpdate<400)return;
    lastUpdate=now;
    const p=routeProgress(route.coordinates,getPosition()),end=route.coordinates.at(-1);
    arrived=p.remaining<45&&distanceMetres(getPosition(),end)<24;
    title.textContent=destination.name;
    retry.classList.toggle('hidden',arrived||p.distance<35&&!/blocked|Off route/.test(stopReason));
    const next=route.steps.find(s=>s.at>p.along+6)||route.steps.at(-1);
    arrow.textContent=arrived?'✓':next?.modifier.includes('left')?'↰':next?.modifier.includes('right')?'↱':'↑';
    instruction.textContent=autoDriving?`Auto-driving ${autoRate}× · steer or brake to take over`
      :arrived?(getMode()==='drive'?'Arrived · stop and press F to park':'Arrived · explore on foot')
      :stopReason||(p.distance>35?'Return to the gold route or recalculate':next?.instruction||'Follow the gold route');
    distance.textContent=arrived?'Destination reached':`${p.remaining>=1000?(p.remaining/1000).toFixed(1)+' km':Math.round(p.remaining)+' m'} remaining${getMode()==='walk'?' · F near your car to drive':''}`;
  }
  return {toggle,to,cancel,update,stopAuto,get autoRate(){return autoRate},get autoDriving(){return autoDriving},get isOpen(){return open},get coordinates(){return route?.coordinates||[]},get destination(){return destination},get arrived(){return arrived}};
}
