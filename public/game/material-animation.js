// Explicit data-only effects can survive worker transfer. No serialized code or
// arbitrary property paths: these authored pool materials only pulse emissive.
export function createMaterialAnimations(root) {
  const pulses = [], seen = new Set();
  root.traverse(object => {
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
    for (const material of materials) {
      if (seen.has(material)) continue;
      seen.add(material);
      const spec = material.userData.worldfolkPoolPulse;
      if (!spec) continue;
      const {base, frequency, amplitude} = spec;
      if (!material.emissive || ![base, frequency, amplitude].every(Number.isFinite) || base < 0 || base > 10 || frequency < 0 || frequency > 10 || amplitude < 0 || amplitude > base) {
        throw Error('Invalid authored pool pulse');
      }
      pulses.push({material, base, frequency, amplitude});
    }
  });
  if (!pulses.length) return undefined;
  return (time = 0) => {
    const seconds = Number.isFinite(time) ? time : 0;
    for (const {material, base, frequency, amplitude} of pulses) material.emissiveIntensity = base + Math.sin(seconds * frequency) * amplitude;
  };
}
