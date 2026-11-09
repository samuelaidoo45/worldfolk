import pc from 'polygon-clipping';
import {projectCachedTilePoint, auditImageryCitation} from './imagery-citation.mjs';

// Pixel-space diagnostic only. Roof/ground differences, parallax and overhang
// cannot establish a revised native footprint, height or current appearance.
export function reviewAerialPlan({nativeGeometry, roofPixels, frame, imageSize, attributes, reviewedOn}) {
  if (nativeGeometry?.type !== 'Polygon' || !Array.isArray(nativeGeometry.coordinates)
      || nativeGeometry.coordinates.length < 1 || nativeGeometry.coordinates.length > 32) {
    throw Error('A bounded complete native Polygon is required');
  }
  let points = 0;
  const nativePixels = nativeGeometry.coordinates.map(ring => {
    if (!Array.isArray(ring) || ring.length < 4 || (points += ring.length) > 4096
        || JSON.stringify(ring[0]) !== JSON.stringify(ring.at(-1))) {
      throw Error('Complete closed native rings are required');
    }
    return ring.map(p => projectCachedTilePoint(p, frame));
  });
  if (!Array.isArray(imageSize) || imageSize.length !== 2
      || imageSize.some(n => !Number.isInteger(n) || n < 1 || n > 4096)) {
    throw Error('Exact bounded source-image dimensions required');
  }
  if (!Array.isArray(roofPixels) || roofPixels.length < 4 || roofPixels.length > 256
      || JSON.stringify(roofPixels[0]) !== JSON.stringify(roofPixels.at(-1))
      || roofPixels.some(p => !Array.isArray(p) || p.length !== 2
        || p.some((n,i) => !Number.isFinite(n) || n < 0 || n > imageSize[i]))) {
    throw Error('Bounded closed roof-pixel selection is required');
  }
  const signedArea = ring => ring.slice(1).reduce((sum, b, i) => {
    const a = ring[i]; return sum + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
  const area = polygons => polygons.reduce((sum, rings) => sum
    + Math.abs(signedArea(rings[0]))
    - rings.slice(1).reduce((n, r) => n + Math.abs(signedArea(r)), 0), 0);
  const nativeArea = area([nativePixels]), roofArea = area([[roofPixels]]);
  if (!(nativeArea > 0 && roofArea > 0)) throw Error('Nondegenerate source contours required');
  const intersection = pc.intersection(nativePixels, [roofPixels]);
  const outsideNative = pc.difference([roofPixels], nativePixels);
  const nativeOutsideSelection = pc.difference(nativePixels, [roofPixels]);
  return {
    units: 'display-pixels-squared', nativePixels, roofPixels, sourceImageSize: imageSize,
    nativeFullyInsideFrame: nativePixels.every(r => r.every(p => p.every((n,i) => n >= 0 && n <= imageSize[i]))),
    nativeArea, selectedRoofArea: roofArea,
    overlapArea: area(intersection), selectedRoofOutsideNativeArea: area(outsideNative),
    selectedRoofOutsideNativeFraction: area(outsideNative) / roofArea,
    nativeOutsideSelectionArea: area(nativeOutsideSelection),
    nativeOutsideSelectionFraction: area(nativeOutsideSelection) / nativeArea,
    citation: auditImageryCitation(attributes, reviewedOn),
    nativeGeometryChanged: false, absolutePlanAccuracyMetres: null,
    footprintRevisionAuthorized: false, currentAppearanceAccepted: false,
    activationAllowed: false,
    note: 'Diagnostic differences are not evidence of demolition, extension or a surveyed roof/ground edge. Even exact image overlap cannot authorize activation or certify current conditions.'
  };
}
