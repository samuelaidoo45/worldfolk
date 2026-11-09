"""Prepare native Greater Accra boundary and MMDA polygons from the pinned PBF.

This prepares a candidate region and never changes released tiles or player data.
Run with the build-only .cache/city-map-tools Python environment.
"""
import json
import sys
from pathlib import Path
import osmium
from shapely import wkb
from shapely.geometry import mapping

root = Path(__file__).resolve().parents[2]
source = root / '.cache/city-production/sources/ghana-261022.osm.pbf'
output = root / '.cache/city-production/regional-boundaries.json'
class Regions(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.features = []
    def area(self, area):
        tags = dict(area.tags)
        if tags.get('boundary') != 'administrative' or tags.get('admin_level') not in ('4', '6'):
            return
        try:
            geometry = wkb.loads(osmium.geom.WKBFactory().create_multipolygon(area), hex=True)
        except Exception:
            return
        if not geometry.is_valid:
            geometry = geometry.buffer(0)
        self.features.append({'type': 'Feature', 'id': area.orig_id(), 'geometry': mapping(geometry), 'properties': {'name': tags.get('name', ''), 'name:en': tags.get('name:en', ''), 'admin_level': tags['admin_level'], 'boundary': 'administrative'}})
handler = Regions()
handler.apply_file(str(source), locations=True, idx='flex_mem')
regional = [f for f in handler.features if f['properties']['admin_level'] == '4' and 'greater accra' in (f['properties']['name'] + ' ' + f['properties']['name:en']).lower()]
if len(regional) != 1:
    raise ValueError('Greater Accra native regional polygon unresolved; do not guess administrative coverage')
from shapely.geometry import shape
region = shape(regional[0]['geometry'])
districts = [f for f in handler.features if f['properties']['admin_level'] == '6' and region.covers(shape(f['geometry']).representative_point())]
result = {'schemaVersion': 1, 'source': str(source.relative_to(root)), 'region': regional[0], 'districts': districts, 'bounds': list(region.bounds), 'note': 'Native OSM administrative polygons; reconcile names and legal/current status against all 29 assembly checkpoints before full-region acceptance.'}
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(result, separators=(',', ':')) + '\n')
print(json.dumps({'bounds': result['bounds'], 'districtCount': len(districts), 'districtNames': [f['properties']['name'] for f in districts]}), flush=True)
