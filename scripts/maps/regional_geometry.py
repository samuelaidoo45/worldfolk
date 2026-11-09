"""Offline geographic context; legal accounting stays separate from map context."""
import math
from shapely.affinity import scale, translate
from shapely.geometry import LineString, MultiLineString, Point, box, GeometryCollection
from shapely.ops import unary_union, polygonize_full
from shapely.strtree import STRtree


class MetreFrame:
    def __init__(self, region):
        west, south, east, north = region.bounds
        self.origin = ((west + east) / 2, (south + north) / 2)
        self.sx = 111320 * math.cos(math.radians(self.origin[1]))
        self.sy = 111320

    def project(self, geometry):
        return scale(translate(geometry, xoff=-self.origin[0], yoff=-self.origin[1]), xfact=self.sx, yfact=self.sy, origin=(0, 0))

    def unproject(self, geometry):
        return translate(scale(geometry, xfact=1/self.sx, yfact=1/self.sy, origin=(0, 0)), xoff=self.origin[0], yoff=self.origin[1])


def retained_coverage(region, legacy_bounds=None):
    """Add a dated legacy support envelope without changing regional accounting."""
    if legacy_bounds is None:
        return region
    if not isinstance(legacy_bounds, (list, tuple)) or len(legacy_bounds) != 4 or not all(type(v) in (int, float) and math.isfinite(v) for v in legacy_bounds):
        raise ValueError('Invalid legacy support envelope')
    west, south, east, north = legacy_bounds
    if not (-180 <= west < east <= 180 and -85 <= south < north <= 85):
        raise ValueError('Invalid legacy support envelope')
    coverage = unary_union([region, box(*legacy_bounds)])
    if not coverage.is_valid:
        raise ValueError('Invalid combined coverage')
    return coverage


def coverage_context(region, road_metres=500, offshore_metres=3000):
    if not math.isfinite(road_metres) or not 0 <= road_metres <= 2000:
        raise ValueError('Road context must be between 0 and 2000 metres')
    if not math.isfinite(offshore_metres) or not 0 <= offshore_metres <= 10000:
        raise ValueError('Offshore context must be between 0 and 10000 metres')
    frame = MetreFrame(region)
    metric = frame.project(region)
    roads = region if road_metres == 0 else frame.unproject(metric.buffer(road_metres))
    w, s, e, n = metric.bounds
    display = frame.unproject(box(w-offshore_metres, s-offshore_metres, e+offshore_metres, n+offshore_metres))
    return frame, roads, display


def retained_road_pairs(refs, coordinates, coverage):
    """Keep full, consecutive native edges, including outside-to-outside crossings.

    Returning explicit pairs prevents two separately retained runs from silently
    joining across a discarded excursion. No invented boundary nodes or chords.
    """
    return [(refs[i], refs[i+1]) for i in range(len(refs)-1)
            if refs[i] != refs[i+1] and coordinates[i] != coordinates[i+1]
            and coverage.intersects(LineString([coordinates[i], coordinates[i+1]]))]


def retained_road_geometry(refs, coordinates, pairs):
    """Render the same native edges as the graph, including endpoint context."""
    selected, runs, current = set(pairs), [], []
    for i, pair in enumerate(zip(refs, refs[1:])):
        if pair in selected:
            if not current:
                current = [coordinates[i]]
            current.append(coordinates[i+1])
        elif current:
            runs.append(current)
            current = []
    if current:
        runs.append(current)
    if not runs:
        return GeometryCollection()
    return LineString(runs[0]) if len(runs) == 1 else MultiLineString(runs)


def directed_ocean(display, coast, frame):
    """Polygonize native coastline: land is left and sea right.

    OSM convention: https://wiki.openstreetmap.org/wiki/Tag:natural=coastline
    Reject gaps/conflicting direction rather than inventing a connecting coast.
    """
    if not coast:
        return GeometryCollection(), {'status': 'no-coastline-observed', 'coastlineWayIds': [], 'seaFaces': 0}
    domain = frame.project(display)
    lines = [(source_id, frame.project(line)) for source_id, line in coast]
    clipped = [line.intersection(domain) for _, line in lines]
    faces, cuts, dangles, invalid = polygonize_full(unary_union([domain.boundary, *clipped]))
    problems = {'cuts': len(cuts.geoms), 'dangles': len(dangles.geoms), 'invalidRings': len(invalid.geoms)}
    if any(problems.values()):
        raise ValueError('Incomplete coastline topology; inspect native ways: ' + str(problems))
    polygons = list(faces.geoms)
    tree = STRtree(polygons)
    sides = [set() for _ in polygons]
    samples = 0
    for _, line in lines:
        coordinates = list(line.coords)
        for a, b in zip(coordinates, coordinates[1:]):
            edge = LineString([a, b]).intersection(domain)
            if edge.is_empty or edge.geom_type != 'LineString' or edge.length < .001:
                continue
            # The original edge direction is retained even if GEOS reorders a
            # clipped result. Samples are in metres, not arbitrary degrees.
            dx, dy = b[0]-a[0], b[1]-a[1]
            length = math.hypot(dx, dy)
            mid = edge.interpolate(.5, normalized=True)
            epsilon = min(.1, edge.length*.001)
            for sign, label in [(1, 'sea'), (-1, 'land')]:
                point = Point(mid.x+sign*dy/length*epsilon, mid.y-sign*dx/length*epsilon)
                if not domain.contains(point):
                    continue
                matches = [int(i) for i in tree.query(point) if polygons[int(i)].contains(point)]
                if len(matches) != 1:
                    raise ValueError('Unresolved shoreline side; no guessed water polygon')
                sides[matches[0]].add(label)
                samples += 1
    if any(len(labels) != 1 for labels in sides):
        raise ValueError('Coastline has unclassified faces or conflicting way directions')
    sea = [polygon for polygon, labels in zip(polygons, sides) if labels == {'sea'}]
    ocean = unary_union(sea)
    if not ocean.is_valid:
        raise ValueError('Invalid derived ocean polygon')
    return frame.unproject(ocean), {'status': 'directed-coastline-derived-not-surveyed',
            'coastlineWayIds': sorted({source_id for source_id, _ in coast}),
            'rule': 'Native coastline has land on the left and sea on the right',
            'ruleSource': 'https://wiki.openstreetmap.org/wiki/Tag:natural=coastline',
            'seaFaces': len(sea), 'landFaces': len(polygons)-len(sea),
            'sideSamples': samples, 'areaSquareMetres': ocean.area, **problems}
