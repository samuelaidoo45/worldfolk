import test from 'node:test';
import assert from 'node:assert/strict';
import {createCollisionIndex} from '../public/game/collision-index.js';
import {offsetMetres} from '../public/game/motion.js';

const origin = [-.18, 5.62];
const rect = (id, x, z, w = 1, d = 1) => ({id, rings: [[
  [-w/2,-d/2], [w/2,-d/2], [w/2,d/2], [-w/2,d/2], [-w/2,-d/2]
].map(([dx,dz]) => offsetMetres(origin,x+dx,z+dz))]});

test('local lookup retains every possible bounding-box contact and source order', () => {
  const features = Array.from({length: 900}, (_, i) => rect(i,(i%30-15)*12,(Math.floor(i/30)-15)*12));
  features.splice(17,0,rect('long-thin-wall',0,0,.15,500));
  features.splice(31,0,rect('large-compound',0,0,2000,2000));
  const index = createCollisionIndex(features);
  for (let i = 0; i < 160; i++) {
    const p = offsetMetres(origin,(i*31%400)-200,(i*73%400)-200);
    for (const radius of [.28,1.8,4.00001,23]) {
      const found = index.query(p,radius), ids = found.map(f => features.indexOf(f));
      assert.deepEqual(ids,[...new Set(ids)].sort((a,b)=>a-b));
      // Independent geographic rectangle overlap, without grid/cell rounding.
      const latPad = radius/110000, lngPad = Math.max(latPad,radius/(111320*Math.cos(p[1]*Math.PI/180)));
      for (const f of features) {
        const points = f.rings.flat(), xs = points.map(p=>p[0]), ys = points.map(p=>p[1]);
        const overlaps = Math.min(...xs)<=p[0]+lngPad && Math.max(...xs)>=p[0]-lngPad && Math.min(...ys)<=p[1]+latPad && Math.max(...ys)>=p[1]-latPad;
        if (overlaps) assert.ok(found.includes(f),`missing ${f.id}, r${radius}`);
      }
      if (radius<5) assert.ok(found.length<features.length/10,'distant buildings are excluded before narrow phase');
    }
  }
  assert.equal(index.query(origin,100000),features,'large probes safely use the original snapshot');
});

test('new streamed snapshot releases removed obstacles and includes new trunks', () => {
  const removed = rect('old-wall',0,0), trunk = rect('new-trunk',0,0);
  const first = createCollisionIndex([removed]);
  assert.ok(first.query(origin,.6).includes(removed));
  const replacement = createCollisionIndex([trunk]);
  assert.deepEqual(replacement.query(origin,.6),[trunk]);
  assert.deepEqual(createCollisionIndex([]).query(origin,.6),[]);
});
