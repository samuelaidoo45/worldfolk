"""Compare the planning/OSM districts with pinned GSS 2021 census geography.

GSS census geography is a dated reference, not a current legal-boundary ruling.
Raw source geometry stays in the ignored research cache; only metrics ship.
"""
import argparse
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import zipfile
import tempfile
import os

from shapely.geometry import Polygon, MultiPolygon, shape
from shapely.ops import unary_union
from shapely.validation import explain_validity
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'maps'))
from regional_geometry import MetreFrame


def canonical(name):
    tokens = re.findall(r'[a-z]+', name.lower())
    tokens = [word for word in tokens if word not in ('municipal', 'metropolitan', 'district', 'area', 'assembly', 'ama', 'tma')]
    key = ''.join(tokens)
    return {'adenta': 'adentan', 'okaikoinorth': 'okaikweinorth'}.get(key, key)


def topology_geometry(topology, geometry):
    transform = topology['transform']
    scale, offset = transform['scale'], transform['translate']
    cache = {}

    def arc(index):
        key = index if index >= 0 else -index-1
        if key not in cache:
            x, y = 0, 0
            points = []
            for dx, dy in topology['arcs'][key]:
                x, y = x+dx, y+dy
                points.append((x*scale[0]+offset[0], y*scale[1]+offset[1]))
            cache[key] = points
        return cache[key] if index >= 0 else list(reversed(cache[key]))

    def ring(indexes):
        points = []
        for index in indexes:
            part = arc(index)
            if points and points[-1] != part[0]:
                raise ValueError('Disconnected official topology arcs')
            points.extend(part[1:] if points else part)
        if len(points) < 4 or points[0] != points[-1]:
            raise ValueError('Unclosed official topology ring')
        return points

    def polygon(rings):
        return Polygon(ring(rings[0]), [ring(value) for value in rings[1:]])

    if geometry['type'] == 'Polygon':
        return polygon(geometry['arcs'])
    if geometry['type'] == 'MultiPolygon':
        return MultiPolygon([polygon(value) for value in geometry['arcs']])
    raise ValueError('Unsupported official district geometry')


def unique_lookup(rows, name):
    result = {}
    for row in rows:
        key = canonical(name(row))
        if not key or key in result:
            raise ValueError('Ambiguous district crosswalk: '+key)
        result[key] = row
    return result


def reconcile(archive, source_pin, native_file, planning_file):
    pin = json.loads(source_pin.read_text())
    archive_bytes = archive.read_bytes()
    if hashlib.sha256(archive_bytes).hexdigest() != pin['sha256']:
        raise ValueError('Official archive checksum mismatch')
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as outer:
        packed = outer.read('Geo FIles/StatsBank_TopoJson.zip')
        with zipfile.ZipFile(io.BytesIO(packed)) as inner:
            topology_bytes = inner.read('District_261.json')
        import shapefile
        with zipfile.ZipFile(io.BytesIO(outer.read('Geo FIles/Districts_261.zip'))) as inner:
            parts = {ext: inner.read('District_261.'+ext) for ext in ('shp', 'dbf', 'shx', 'prj')}
        projection = parts['prj'].decode('utf-8')
        if 'GCS_WGS_1984' not in projection or 'UNIT["Degree"' not in projection:
            raise ValueError('Official projection needs explicit review')
        with shapefile.Reader(shp=io.BytesIO(parts['shp']), dbf=io.BytesIO(parts['dbf']), shx=io.BytesIO(parts['shx'])) as reader:
            official = [{'properties': row.record.as_dict(), 'geometry': shape(row.shape.__geo_interface__)} for row in reader.iterShapeRecords() if row.record.as_dict()['Region'] == 'Greater Accra']
    topology = json.loads(topology_bytes)
    quantized = [value for value in topology['objects']['District_261']['geometries'] if value['properties']['Region'] == 'Greater Accra']
    native = json.loads(native_file.read_text())
    planning = list(csv.DictReader(planning_file.open()))
    official_lookup = unique_lookup(official, lambda row: row['properties']['District'])
    native_lookup = unique_lookup(native['districts'], lambda row: row['properties']['name'])
    planning_lookup = unique_lookup(planning, lambda row: row['name'])
    quantized_lookup = unique_lookup(quantized, lambda row: row['properties']['District'])
    if set(quantized_lookup) != set(official_lookup):
        raise ValueError('Original shapefile and TopoJSON district identities differ')
    keys = set(official_lookup)|set(native_lookup)|set(planning_lookup)
    frame = MetreFrame(shape(native['region']['geometry']))
    rows, official_shapes, native_shapes = [], [], []
    for key in sorted(keys):
        census, osm, plan = official_lookup.get(key), native_lookup.get(key), planning_lookup.get(key)
        row = {'key': key, 'planningId': plan['id'] if plan else None, 'planningName': plan['name'] if plan else None,
               'gss2021Name': census['properties']['District'] if census else None,
               'osmRelationId': osm['id'] if osm else None, 'osmName': osm['properties']['name'] if osm else None,
               'identityStatus': 'three-way-name-match' if all((census, osm, plan)) else 'unmatched',
               'currentLegalBoundaryAccepted': False}
        if census and osm:
            a = frame.project(census['geometry'])
            b = frame.project(shape(osm['geometry']))
            q = topology_geometry(topology, quantized_lookup[key])
            row.update({'gssGeometryValid': a.is_valid, 'osmGeometryValid': b.is_valid,
                        'gssValidityDetail': explain_validity(census['geometry']),
                        'gssTopoJsonValid': q.is_valid, 'gssTopoJsonValidityDetail': explain_validity(q)})
            if a.is_valid and b.is_valid and not a.is_empty and not b.is_empty:
                intersection, union = a.intersection(b).area, a.union(b).area
                row.update({'intersectionOverUnion': round(intersection/union, 6),
                            'gssAreaSquareKm': round(a.area/1e6, 4), 'osmAreaSquareKm': round(b.area/1e6, 4),
                            'gssFractionCoveredByOsm': round(intersection/a.area, 6), 'osmFractionInsideGss': round(intersection/b.area, 6),
                            'centroidSeparationMetres': round(a.centroid.distance(b.centroid), 1)})
                official_shapes.append(a)
                native_shapes.append(b)
        rows.append(row)
    official_union, native_union = unary_union(official_shapes), unary_union(native_shapes)
    union_iou = official_union.intersection(native_union).area/official_union.union(native_union).area if official_shapes and native_shapes else None
    return {'schemaVersion': 1, 'status': 'dated-census-comparison-not-current-legal-approval', 'mapActivationAccepted': False,
            'reconciliationRecipeSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            'officialSource': pin, 'topologyFile': 'District_261.json', 'topologySha256': hashlib.sha256(topology_bytes).hexdigest(),
            'comparisonGeometry': 'Original District_261.shp in WGS84; TopoJSON validity recorded separately',
            'shapefilePartSha256': {ext: hashlib.sha256(data).hexdigest() for ext, data in parts.items()},
            'shapefileReader': 'pyshp '+shapefile.__version__,
            'nativeBoundarySha256': hashlib.sha256(native_file.read_bytes()).hexdigest(), 'planningSha256': hashlib.sha256(planning_file.read_bytes()).hexdigest(),
            'counts': {'gss2021': len(official), 'osm': len(native_lookup), 'planning': len(planning_lookup), 'matched': sum(row['identityStatus'] == 'three-way-name-match' for row in rows), 'validGeometriesCompared': len(official_shapes)},
            'aliases': {'Adenta': 'Adentan', 'Okaikoi North': 'Okaikwei North'}, 'combinedValidMatchedAreaIntersectionOverUnion': round(union_iou, 6) if union_iou is not None else None,
            'rows': rows, 'limitations': ['Census 2021 geography is not a certification of legal district boundaries in October 2026.',
            'Metrics use original shapefile coordinates with a local metre approximation, not cadastral surveying; quantized TopoJSON validity is separate.',
            'No invalid polygon is silently repaired. Names and overlap do not verify locality/address completeness, buildings, materials or activities.',
            'Source redistribution rights remain unverified; raw official geometry stays in ignored research cache.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ('archive', 'source-pin', 'native-boundaries', 'planning', 'output'):
        parser.add_argument('--'+option, type=Path, required=True)
    parser.add_argument('--csv-output', type=Path)
    args = parser.parse_args()
    result = reconcile(args.archive, args.source_pin, args.native_boundaries, args.planning)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', dir=args.output.parent, delete=False) as target:
            temporary = Path(target.name)
            json.dump(result, target, indent=2)
            target.write('\n')
        os.replace(temporary, args.output)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()
    if args.csv_output:
        fields = ['planningId', 'planningName', 'osmRelationId', 'osmName', 'gss2021Name', 'identityStatus', 'gssGeometryValid', 'osmGeometryValid', 'gssTopoJsonValid', 'intersectionOverUnion', 'gssFractionCoveredByOsm', 'osmFractionInsideGss', 'centroidSeparationMetres', 'currentLegalBoundaryAccepted']
        text = io.StringIO()
        writer = csv.DictWriter(text, fieldnames=fields, extrasaction='ignore', lineterminator='\n')
        writer.writeheader()
        writer.writerows(result['rows'])
        args.csv_output.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(mode='w', dir=args.csv_output.parent, delete=False) as target:
            temporary = Path(target.name)
            target.write(text.getvalue())
        try:
            os.replace(temporary, args.csv_output)
        finally:
            if temporary.exists():
                temporary.unlink()
    print(json.dumps({'counts': result['counts'], 'combinedValidIoU': result['combinedValidMatchedAreaIntersectionOverUnion'], 'mapActivationAccepted': False}))


if __name__ == '__main__':
    main()
