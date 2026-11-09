import {prepareFinanceCloseGround} from './civic-close-ground.mjs';
import {offsetMetres} from '../../public/game/motion.js';
import {areaInside} from '../../public/game/mahama-neighbourhood-data.js';

// Prepare the selected street-visible strip in the existing wall frame. Reuse
// the bounded native-aware ground clipper; never excavate the flat ground datum
// or infer the hidden downstream network from a photograph of broken covers.
export function prepareFinanceBoundaryGround(seed, wall, guardhouse, obstacles, previousSurfaces, retainedSolids = []) {
  const westEnd = seed.id === 'finance-guard-west-ground';
  if ((!westEnd && seed.id !== 'finance-boundary-ground') || seed.zone !== 'finance'
    || seed.sourceId !== 1215731864 || seed.ownerSourceId !== 16546541
    || guardhouse.id !== seed.sourceId || wall.anchorSourceId !== seed.sourceId
    || wall.ownerSourceId !== seed.ownerSourceId) throw Error('Boundary ground requires its native guardhouse and compound wall');
  if (!Array.isArray(seed.pieces) || seed.pieces.length > 12) throw Error('Boundary ground requires a bounded selected strip');
  if (westEnd && (seed.referenceId !== 'finance-guard-west-ground-2016'
    || seed.pieces.length !== 2 || seed.pieces[0].id !== 'loose-concrete-end'
    || seed.pieces[1].id !== 'bare-wall-edge')) throw Error('Guardhouse ground end requires its separate dated source');
  const at = (u, v) => offsetMetres(wall.a,
    wall.axis[0] * u + wall.normal[0] * v, wall.axis[1] * u + wall.normal[1] * v);
  const pieces = seed.pieces.map(piece => {
    if (!Array.isArray(piece.localRing) || piece.localRing.length < 4 || piece.localRing.length > (westEnd ? 13 : 12)
      || piece.localRing.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)
        || p[0] < (westEnd ? .25 : 6) || p[0] > (westEnd ? 6.95 : 30)
        || p[1] < (westEnd ? .18 : .25) || p[1] > (westEnd ? 1 : 2.5))) throw Error('Boundary ground lies outside its selected source interval');
    return {...piece, rings: [piece.localRing.map(p => at(...p))]};
  });
  // The common clipper uses an explicit source outline, front edge and solids.
  // Here the real guardhouse outline replaces its usual shelter context.
  const sourceContext = {roofCollider: {id: 'native-guardhouse-' + guardhouse.id, rings: guardhouse.rings},
    frontEdge: [wall.a, wall.b], colliders: wall.colliders};
  const result = prepareFinanceCloseGround({...seed, pieces}, sourceContext, obstacles, previousSurfaces, retainedSolids);
  for (const walk of result.walks) {
    const surface = result.surfaces.find(s => s.id === walk.id);
    walk.frame.name = 'Finance Drive selected historical ' + surface.role.replaceAll('-', ' ');
    // Long earth strips use the existing metre-scale soil material rather than
    // stretching a tiny cover-weathering atlas slot across the whole frontage.
    // The exact source rings/floor remain shared with collision and navigation.
    if (surface.kind === 'earth') {
      surface.materialKind = 'soil';
      walk.renderGroundMaterial = true;
    }
  }
  const floorAt = p => result.surfaces.reduce((height, s) => areaInside(p, s.rings) ? Math.max(height, s.floorHeight) : height, 0);
  const ps = result.surfaces.flatMap(s => s.rings.flat());
  return {...result, frameAnchor: [...wall.a], frameAxis: [...wall.axis], frameNormal: [...wall.normal],
    bounds: ps.length ? [Math.min(...ps.map(p => p[0])), Math.min(...ps.map(p => p[1])), Math.max(...ps.map(p => p[0])), Math.max(...ps.map(p => p[1]))] : null,
    publicArrivalElevation: floorAt(wall.publicArrival.position), publicPhotoElevation: floorAt(wall.publicPhoto.position),
    sourceFrameEstimated: true, continuousFootwayVerified: false};
}
