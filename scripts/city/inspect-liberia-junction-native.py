import json,hashlib,osmium
from pathlib import Path
src=Path('.cache/city-production/sources/ghana-261022.osm.pbf');pin=json.loads(Path('docs/realism/map-source-candidate.json').read_text());bounds=[-.1991,5.5505,-.1982,5.5512]
def sha():
 h=hashlib.sha256()
 with src.open('rb') as f:
  for b in iter(lambda:f.read(1048576),b''):h.update(b)
 return h.hexdigest()
assert sha()==pin['sha256']
inside={};nodes=[]
class Nodes(osmium.SimpleHandler):
 def node(self,n):
  x,y=n.location.lon,n.location.lat
  if bounds[0]<=x<=bounds[2] and bounds[1]<=y<=bounds[3]:
   inside[n.id]=[x,y]
   if n.tags:nodes.append(dict(osmType='node',osmId=n.id,position=[x,y],tags=dict(n.tags),version=n.version,lastMapEdit=str(n.timestamp)))
   if len(inside)>5000:raise ValueError('junction node bound exceeded')
Nodes().apply_file(str(src),locations=False)
ways=[];wanted=set()
class Ways(osmium.SimpleHandler):
 def way(self,w):
  refs=[n.ref for n in w.nodes]
  if w.id==525669426 or any(n in inside for n in refs):
   wanted.update(refs);ways.append(dict(osmType='way',osmId=w.id,nodeIds=refs,tags=dict(w.tags),version=w.version,lastMapEdit=str(w.timestamp)))
   if len(ways)>5000 or len(wanted)>50000:raise ValueError('junction context bound exceeded')
Ways().apply_file(str(src),locations=False)
coords=inside.copy()
class Coords(osmium.SimpleHandler):
 def node(self,n):
  if n.id in wanted and n.id not in coords:coords[n.id]=[n.location.lon,n.location.lat]
Coords().apply_file(str(src),locations=False)
for w in ways:
 assert all(n in coords for n in w['nodeIds'])
 w['coordinates']=[coords[n] for n in w['nodeIds']]
assert sha()==pin['sha256']
out=dict(reviewed='2026-11-03',sourceFile=str(src),rights='OpenStreetMap contributors / ODbL1.0; map edits are not image capture dates.',sourceUrl=pin['url'],sourceSha256=pin['sha256'],dataThrough=pin['providerDataThrough'],bounds=bounds,insideNodeCount=len(inside),taggedNodes=nodes,ways=ways,scope='Every tagged node inside bounds, every full way with a native node inside, and declared upstream incoming way525669426 for continuous approach braking. Crossing-only ways without an interior node and relations are not a complete geometry inventory.',activated=False)
Path('docs/realism/liberia-junction-native.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(dict(insideNodes=len(inside),taggedNodes=nodes,ways=[dict(osmId=w['osmId'],tags=w['tags'],nodes=len(w['nodeIds'])) for w in ways])))
