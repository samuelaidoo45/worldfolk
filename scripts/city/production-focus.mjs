// Planning only. Selecting a batch never marks a locality complete or activates
// geography. Keep performance acceptance separate from construction priority.
export function nextProductionWork(state) {
  const workflow = state.constructionWorkflow;
  if (workflow?.priority !== 'world-construction-first') {
    return state.phases.find(phase => phase.status !== 'implemented-and-tested');
  }
  const area = workflow.activeArea;
  if (!area?.id || !area.name) throw Error('Construction-first production requires an explicit active area.');
  const batch = area.batches?.find(item => item.status !== 'construction-verified');
  if (batch && typeof state.nextAction === 'string' && state.nextAction !== batch.action) {
    throw Error('Construction handoff is stale: synchronize nextAction and the active batch action before resuming.');
  }
  return {
    track: 'world-construction',
    activeArea: {id: area.id, name: area.name, boundaryStatus: area.boundaryStatus},
    sequentialAreas: true,
    ...(area.activeBlock ? {block: {
      id: area.activeBlock.id,
      status: area.activeBlock.status,
      manifest: area.activeBlock.manifest,
      prepared: area.activeBlock.prepared,
      wholeBlockAccepted: false,
    }} : {}),
    next: batch || {
      id: 'area-construction-review',
      status: 'review-required',
      action: 'Review the complete area denominator and construction evidence before selecting another area; completed batches alone do not certify a town.',
    },
    dedicatedOptimization: 'deferred',
    blockingExceptions: workflow.blockingExceptions,
    brief: workflow.brief,
  };
}
