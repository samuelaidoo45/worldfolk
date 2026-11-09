"""Witness retained route edges and coastal water against the exact native OSM file.

Build-time only. No locations cache or complete-country node table is needed.
This proves the represented edges, not completeness of every omitted OSM way,
official administrative boundaries, current photographs or playable migration.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
import math
from pathlib import Path
import os
import tempfile
from datetime import datetime, timezone
import resource
import sys
import time

import osmium
from shapely.geometry import LineString, Point, box, shape
from json_layers import JsonStream


def sha(file):
    with open(file, 'rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def access_flags(tags):
    public = tags.get('access') not in ('no', 'private')
    highway = tags.get('highway')
    driving = public and highway not in ('footway', 'path', 'pedestrian', 'steps', 'cycleway', 'bridleway', 'corridor') and tags.get('motor_vehicle', tags.get('vehicle')) not in ('no', 'private')
    walking = public and highway not in ('motorway', 'motorway_link', 'trunk', 'trunk_link') and tags.get('foot') not in ('no', 'private')
    oneway = -1 if tags.get('oneway') == '-1' else 1 if tags.get('oneway') in ('yes', '1', 'true') or tags.get('junction') == 'roundabout' else 0
    return (1 if driving and oneway != -1 else 0) | (2 if driving and oneway != 1 else 0) | (4 if walking else 0)


def coordinate_pairs(geometry):
    kind = geometry['type']
    require(kind in ('LineString', 'MultiLineString'), 'Road must contain native line runs')
    runs = [geometry['coordinates']] if kind == 'LineString' else geometry['coordinates']
    result = Counter()
    for run in runs:
        for a, b in zip(run, run[1:]):
            if math.hypot((a[0]-b[0])*110800, (a[1]-b[1])*111320) > .05:
                result[tuple(a)+tuple(b)] += 1
    return result


def audit(candidate, native_file, pin_file, controls):
    started = time.monotonic()
    recipe_sha = sha(__file__)
    input_hashes = {name: sha(candidate/name) for name in ('source.json', 'graph.json', 'graph-provenance.json', 'layers.json')}
    require(isinstance(controls, list) and controls, 'Explicit coast sanity controls required')
    for control in controls:
        require(isinstance(control.get('id'), str) and type(control.get('water')) is bool and len(control.get('position', [])) == 2 and all(type(x) in (float, int) and math.isfinite(x) for x in control['position']), 'Invalid coast control')
    metadata = json.loads((candidate/'source.json').read_text())
    pin = json.loads(pin_file.read_text())
    source_sha = sha(native_file)
    require(source_sha == metadata['sha256'] == pin['sha256'], 'Native source checksum does not match candidate and pin')
    require(metadata.get('source') == pin.get('url') and pin.get('url') and 'latest' not in pin['url'], 'Use an exact dated source URL')
    graph = json.loads((candidate/'graph.json').read_text())
    provenance = json.loads((candidate/'graph-provenance.json').read_text())
    nodes, edges = graph['nodes'], graph['edges']
    node_ids, way_ids = provenance['nodeIds'], provenance['wayIds']
    require(len(node_ids) == len(nodes) and len(way_ids) == len(graph['names']), 'Provenance lengths differ from graph')
    require(len(set(node_ids)) == len(node_ids) and len(set(way_ids)) == len(way_ids), 'Duplicate native provenance')
    require(nodes and all(len(p) == 2 and all(type(x) in (float, int) and math.isfinite(x) for x in p) for p in nodes), 'Invalid graph coordinates')
    actual_bounds = [min(p[0] for p in nodes), min(p[1] for p in nodes), max(p[0] for p in nodes), max(p[1] for p in nodes)]
    require(actual_bounds == graph['bounds'] == metadata['graphBounds'], 'Graph bounds differ from retained nodes')
    require(box(*metadata['displayBounds']).covers(box(*actual_bounds)), 'Graph endpoints outside display envelope')
    node_index = {native_id: index for index, native_id in enumerate(node_ids)}
    way_index = {native_id: index for index, native_id in enumerate(way_ids)}
    by_way = defaultdict(list)
    for index, edge in enumerate(edges):
        require(len(edge) == 6 and all(isinstance(x, (int, float)) and math.isfinite(x) for x in edge), 'Invalid graph edge')
        a, b, distance, speed, flags, way = edge
        require(all(type(x) is int for x in (a, b, flags, way)) and 0 <= a < len(nodes) and 0 <= b < len(nodes) and 0 <= way < len(way_ids), 'Invalid edge indexes')
        require(a != b and distance > 0 and speed >= 0 and 0 < flags < 8, 'Invalid edge geometry or access')
        by_way[way].append(index)
    observed_nodes, observed_ways = set(), set()
    native_restrictions, coast_refs = Counter(), {}

    class Witness(osmium.SimpleHandler):
        def node(self, node):
            index = node_index.get(node.id)
            if index is None:
                return
            require(node.location.valid(), 'Missing native node coordinate')
            position = [round(node.location.lon, 7), round(node.location.lat, 7)]
            require(position == nodes[index], 'Graph node differs from native coordinate: '+str(node.id))
            observed_nodes.add(node.id)

        def way(self, way):
            if way.tags.get('natural') == 'coastline' and way.id in metadata['ocean'].get('coastlineWayIds', []):
                coast_refs[way.id] = [node.ref for node in way.nodes]
            index = way_index.get(way.id)
            if index is None:
                return
            observed_ways.add(way.id)
            tags = dict(way.tags)
            require(tags.get('highway') and tags['highway'] not in ('proposed', 'construction', 'raceway'), 'Graph uses non-routable native way')
            refs = [node.ref for node in way.nodes]
            available = Counter(zip(refs, refs[1:]))
            required = Counter()
            for edge_index in by_way.get(index, []):
                a, b, _, _, flags, _ = edges[edge_index]
                required[node_ids[a], node_ids[b]] += 1
                require(flags == access_flags(tags), 'Native access/direction flags differ: '+str(way.id))
            require(not required-available, 'Invented or duplicated native road segment: '+str(way.id))

        def relation(self, relation):
            tags = dict(relation.tags)
            if tags.get('type') != 'restriction' or not tags.get('restriction') or any(value in tags.get('except', '') for value in ('motorcar', 'motor_vehicle')):
                return
            members = {member.role: (member.type, member.ref) for member in relation.members}
            if not all(role in members for role in ('from', 'via', 'to')) or members['via'][0] != 'n':
                return
            a, via, b = members['from'][1], members['via'][1], members['to'][1]
            if a in way_index and b in way_index and via in node_index:
                native_restrictions[way_index[a], node_index[via], way_index[b], tags['restriction']] += 1

    Witness().apply_file(str(native_file))
    require(len(observed_nodes) == len(nodes) and len(observed_ways) == len(way_ids), 'Missing native graph identities')
    require(native_restrictions == Counter(map(tuple, graph['restrictions'])), 'Native retained turn restrictions differ')
    require(set(coast_refs) == set(metadata['ocean'].get('coastlineWayIds', [])), 'Missing native coastline identities')
    rendered, scopes, ocean = set(), Counter(), None
    with (candidate/'layers.json').open() as source:
        stream = JsonStream(source)
        for layer, feature in stream.features():
            props = feature.get('properties', {})
            if layer == 'water' and feature.get('id') == 0 and props.get('class') == 'ocean':
                require(ocean is None, 'Duplicate ocean')
                ocean = shape(feature['geometry'])
            if layer != 'road':
                continue
            require(props.get('osm_type') == 'way' and feature['id'] == props.get('osm_id'), 'Road native identity differs')
            scopes[props.get('coverage_scope', 'missing')] += 1
            index = way_index.get(feature['id'])
            if index is None:
                continue
            require(index not in rendered, 'Duplicate rendered native road')
            rendered.add(index)
            expected = Counter(tuple(nodes[edges[i][0]])+tuple(nodes[edges[i][1]]) for i in by_way.get(index, []))
            require(coordinate_pairs(feature['geometry']) == expected, 'Rendered road and graph segments differ: '+str(feature['id']))
    require(set(by_way).issubset(rendered), 'Routable ways missing from rendered roads')
    require(ocean is not None and not ocean.is_empty and ocean.is_valid, 'Missing or invalid ocean polygon')
    require(all(metadata['ocean'].get(key) == 0 for key in ('cuts', 'dangles', 'invalidRings')), 'Unresolved source coastline topology')
    coast_nodes = {node for refs in coast_refs.values() for node in refs}
    positions = {}

    class CoastNodes(osmium.SimpleHandler):
        def node(self, node):
            if node.id in coast_nodes and node.location.valid():
                positions[node.id] = (node.location.lon, node.location.lat)

    CoastNodes().apply_file(str(native_file))
    require(len(positions) == len(coast_nodes), 'Missing coastline node coordinates')
    domain = box(*metadata['displayBounds'])
    side_samples = 0
    for refs in coast_refs.values():
        for first, second in zip(refs, refs[1:]):
            a, b = positions[first], positions[second]
            clipped = LineString([a, b]).intersection(domain)
            if clipped.is_empty or clipped.geom_type != 'LineString' or clipped.length < 1e-8:
                continue
            midpoint = clipped.interpolate(.5, normalized=True)
            sx = 111320*math.cos(math.radians(midpoint.y))
            dx, dy = (b[0]-a[0])*sx, (b[1]-a[1])*111320
            length = math.hypot(dx, dy)
            if length < .001:
                continue
            for sign, wet in ((1, True), (-1, False)):
                point = Point(midpoint.x+sign*dy/length*.05/sx, midpoint.y-sign*dx/length*.05/111320)
                if domain.contains(point):
                    require(ocean.contains(point) == wet, 'Ocean violates native coastline direction')
                    side_samples += 1
    require(side_samples > 0, 'No independent coastline side samples')
    for control in controls:
        point = Point(control['position'])
        require(domain.contains(point), 'Coast control outside display bounds')
        require(ocean.contains(point) == control['water'], 'Coast control failed: '+control['id'])
    require(source_sha == sha(native_file), 'Native source changed during audit')
    require(input_hashes == {name: sha(candidate/name) for name in input_hashes}, 'Candidate changed during audit')
    require(recipe_sha == sha(__file__), 'Audit recipe changed during execution')
    return {'schemaVersion': 1, 'status': 'represented-native-edges-and-coast-witnessed', 'mapActivationAccepted': False,
            'completedAt': datetime.now(timezone.utc).isoformat(), 'auditScriptSha256': recipe_sha,
            'elapsedSeconds': round(time.monotonic()-started, 2), 'processPeakRssBytes': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * (1 if sys.platform == 'darwin' else 1024),
            'sourceUrl': pin['url'], 'sourceDataThrough': pin.get('providerDataThrough'), 'sourceSha256': source_sha, 'inputSha256': input_hashes,
            'graphNodesWitnessed': len(observed_nodes), 'graphWaysWitnessed': len(observed_ways), 'nativeConsecutiveEdges': len(edges),
            'retainedRestrictions': sum(native_restrictions.values()), 'renderedRoutableWays': len(rendered), 'roadCoverageScopes': dict(scopes),
            'nativeCoastWays': len(coast_refs), 'coastSideSamples': side_samples, 'controls': controls, 'decoderPeakBufferCharacters': stream.peak_buffer_chars,
            'limitations': ['Does not prove completeness of omitted native ways or exact private/non-routing road geometry.', 'Named coast controls are geographic sanity checks, not surveyed/current image evidence.', 'Official district reconciliation, T3 references, saved-life migration, terrain grounding and gameplay/device acceptance remain open.']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ('candidate', 'native-source', 'source-pin', 'controls', 'output'):
        parser.add_argument('--'+option, required=True, type=Path)
    args = parser.parse_args()
    result = audit(args.candidate, args.native_source, args.source_pin, json.loads(args.controls.read_text()))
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
    print(json.dumps({key: result[key] for key in ('status', 'nativeConsecutiveEdges', 'coastSideSamples', 'mapActivationAccepted')}))


if __name__ == '__main__':
    main()
