import {SKY_SITES} from './senchi-skyline-data.js';
import {BOUND_SITES,BOUND_GROUNDS} from './airport-bound-data.js';
import {AREA_SITES} from './mahama-neighbourhood-data.js';
import {POLO_SITES} from './polo-senchi-data.js';
import {MAHAMA_SITES} from './mahama-bypass-data.js';
import {BUSINESS_SITES} from './airport-business-data.js';
import {AIRPORT_CITY_SITES} from './airport-city-data.js';
import {KOFI_SITES} from './kofi-annan-data.js';
import {NEIGHBOUR_SITES} from './villaggio-neighbours-data.js';
import {CIVIC_SITES} from './independence-neighbourhood-data.js';

// Immutable geometry, with no behaviour closure or an explicitly restored
// material-only pool pulse. Vehicle/venue actors keep their authored paths.
// The 24 October moving-route capture identified these remaining synchronous
// builders (Regus ~617 ms, corridor ~4.5 s). Their closures are absent/no-op;
// transfer tests preserve the complete geometry and materials, not lower detail.
// Civic exteriors also have no behaviour closure. In particular, the stadium's
// seating/structure build measured ~572 ms on the gameplay main thread. Nearby
// visitors, activities and collision remain owned by their existing systems.
export const WORKER_STATIC_LANDMARKS=new Set(['parliament-state-house','accra-conference-centre','geese-park-entrance','geese-park-frontage','castle-eastern-frontage','osu-castle','villaggio-vista',
 'regus-kofi-annan','airport-city-streets','airport-view-hotel','shangri-la-frontages',
 'regent-liberation-frontage','mall-spintex-frontage','tetteh-quarshie-interchange','spanner-footbridge',
 'the-signature','the-gallery','ghud-park',
 ...[SKY_SITES,BOUND_SITES,BOUND_GROUNDS,AREA_SITES,POLO_SITES,MAHAMA_SITES,BUSINESS_SITES,AIRPORT_CITY_SITES,KOFI_SITES,NEIGHBOUR_SITES,CIVIC_SITES].flat().map(site=>site.id)]);
