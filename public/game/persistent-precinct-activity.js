import {PRECINCT_ACTIVITIES} from './precinct-life.js';
import {distanceMetres} from './motion.js';

const kinds = new Set(['sit', 'photo', 'watch', 'dance']);
const activities = new Map(PRECINCT_ACTIVITIES.filter(a => kinds.has(a.kind)).map(a => [a.id, a]));

// Save stable catalogue identity only. Pose, position and floor remain owned by
// the reviewed place data rather than a client-supplied animation or coordinate.
export function persistentPrecinctActivities() { return [...activities.values()]; }

export function persistentPrecinctActivity(id) {
  return typeof id === 'string' && id.length <= 100 ? activities.get(id) || null : null;
}

export function precinctActivityStartError(spot, player, life) {
  if (!spot) return 'Choose a marked outdoor activity';
  if (life.explorationPending || player.driving || life.rest || life.shift || life.flight || life.transit) {
    return 'Finish your current activity and approach on foot';
  }
  if ((life.health ?? 100) <= 0 || life.arrested) return 'Restart at home to continue';
  const point = [player.pos_lng, player.pos_lat];
  if (!point.every(Number.isFinite) || !Number.isFinite(life.elevation ?? 0) || distanceMetres(point, spot.position) > .4
    || Math.abs((life.elevation ?? 0) - spot.elevation) >= .1) return 'Move onto the marked activity ring';
  return null;
}

export function restoredPrecinctActivity(saved, position, elevation = 0) {
  if (!saved || !Number.isSafeInteger(saved.startedAt) || saved.startedAt <= 0) return null;
  const spot = persistentPrecinctActivity(saved.id);
  if (!spot || !Array.isArray(position) || position.length !== 2 || !position.every(Number.isFinite)
    || !Number.isFinite(elevation) || distanceMetres(position, spot.position) > .4
    || Math.abs(elevation - spot.elevation) >= .1) return null;
  return {...spot, persistent: true, persistedStartedAt: saved.startedAt};
}

export function peerPrecinctActivity(player) {
  if (player.driving) return null;
  return restoredPrecinctActivity({id:player.activityId,startedAt:1},[player.lng,player.lat],player.elevation||0);
}

// Distant peers animate less often than the render loop. Retain only their last
// animation-relative bob; never add the world floor again on skipped frames.
export function groundPeerActor(item, elevation, offset, animated) {
  if (animated) item.poseBob = item.model.group.position.y;
  item.model.group.position.y = (item.poseBob || 0) + elevation + offset;
}
