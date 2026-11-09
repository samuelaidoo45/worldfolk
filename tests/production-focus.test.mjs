import test from 'node:test';
import assert from 'node:assert/strict';
import {nextProductionWork} from '../scripts/city/production-focus.mjs';

const fixture = () => ({
  phases: [{id: 'performance', status: 'in-progress'}],
  constructionWorkflow: {
    priority: 'world-construction-first',
    brief: 'docs/realism/town-by-town-construction.md',
    blockingExceptions: ['A crash or broken controls prevent construction verification.'],
    activeArea: {
      id: 'osu', name: 'Osu', boundaryStatus: 'survey pending',
      batches: [
        {id: 'first', status: 'construction-verified'},
        {id: 'second', status: 'in-progress'},
      ],
    },
  },
});
test('construction-first continuation stays in the active area ahead of optimization', () => {
  const state = fixture(), before = structuredClone(state), next = nextProductionWork(state);
  assert.equal(next.track, 'world-construction');
  assert.equal(next.activeArea.id, 'osu');
  assert.equal(next.next.id, 'second');
  assert.equal(next.dedicatedOptimization, 'deferred');
  assert.deepEqual(state, before);
});
test('finished batches require an area review and cannot silently advance to another town', () => {
  const state = fixture();
  state.constructionWorkflow.activeArea.batches[1].status = 'construction-verified';
  assert.equal(nextProductionWork(state).next.id, 'area-construction-review');
  delete state.constructionWorkflow.activeArea;
  assert.throws(() => nextProductionWork(state), /explicit active area/);
});
test('legacy production states retain their phase selection', () => {
  assert.equal(nextProductionWork({phases: [{id: 'done',status: 'implemented-and-tested'},{id: 'build',status: 'pending'}]}).id, 'build');
});

test('a prepared block is exposed for resumption without accepting it or changing the active area', () => {
  const state = fixture();
  state.constructionWorkflow.activeArea.activeBlock = {
    id: 'street-block', status: 'prepared-not-accepted',
    manifest: 'docs/realism/blocks/street-block.json',
    prepared: 'docs/realism/blocks/street-block.prepared.json',
  };
  const before = structuredClone(state), next = nextProductionWork(state);
  assert.equal(next.block.id, 'street-block');
  assert.equal(next.block.wholeBlockAccepted, false);
  assert.equal(next.next.id, 'second');
  assert.equal(next.activeArea.id, 'osu');
  assert.deepEqual(state, before);
});

test('conflicting continuation actions fail explicitly instead of returning an obsolete construction task',()=>{
  const state=fixture();state.nextAction='Construct the connected apron';state.constructionWorkflow.activeArea.batches[1].action='Repeat the old survey';
  assert.throws(()=>nextProductionWork(state),/handoff is stale/);
  state.constructionWorkflow.activeArea.batches[1].action=state.nextAction;
  const before=structuredClone(state);assert.equal(nextProductionWork(state).next.action,state.nextAction);assert.deepEqual(state,before);
});
