import {CITY_PLACES} from './city-places.js';

// Shared public map/activity anchors. Specific interior doors, property access
// and terminal boarding points keep their separate authoritative checks.
// Build once, never survey/search the city in a movement or rendering loop.
export const PUBLIC_PLACE_COORDS = Object.freeze(Object.assign(Object.create(null),
  Object.fromEntries(CITY_PLACES.map(place => [place.id, Object.freeze([place.lng, place.lat])]))));

export function publicPlacePosition(id) {
  return typeof id === 'string' && Object.hasOwn(PUBLIC_PLACE_COORDS, id)
    ? [...PUBLIC_PLACE_COORDS[id]] : null;
}
