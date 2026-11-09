import * as T from './three.module.js';
import {VALCO_YELLOW_FRONTAGE as finish} from './valco-yellow-frontage-data.js';

// The mapped plate covers only the northeast end of the photographed building.
// Finish its observed faces without extending the native solid or inventing bays.
export function renderValcoYellowFrontage(building, rings, kit, helpers) {
 if (building.id !== finish.sourceId) return false;
 const paint = helpers.material('#d8d5c7', 'paint');
 paint.userData.civicFrontagePrepared = true;
 const wallHeight = building.wallHeight - finish.fasciaHeightEstimated;
 helpers.plate(rings, helpers.material(building.wallColor), wallHeight);
 const cap = helpers.plate(rings, paint, finish.fasciaHeightEstimated, wallHeight);
 cap.userData.civicPaintColour = finish.fasciaColour;
 helpers.faces(rings, face => {
  if (face.ringIndex !== 0 || !finish.observedFaces.includes(face.faceIndex)) return;
  for (const [low, high, colour] of [[0, finish.plinthHeightEstimated, finish.plinthColour], [finish.plinthHeightEstimated, wallHeight, finish.wallColour]]) {
   const points = [face.at(-face.len / 2, low, .012), face.at(face.len / 2, low, .012),
    face.at(face.len / 2, high, .012), face.at(-face.len / 2, high, .012)];
   const geometry = new T.BufferGeometry();
   geometry.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
   geometry.setIndex([0, 1, 2, 0, 2, 3]);
   geometry.computeVertexNormals();
   const panel = kit.mesh(geometry, paint);
   panel.userData.civicPaintColour = colour;
  }
 });
 return true;
}
