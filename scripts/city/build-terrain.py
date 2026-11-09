"""Bounded offline DEM preparation. Does not enable terrain in the released world.

Terrarium samples are pixel centres. Each 257x257 output includes its east/south
neighbour's first sample, so bilinear interpolation agrees across chunk borders.
Only public elevation data is downloaded; no imagery or account access is used.
"""
import argparse
import concurrent.futures
import gzip
import hashlib
import json
import math
import pathlib
import struct
import urllib.request
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
SOURCE = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png'
MAX_PNG = 512 * 1024
NO_DATA = -2147483648


def decode_png(data):
    """Strict bounded 8-bit RGB/RGBA PNG decoder; reject unsupported inputs."""
    if len(data) > MAX_PNG or data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError('Invalid terrain PNG signature/size')
    offset, compressed, header, ended = 8, bytearray(), None, False
    while offset + 12 <= len(data):
        length = struct.unpack_from('>I', data, offset)[0]
        kind = data[offset + 4:offset + 8]
        end = offset + 12 + length
        if end > len(data):
            raise ValueError('Truncated terrain PNG')
        payload = data[offset + 8:end - 4]
        crc = struct.unpack_from('>I', data, end - 4)[0]
        if zlib.crc32(kind + payload) & 0xffffffff != crc:
            raise ValueError('Terrain PNG checksum mismatch')
        if kind == b'IHDR':
            if header is not None or length != 13:
                raise ValueError('Invalid terrain PNG header')
            header = struct.unpack('>IIBBBBB', payload)
        elif kind == b'IDAT':
            compressed.extend(payload)
        elif kind == b'IEND':
            ended = True
            break
        offset = end
    if not ended or not header:
        raise ValueError('Incomplete terrain PNG')
    width, height, depth, colour, compression, filtering, interlace = header
    if (width, height, depth, compression, filtering, interlace) != (256, 256, 8, 0, 0, 0) or colour not in (2, 6):
        raise ValueError('Unsupported terrain PNG format')
    channels = 3 if colour == 2 else 4
    stride, maximum = width * channels, height * (width * channels + 1)
    decoder = zlib.decompressobj()
    raw = decoder.decompress(compressed, maximum + 1)
    if len(raw) != maximum or not decoder.eof or decoder.unused_data:
        raise ValueError('Invalid terrain PNG decoded size')
    previous, values = bytearray(stride), []
    for y in range(height):
        start = y * (stride + 1)
        method, row = raw[start], bytearray(raw[start + 1:start + 1 + stride])
        if method > 4:
            raise ValueError('Invalid PNG filter')
        for i in range(stride):
            left = row[i - channels] if i >= channels else 0
            above = previous[i]
            corner = previous[i - channels] if i >= channels else 0
            if method == 1:
                prediction = left
            elif method == 2:
                prediction = above
            elif method == 3:
                prediction = (left + above) // 2
            elif method == 4:
                p = left + above - corner
                distances = (abs(p - left), abs(p - above), abs(p - corner))
                prediction = (left, above, corner)[distances.index(min(distances))]
            else:
                prediction = 0
            row[i] = (row[i] + prediction) & 255
        for x in range(width):
            r, g, b = row[x * channels:x * channels + 3]
            if channels == 4 and row[x * channels + 3] != 255:
                raise ValueError('No-data alpha in terrain PNG')
            value = r * 256 + g + b / 256 - 32768
            if not -12000 <= value <= 9000:
                raise ValueError('Invalid/no-data elevation; never substitute flat land')
            values.append(value)
        previous = row
    return values


def tile_position(lon, lat, zoom):
    n = 2 ** zoom
    return ((lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def prepare(offline=False):
    zoom = 12
    region = json.loads((ROOT / 'docs/realism/regional-map-candidate-summary.json').read_text())
    bounds = region['bounds']
    west, north = tile_position(bounds[0], bounds[3], zoom)
    east, south = tile_position(bounds[2], bounds[1], zoom)
    x0, y0, x1, y1 = math.floor(west), math.floor(north), math.floor(east), math.floor(south)
    if (x1 - x0 + 2) * (y1 - y0 + 2) > 160:
        raise ValueError('Terrain source exceeds regional download budget')
    cache = ROOT / '.cache/city-production/terrain-sources'
    cache.mkdir(parents=True, exist_ok=True)

    def acquire(key):
        x, y = key
        path = cache / f'{zoom}-{x}-{y}.png'
        pin_path = path.with_suffix('.json')
        url = SOURCE.format(z=zoom, x=x, y=y)
        if path.exists() and pin_path.exists():
            data, pin = path.read_bytes(), json.loads(pin_path.read_text())
            if hashlib.sha256(data).hexdigest() != pin['sha256'] or pin['url'] != url:
                raise ValueError(f'Cached terrain pin mismatch: {key}')
        else:
            if offline:
                raise ValueError(f'Missing cached terrain source: {key}')
            request = urllib.request.Request(url, headers={'User-Agent': 'Worldfolk-offline-terrain-preparation/1'})
            with urllib.request.urlopen(request, timeout=45) as response:
                data = response.read(MAX_PNG + 1)
                pin = {'url': url, 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data),
                       'providerLastModified': response.headers.get('Last-Modified'), 'acquisitionDate': None}
            decode_png(data)  # Validate before making this a reusable source pin.
            temporary = path.with_suffix('.part')
            temporary.write_bytes(data)
            temporary.replace(path)
            pin_path.write_text(json.dumps(pin, indent=2) + '\n')
        return key, decode_png(data), pin

    keys = [(x, y) for x in range(x0, x1 + 2) for y in range(y0, y1 + 2)]
    samples, pins = {}, []
    # Two connections maximum: regional build preparation, never player requests.
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        for key, values, pin in executor.map(acquire, keys):
            samples[key] = values
            pins.append(pin)
    identity = {'sourcePins': pins, 'builderSha256': hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(), 'zoom': zoom}
    version = hashlib.sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()[:16]
    output = ROOT / 'public/game/assets/terrain' / version
    output.mkdir(parents=True, exist_ok=True)
    chunks, total, minimum, maximum, invalid_count = [], 0, math.inf, -math.inf, 0
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            original = [samples[x + u // 256, y + v // 256][(v % 256) * 256 + u % 256]
                        for v in range(257) for u in range(257)]
            # The provider has a deep negative stripe at the Greenwich tile seam.
            # Keep the raw pinned source, flag the implausible regional samples as
            # holes, and require repair/control evidence. Never flatten/fill them.
            values = [round(v * 10) if -250 <= v <= 1500 else NO_DATA for v in original]
            valid = [v for v in values if v != NO_DATA]
            invalid = len(values) - len(valid)
            invalid_count += invalid
            raw = struct.pack('<' + 'i' * len(values), *values)
            packed = gzip.compress(raw, compresslevel=9, mtime=0)
            if len(packed) > 100000:
                raise ValueError('Terrain chunk exceeds transfer budget')
            name = f'{x}-{y}.bin.gz'
            (output / name).write_bytes(packed)
            total += len(packed)
            low, high = min(valid) / 10, max(valid) / 10
            minimum, maximum = min(minimum, low), max(maximum, high)
            chunks.append({'key': f'{x}/{y}', 'x': x, 'y': y, 'url': f'{version}/{name}', 'bytes': len(raw),
                           'compressedBytes': len(packed), 'sha256': hashlib.sha256(raw).hexdigest(), 'min': low, 'max': high, 'noDataSamples': invalid})
    if total > 8000000:
        raise ValueError('Terrain regional transfer budget exceeded')
    manifest = {'schemaVersion': 1, 'status': 'prepared-not-gameplay-enabled', 'version': version,
                'zoom': zoom, 'gridSize': 257, 'encoding': 'int32-le-decimetres', 'sampleLocation': 'pixel-centre-east-south-overlap',
                'bounds': bounds, 'tileRange': [x0, y0, x1, y1], 'chunks': chunks,
                'compressedBytes': total, 'min': minimum, 'max': maximum, 'noDataValue': NO_DATA,
                'noDataSamplesIncludingSharedEdges': invalid_count,
                'qualityGate': 'Flag samples outside regional review range [-250,1500] m as missing; preserve source bytes. Investigate Greenwich seam artifacts before gameplay activation.',
                'nominalSampleSpacingMetres': round(40075016.686 / (2 ** zoom * 256) * math.cos(math.radians(5.8)), 2),
                'source': {'provider': 'Mapzen / Tilezen Terrain Tiles, AWS Open Data',
                           'registry': 'https://registry.opendata.aws/terrain-tiles/',
                           'encodingDocumentation': 'https://github.com/tilezen/joerd/blob/master/docs/formats.md',
                           'rights': 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
                           'attribution': 'Mapzen terrain; SRTM / GMTED2010 data courtesy of USGS; ETOPO1 courtesy of NOAA.',
                           'reviewed': '2026-10-23', 'acquisitionDate': None,
                           'verticalDatum': 'Per-tile provenance not supplied; establish datum against surveyed control before accuracy acceptance.',
                           'modifications': 'Terrarium RGB decoded to metres, quantized to 0.1 m (not 0.1 m accuracy), duplicated east/south edge samples, gzip packed.',
                           'sourcePins': pins},
                'limitations': ['Historical merged DEM, not a current 2026 ground survey.',
                                'Approximately 38 m sample spacing cannot resolve kerbs, gutters, stairs or every small mound.',
                                'Merged DEM may include canopy/building artifacts and shoreline uncertainty; validate before grounding authored places.',
                                'Negative bathymetric heights are retained; water surfaces need separate consistent geometry.',
                                'Gameplay integration requires shared camera, object, road, bridge, collision and server height rules.']}
    (output.parent / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    summary = {key: value for key, value in manifest.items() if key not in ('chunks', 'source')}
    summary.update({'chunkCount': len(chunks), 'sourceTileCount': len(pins), 'manifest': 'public/game/assets/terrain/manifest.json',
                    'sourceIdentitySha256': hashlib.sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()})
    (ROOT / 'docs/realism/terrain-generation-summary.json').write_text(json.dumps(summary, indent=2) + '\n')
    print(json.dumps(summary))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--offline', action='store_true', help='Require cached checksum-pinned tiles; never access a network.')
    prepare(parser.parse_args().offline)
