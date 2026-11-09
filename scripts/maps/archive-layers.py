"""Stream exact source features into reproducible 50,000-record source archives."""
import collections
import gzip
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'city'))
from json_layers import JsonStream

source, output = Path(sys.argv[1]), Path(sys.argv[2])
allowed = {'building', 'road', 'landuse', 'water', 'waterway', 'vegetation', 'surface', 'poi', 'place'}
counts, archives, current, stream, raw = collections.Counter(), [], None, None, None
accounting = collections.defaultdict(collections.Counter)
try:
    with source.open() as file:
        decoder = JsonStream(file)
        for layer, feature in decoder.features():
            if layer not in allowed:
                raise ValueError('Unknown map layer: ' + layer)
            if current != layer or counts[layer] % 50000 == 0:
                if stream:
                    stream.write(b']}')
                    stream.close()
                    raw.close()
                name = f'source-{layer}-{counts[layer] // 50000}.geojson.gz'
                archives.append({'file': name, 'layer': layer})
                # Empty filename and fixed mtime make repeated archives identical.
                raw = (output / name).open('wb')
                stream = gzip.GzipFile(filename='', mode='wb', fileobj=raw, compresslevel=9, mtime=0)
                stream.write(b'{"type":"FeatureCollection","features":[')
                current = layer
            elif counts[layer] % 50000:
                stream.write(b',')
            stream.write(json.dumps(feature, separators=(',', ':')).encode())
            counts[layer] += 1
            accounting[layer][feature.get('properties', {}).get('accounting_scope', 'UNCLASSIFIED')] += 1
        if set(decoder.layer_names) - allowed:
            raise ValueError('Unknown empty map source layer')
        for layer in decoder.layer_names:
            counts.setdefault(layer, 0)
    if stream:
        stream.write(b']}')
        stream.close()
        raw.close()
        stream = raw = None
    index = {'layers': dict(counts), 'accountingCounts': {layer: dict(rows) for layer, rows in accounting.items()}, 'archives': archives, 'decoderPeakBufferCharacters': decoder.peak_buffer_chars}
    (output / '.source-index.json').write_text(json.dumps(index))
    print(json.dumps({'sourceArchives': len(archives), 'features': sum(counts.values()), 'decoderPeakBufferCharacters': decoder.peak_buffer_chars}))
finally:
    if stream:
        stream.close()
    if raw:
        raw.close()
