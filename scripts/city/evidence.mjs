// Currency checks are necessary evidence gates, not automatic visual acceptance.
export function assessConstructionEvidence(batch, policy, asOf) {
  const errors = [], review = Date.parse(asOf + 'T00:00:00Z');
  if (!Number.isFinite(review)) throw Error('A valid review date is required');
  const age = value => { const date = Date.parse(value); return Number.isFinite(date) ? (review - date) / 86400000 : Infinity; };
  const map = batch.map || {};
  if (!map.checksumVerified || !/^[a-f0-9]{64}$/.test(map.sha256 || '')) errors.push('map-source-checksum-unverified');
  if (age(map.dataThrough) < -1 || age(map.dataThrough) > policy.mapData.preferSnapshotAgeDays) errors.push('map-source-not-current');
  if (!Array.isArray(batch.nativeSourceIds) || !batch.nativeSourceIds.length || !batch.nativeSourceIds.every(Number.isSafeInteger)) errors.push('native-ownership-unresolved');
  if (batch.preserveContours !== true) errors.push('native-contour-agreement-unverified');
  const photos = new Map((batch.references || []).map(r => [r.id, r]));
  function currentImage(id) {
    const r = photos.get(id);
    if (!r || !/^https:\/\//.test(r.sourceUrl || '') || !r.credit || r.visuallyReviewed !== true) return false;
    // A publication/upload/copyright date is deliberately never used here.
    const capture = r.capturedOn || (/^\d{4}-\d{2}$/.test(r.capturedMonth || '') ? r.capturedMonth + '-01' : null);
    return capture && age(capture) >= 0 && age(capture) <= policy.images.preferCaptureWithinDays && r.laterWorksUnresolved !== true;
  }
  if (!(batch.components || []).length) errors.push('component-inventory-empty');
  for (const component of batch.components || []) {
    if (!(component.referenceIds || []).some(currentImage)) errors.push(component.id + ':current-visual-evidence-missing');
    if (component.exact !== true) errors.push(component.id + ':estimated-not-accepted');
    if (component.type === 'surface' && !component.mappedSurface && !component.observedPolygon) errors.push(component.id + ':surface-provenance-missing');
    if (component.type === 'pavement' && !component.mappedFootway && !component.observedPolygon) errors.push(component.id + ':pavement-extent-unverified');
  }
  return {eligibleForAcceptanceReview: errors.length === 0, accepted: false, errors, note: 'Passing metadata gates does not certify likeness, access, collision, simulation or device acceptance.'};
}
