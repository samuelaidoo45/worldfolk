import test from 'node:test';
import assert from 'node:assert/strict';
import {createNavigation} from '../public/game/navigation.js';
class Element{
 constructor(){this.children=[];this.queries=new Map();this.value='';this.classList={toggle(){},add(){},remove(){}}}
 setAttribute(){} append(...items){this.children.push(...items)}appendChild(item){this.append(item)}after(){}focus(){}blur(){}replaceChildren(){this.children=[]}
 querySelector(key){if(!this.queries.has(key))this.queries.set(key,new Element());return this.queries.get(key)}
}
test('destination auto-drive starts at 4x, manual selection stays manual and skip invokes arrival',async()=>{
 const old=globalThis.document;globalThis.document={createElement:()=>new Element(),getElementById:()=>new Element()};
 try{
 let mode='drive',rate=0,skips=0;const sources=new Map(),destination={name:'Accra Mall',lng:-.1738,lat:5.6224};
 const nav=createNavigation({map:{getSource:id=>sources.get(id),addSource:id=>sources.set(id,{setData(){}}),getLayer:()=>true},places:[],getPosition:()=>[-.1787,5.6093],getMode:()=>mode,onAutoStart:async r=>{rate=r;return true},onSkip:async p=>{assert.equal(p,destination);skips++;return true},routeService:async()=>({code:'Ok',routes:[{geometry:{coordinates:[[-.1787,5.6093],[-.1738,5.6224]]}}]})});
 await nav.to(destination,'auto');assert.equal(nav.autoDriving,true);assert.equal(rate,4);
 nav.stopAuto();assert.equal(nav.autoDriving,false);await nav.to(destination,'manual');assert.equal(nav.autoDriving,false);
 await nav.to(destination,'skip');assert.equal(skips,1);assert.equal(nav.arrived,true);
 mode='walk';await nav.to(destination,'auto');assert.equal(nav.autoDriving,false);await nav.to(destination,'skip');assert.equal(skips,1);
 nav.cancel();assert.equal(nav.coordinates.length,0);
 }finally{globalThis.document=old}
});
test('a blocked auto-drive keeps its reason and recovery control through guidance refreshes',async()=>{
 const old=globalThis.document,elements=[];
 globalThis.document={createElement:()=>{const e=new Element();elements.push(e);return e},getElementById:()=>new Element()};
 try{
  const sources=new Map(),destination={name:'Airport View Hotel',lng:-.1738,lat:5.6224};let position=[-.1787,5.6093];
  const nav=createNavigation({map:{getSource:id=>sources.get(id),addSource:id=>sources.set(id,{setData(){}}),getLayer:()=>true},places:[],getPosition:()=>position,getMode:()=>'drive',onAutoStart:async()=>true,routeService:async()=>({code:'Ok',routes:[{geometry:{coordinates:[position,[destination.lng,destination.lat]]}}]})});
  const card=elements.find(e=>e.className==='navigation-card hidden'),instruction=card.querySelector('.nav-instruction'),retry=card.querySelector('.nav-retry');
  let retryHidden=true;retry.classList.toggle=(_,hidden)=>{retryHidden=hidden};
  await nav.to(destination,'auto');
  nav.stopAuto('Road blocked · recalculate or skip arrival');
  nav.update(1000,true);nav.update(2000,true);
  assert.equal(nav.autoDriving,false);
  assert.equal(instruction.textContent,'Road blocked · recalculate or skip arrival');
  assert.equal(retryHidden,false,'recalculate is offered even while the car remains on the route');
  await card.children.find(e=>e.className==='nav-auto hidden').onclick();
  nav.update(3000,true);
  assert.equal(nav.autoDriving,true);
  assert.match(instruction.textContent,/Auto-driving 4×/);
  await nav.to(destination,'manual');nav.update(4000,true);
  assert.doesNotMatch(instruction.textContent,/blocked/,'a new journey clears the previous stop reason');
  nav.stopAuto('Road blocked · recalculate or skip arrival');position=[destination.lng,destination.lat];nav.update(5000,true);
  assert.equal(instruction.textContent,'Arrived · stop and press F to park','arrival supersedes an old stop notice');
  assert.equal(retryHidden,true);
 }finally{globalThis.document=old}
});
