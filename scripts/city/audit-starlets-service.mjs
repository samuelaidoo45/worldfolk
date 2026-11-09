import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {reviewAerialPlan} from './aerial-plan-review.mjs';
const sourceFile = 'docs/realism/starlets-service-source.json';
const source = JSON.parse(fs.readFileSync(sourceFile));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = fs.readFileSync(source.nativeFile);
if (source.sourceId !== 1202583866 || source.osmId * 2 !== source.sourceId
    || sha(bytes) !== source.nativeFileSha256) throw Error('Native source identity/pin changed');
const feature = JSON.parse(gunzipSync(bytes)).features.find(f => f.id === source.sourceId);
if (!feature || sha(Buffer.from(JSON.stringify(feature.geometry))) !== source.nativeGeometrySha256) {
  throw Error('Whole native contour changed; independent review required');
}
if (source.assessment.activationAllowed || source.assessment.planCorrespondenceAccepted
    || source.assessment.currentAppearanceAccepted) throw Error('This unresolved source packet cannot activate construction');
const comparison = reviewAerialPlan({nativeGeometry: feature.geometry,
  roofPixels: source.aerial.selectedRoofPixels, frame: source.aerial.frame,
  imageSize: source.aerial.imageSize,
  attributes: source.aerial.attributes, reviewedOn: source.reviewed});
const inputs = [sourceFile, source.nativeFile, source.rawSourcePin,
  'scripts/city/aerial-plan-review.mjs', 'scripts/city/imagery-citation.mjs',
  'scripts/city/audit-starlets-service.mjs'];
const result = {schemaVersion: 1, reviewed: source.reviewed,
  sourceId: source.sourceId, osmType: source.osmType, osmId: source.osmId,
  completeNativeGeometry: feature.geometry, sourceProperties: feature.properties,
  rawWayTags: source.rawWayTags, heightMeasured: false,
  legacyHeightProvenance: "Released4.5m value retained; raw way has no height/levels tags",
  comparison, assessment: source.assessment,
  sourceUrls: [source.aerial.metadataUrl, ...source.aerial.tiles.map(t => t.url),
    ...source.otherSources.map(s => s.url)],
  imagePixelsBundled: false, runtimeChanged: false, nativeOwnershipAdded: false,
  constructed: false, publicAdmissionGranted: false, countsAsCompletedProperty: false,
  inputSha256: Object.fromEntries(inputs.map(p => [p, sha(fs.readFileSync(p))]))};
const output = 'docs/realism/starlets-service-native-review.json';
const text = JSON.stringify(result, null, 2) + '\n';
if (process.argv.includes('--verify')) {
  if (fs.readFileSync(output, 'utf8') !== text) throw Error('Native/roof comparison does not reproduce');
} else fs.writeFileSync(output, text);
console.log(JSON.stringify({sourceId: result.sourceId,
  outsideNativeFraction: comparison.selectedRoofOutsideNativeFraction,
  nativeOutsideSelectionFraction: comparison.nativeOutsideSelectionFraction,
  captureDate: comparison.citation.capturedOn,
  runtimeChanged: false, activationAllowed: false}));
