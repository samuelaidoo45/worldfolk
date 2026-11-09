// Bounded local chunk decode, used by the fixture and upcoming gameplay streamer.
async function readBounded(stream, maximum) {
  if (!stream) throw Error('Missing environment response body');
  const reader = stream.getReader(), chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) {await reader.cancel(); throw Error('Environment response exceeds byte budget');}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const bytes = new Uint8Array(size);
  let offset = 0; for (const chunk of chunks) {bytes.set(chunk, offset); offset += chunk.byteLength;}
  return bytes;
}
export async function loadEnvironmentManifest({base = new URL('./assets/environment/', import.meta.url), fetcher = fetch, signal} = {}) {
  const response = await fetcher(new URL('manifest.json', base), {signal});
  if (!response.ok) throw Error('Environment index unavailable: ' + response.status);
  const bytes = await readBounded(response.body, 524288);
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (data.schemaVersion !== 1 || !/^[a-f0-9]{16}$/.test(data.version || '') || data.cellMetres !== 256 || !data.frame?.origin?.every(Number.isFinite) || data.frame.origin.length !== 2 || !Number.isFinite(data.frame.longitudeScale) || !Number.isFinite(data.frame.latitudeScale) || data.frame.longitudeScale <= 0 || data.frame.latitudeScale <= 0 || !Array.isArray(data.chunks) || data.chunks.length > 4096) throw Error('Invalid environment index');
  if (Math.abs(data.frame.origin[0]) > 180 || Math.abs(data.frame.origin[1]) > 85 || data.frame.longitudeScale < 100000 || data.frame.longitudeScale > 112000 || data.frame.latitudeScale < 110000 || data.frame.latitudeScale > 112000) throw Error('Invalid Accra environment coordinate frame');
  const seen = new Set();
  for (const entry of data.chunks) {
    if (!/^-?\d+_-?\d+$/.test(entry.key || '') || seen.has(entry.key) || !Number.isInteger(entry.count) || entry.count < 0 || entry.count > 256 || !Number.isInteger(entry.bytes) || entry.bytes < 0 || entry.bytes > 32768 || !/^[a-f0-9]{64}$/.test(entry.sha256 || '')) throw Error('Invalid environment index entry');
    if (!new URL(entry.url, base).href.startsWith(new URL(base).href)) throw Error('Environment index escapes asset prefix');
    seen.add(entry.key);
  }
  signal?.throwIfAborted();
  return data;
}
export async function loadEnvironmentChunk(entry, {base = new URL('./assets/environment/', import.meta.url), fetcher = fetch, signal} = {}) {
  if (!entry || entry.bytes > 32768 || entry.count > 256 || !/^[a-f0-9]{64}$/.test(entry.sha256 || '')) throw Error('Invalid environment chunk descriptor');
  const url = new URL(entry.url, base);
  if (!url.href.startsWith(new URL(base).href)) throw Error('Environment chunk escapes its local asset prefix');
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const response = await fetcher(url, {signal});
  if (!response.ok) throw Error('Environment chunk unavailable: ' + response.status);
  let bytes = await readBounded(response.body, 65536);
  if (bytes[0] === 31 && bytes[1] === 139) bytes = await readBounded(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')), 32768);
  if (bytes.length !== entry.bytes) throw Error('Environment decoded length mismatch');
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(v => v.toString(16).padStart(2, '0')).join('');
  if (digest !== entry.sha256) throw Error('Environment checksum mismatch');
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (data.schemaVersion !== 1 || data.key !== entry.key || data.estimated !== true || !Array.isArray(data.points) || data.points.length !== entry.count) throw Error('Invalid environment chunk schema');
  for (const row of data.points) if (!Array.isArray(row) || row.length !== 6 || !row.every(Number.isFinite) || ![0,1,2].includes(row[1])) throw Error('Invalid environment point');
  return data;
}
