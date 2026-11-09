// Explicit curated aliases, not a nearest-name/geographic lookup. Existing
// public IDs and marker coordinates stay unchanged. No access is granted here.
const declarations = [
  ['g_-1828_55468', 'Osu Castle', 'osu-castle'],
  ['g_-1918_55516', 'Accra Sports Stadium', 'accra-stadium'],
  ['g_-1735_56163', 'Accra Polo Club', 'polo-club-grounds', 890787154],
  ['g_-2060_55414', 'Holy Trinity Cathedral', 'holy-trinity'],
  ['g_-1896_55907', 'Ghana National Mosque', 'national-mosque'],
  ['g_-2121_55331', 'Jamestown Lighthouse', 'jamestown-lighthouse'],
  ['g_-2365_55662', 'Kaneshie Market Complex', 'kaneshie-market'],
  ['g_-2060_55413', 'Cathedral Church of the Most Holy Trinity', 'holy-trinity'],
  ['g_-2066_55607', 'National Museum', 'national-museum'],
  ['g_-1885_55798', 'Jubilee House', 'jubilee-house'],
  ['g_-1962_55537', 'Kempinski Hotel Gold Coast City', 'kempinski'],
];
export function buildExplicitAliasClaims(places, landmarks) {
  const placeIndex = new Map(places.map(p => [p.id, p])), modelIndex = new Map(landmarks.map(p => [p.id, p]));
  if (placeIndex.size !== places.length || modelIndex.size !== landmarks.length) throw Error('Alias catalogue contains duplicate IDs');
  return declarations.map(([id, name, packageId, fieldId]) => {
    const place = placeIndex.get(id), model = modelIndex.get(packageId);
    if (!place || place.name !== name || !model) throw Error('Declared alias/package needs explicit review: ' + id);
    const sourceIds = fieldId ? [fieldId] : model.sourceIds || [model.sourceId];
    if (!sourceIds.length || sourceIds.some(value => !Number.isSafeInteger(value) || value <= 0)) throw Error('Alias package lacks explicit native source: ' + id);
    return {id, name, packageId, marker: [place.lng, place.lat], layer: fieldId ? 'landuse' : 'building', sourceIds: [...sourceIds],
      status: 'declared-authored-binding-requires-source-witness', accepted: false, legacySearchNamespaceProven: false};
  });
}
