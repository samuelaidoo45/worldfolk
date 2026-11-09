import {createStarletsLAnnex as createNativeRoofExterior} from './starlets-l-annex.js';
// Reuse the existing complete-contour renderer; no extra lights, textures or loops.
export const createWestNorthExterior=site=>createNativeRoofExterior(site);
