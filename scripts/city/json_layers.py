"""Bounded streaming reader for the city extractor's GeoJSON layer arrays."""
import json


class JsonStream:
    def __init__(self, source, chunk_size=65536, max_value_chars=8 * 1024 * 1024):
        self.source, self.chunk_size, self.limit = source, chunk_size, max_value_chars
        self.buffer, self.position, self.eof = '', 0, False
        self.decoder = json.JSONDecoder()
        self.peak_buffer_chars = 0
        self.layer_names = []

    def read_more(self):
        self.buffer = self.buffer[self.position:]
        self.position = 0
        text = self.source.read(self.chunk_size)
        self.eof = not text
        self.buffer += text
        self.peak_buffer_chars = max(self.peak_buffer_chars, len(self.buffer))
        if len(self.buffer) > self.limit + self.chunk_size:
            raise ValueError('A source feature exceeds the bounded decoder limit')

    def peek(self):
        while True:
            while self.position < len(self.buffer) and self.buffer[self.position].isspace():
                self.position += 1
            if self.position < len(self.buffer):
                return self.buffer[self.position]
            if self.eof:
                return ''
            self.read_more()

    def expect(self, value):
        if self.peek() != value:
            raise ValueError('Invalid map layer JSON: expected ' + value)
        self.position += 1

    def value(self):
        self.peek()
        while True:
            try:
                value, end = self.decoder.raw_decode(self.buffer, self.position)
                if end - self.position > self.limit:
                    raise ValueError('A source feature exceeds the bounded decoder limit')
                self.position = end
                return value
            except json.JSONDecodeError as error:
                if self.eof:
                    raise ValueError('Truncated or invalid source feature') from error
                self.read_more()

    def features(self):
        self.expect('{')
        seen = set()
        while self.peek() != '}':
            layer = self.value()
            if not isinstance(layer, str) or layer in seen:
                raise ValueError('Invalid or duplicate layer name')
            seen.add(layer)
            self.layer_names.append(layer)
            self.expect(':')
            self.expect('[')
            while self.peek() != ']':
                feature = self.value()
                if not isinstance(feature, dict) or feature.get('type') != 'Feature':
                    raise ValueError('Invalid GeoJSON feature in ' + layer)
                yield layer, feature
                if self.peek() != ']':
                    self.expect(',')
                    if self.peek() == ']':
                        raise ValueError('Trailing comma in layer array')
            self.expect(']')
            if self.peek() != '}':
                self.expect(',')
                if self.peek() == '}':
                    raise ValueError('Trailing comma in layer object')
        self.expect('}')
        if self.peek():
            raise ValueError('Unexpected data after map layers')


