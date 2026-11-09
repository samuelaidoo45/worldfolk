// Offline probe of the existing flat-ground collision contract. No WebGL,
// movement action, save write, automatic relocation or public-access approval.
import {createBuildingPhysics} from '../../public/game/building-physics.js';
import {distanceMetres} from '../../public/game/motion.js';

const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
  && p[0] >= -180 && p[0] <= 180 && p[1] >= -85 && p[1] <= 85;
class Queue {
  items = [];
  push(value) {
    let i = this.items.length; this.items.push(value);
    while (i) { const parent = (i - 1) >> 1; if (this.items[parent].score <= value.score) break; this.items[i] = this.items[parent]; i = parent; }
    this.items[i] = value;
  }
  pop() {
    const value = this.items[0], last = this.items.pop();
    if (this.items.length) {
      let i = 0;
      while (i * 2 + 1 < this.items.length) {
        let child = i * 2 + 1;
        if (child + 1 < this.items.length && this.items[child + 1].score < this.items[child].score) child++;
        if (last.score <= this.items[child].score) break;
        this.items[i] = this.items[child]; i = child;
      }
      this.items[i] = last;
    }
    return value;
  }
}

export function createEntryClearanceProbe(getScene) {
  let scene = null;
  const physics = createBuildingPhysics({queryRenderedFeatures: () => [], project: () => ({x: 0, y: 0}),
    getSource: () => ({}), querySourceFeatures: () => scene.buildings, isSourceLoaded: () => true});
  let last = null;
  async function hit(position, force = false) {
    if (!validPoint(position)) throw Error('Invalid entry probe coordinate');
    if (force || !last || distanceMetres(last, position) >= 8) {
      const next = await getScene(position);
      if (!next || next.complete !== true || !Array.isArray(next.buildings) || next.buildings.length > 100000) throw Error('Incomplete or oversized tile collision context');
      // An unreviewed source never gains v1's tile-envelope decoding shortcut.
      // Explicitly supplied features must have no tile metadata; exact native
      // ring/holes, ownership, height and authored/precinct collision still run.
      if (next.buildings.some(f => f.tile !== undefined)) throw Error('Offline collision context must use the conservative geometry path');
      scene = next; physics.refresh(position, true);
      if (physics.refreshError) throw Error('Collision context failed to refresh');
      last = [...position];
    }
    const collision = physics.collision(position, .6, 0);
    return collision ? String(collision.id) : null;
  }
  async function straightApproach(from, to) {
    if (!validPoint(from) || !validPoint(to)) throw Error('Invalid approach coordinate');
    const length = distanceMetres(from, to);
    if (length > 650) return {status: 'held', reason: 'approach-exceeds-650m-budget', accepted: false};
    const steps = Math.max(1, Math.ceil(length / .28));
    for (let i = 0; i <= steps; i++) {
      const position = from.map((v, axis) => v + (to[axis] - v) * i / steps), collider = await hit(position, i === 0);
      if (collider) return {status: 'straight-approach-blocked', collider, distanceFromStartMetres: Number((length * i / steps).toFixed(3)), lengthMetres: Number(length.toFixed(3)), accepted: false};
    }
    return {status: 'straight-approach-clear-under-current-ground-contract', lengthMetres: Number(length.toFixed(3)), accepted: false};
  }
  return {
    async point(position) {
      const collider = await hit(position, true);
      return {status: collider ? 'blocked' : 'clear-under-current-ground-contract', collider,
        radiusMetres: .6, elevation: 0, nearbyColliders: physics.count, accepted: false};
    },
    straightApproach,
    async curvedApproach(from, to) {
      if (!validPoint(from) || !validPoint(to)) throw Error('Invalid curved approach coordinate');
      const length = distanceMetres(from, to);
      if (length > 100) return {status: 'held', reason: 'curved-search-exceeds-100m-budget', accepted: false};
      // Candidate discovery uses a fixed 90 m native snapshot and an 80 m
      // search window. It is replayed below with refreshed runtime contexts;
      // discovery alone is never a clearance certificate.
      const middle = from.map((v, i) => (v + to[i]) / 2);
      await hit(middle, true);
      const scale = 111320 * Math.cos(from[1] * Math.PI / 180), step = .75;
      const target = [(to[0] - from[0]) * scale, (to[1] - from[1]) * 111320];
      const pointAt = (x, y) => [from[0] + x * step / scale, from[1] + y * step / 111320];
      const x0 = Math.floor((Math.min(0, target[0]) - 24) / step), x1 = Math.ceil((Math.max(0, target[0]) + 24) / step);
      const y0 = Math.floor((Math.min(0, target[1]) - 24) / step), y1 = Math.ceil((Math.max(0, target[1]) + 24) / step);
      function clear(a, b) {
        const count = Math.max(1, Math.ceil(distanceMetres(a, b) / .28));
        for (let i = 0; i <= count; i++) if (physics.collision(a.map((v, k) => v + (b[k] - v) * i / count), .6, 0)) return false;
        return true;
      }
      if (!clear(from, from) || !clear(to, to)) return {status: 'held', reason: 'curved-endpoint-blocked', accepted: false};
      const queue = new Queue(), best = new Map(), moves = [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
      const first = {x:0,y:0,g:0,score:length,previous:null}; queue.push(first); best.set('0,0',0);
      let end = null, visited = 0;
      while (queue.items.length) {
        const current = queue.pop(), key = current.x + ',' + current.y;
        if (current.g !== best.get(key)) continue;
        if (++visited > 20000 || queue.items.length > 100000) return {status:'held',reason:'curved-search-budget-exceeded',accepted:false};
        const p = pointAt(current.x,current.y);
        if (distanceMetres(p,to) <= step * 1.5 && clear(p,to)) { end=current; break; }
        for (const [dx,dy] of moves) {
          const x=current.x+dx,y=current.y+dy,nextKey=x+','+y;
          if (x<x0||x>x1||y<y0||y>y1) continue;
          const g=current.g+step*Math.hypot(dx,dy); if (g>=(best.get(nextKey)??Infinity)) continue;
          const next=pointAt(x,y);if(distanceMetres(middle,next)>80||!clear(p,next))continue;
          best.set(nextKey,g);queue.push({x,y,g,score:g+distanceMetres(next,to),previous:current});
        }
      }
      if (!end) return {status:'held',reason:'no-ground-path-in-bounded-window',visited,accepted:false};
      const cells=[];for(let item=end;item;item=item.previous)cells.push(item);cells.reverse();
      const coordinates=[from];
      for(let i=1;i<cells.length-1;i++){
        const a=cells[i-1],b=cells[i],c=cells[i+1];
        if((b.x-a.x)!==(c.x-b.x)||(b.y-a.y)!==(c.y-b.y))coordinates.push(pointAt(b.x,b.y));
      }
      if(cells.length>1)coordinates.push(pointAt(end.x,end.y));
      if(distanceMetres(coordinates.at(-1),to)>.001)coordinates.push(to);
      let total=0;
      for(let i=1;i<coordinates.length;i++){
        const replay=await straightApproach(coordinates[i-1],coordinates[i]);
        if(replay.status!=='straight-approach-clear-under-current-ground-contract')return {status:'held',reason:'curved-runtime-replay-blocked',segment:i,replay,visited,accepted:false};
        total+=distanceMetres(coordinates[i-1],coordinates[i]);
      }
      return {status:'curved-approach-clear-under-current-ground-contract',coordinates,visited,lengthMetres:Number(total.toFixed(3)),
        gridStepMetres:step,searchMarginMetres:24,accepted:false};
    },
  };
}
