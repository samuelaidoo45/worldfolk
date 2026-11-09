import json,hashlib,osmium,sys
if sys.argv[1:] not in ([],['--verify']):raise ValueError('Expected --verify or no arguments')
from pathlib import Path
from shapely.geometry import LineString,box
source=Path('.cache/city-production/sources/ghana-261022.osm.pbf')
pin=json.loads(Path('docs/realism/map-source-candidate.json').read_text())
def sha():
 h=hashlib.sha256()
 with source.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
 return h.hexdigest()
assert sha()==pin['sha256']
bounds=[-.1992,5.55045,-.1983,5.5511];region=box(*bounds)
ways=[];wanted=set();points=[]
class Select(osmium.SimpleHandler):
 def node(self,n):
  if n.tags.get('barrier') and bounds[0]<=n.location.lon<=bounds[2] and bounds[1]<=n.location.lat<=bounds[3]:points.append({'osmType':'node','osmId':n.id,'position':[n.location.lon,n.location.lat],'tags':dict(n.tags),'version':n.version,'lastMapEdit':str(n.timestamp)})
 def way(self,w):
  if w.tags.get('barrier') or w.id in [447600244,447600245,514875713,515937845,521717607,521717608,522486265,522486267,522486271,525669425,1096884134,637751058,637751059,637751066] or any(n.ref==9901764852 for n in w.nodes):
   refs=[n.ref for n in w.nodes];wanted.update(refs)
   if len(wanted)>500000:raise ValueError('bounded selected-node budget exceeded')
   ways.append({'osmType':'way','osmId':w.id,'nodeIds':refs,'tags':dict(w.tags),'version':w.version,'lastMapEdit':str(w.timestamp)})
Select().apply_file(str(source),locations=False)
coords={}
class Locate(osmium.SimpleHandler):
 def node(self,n):
  if n.id in wanted:coords[n.id]=[n.location.lon,n.location.lat]
Locate().apply_file(str(source),locations=False)
records=[];missing=[]
for w in ways:
 if any(n not in coords for n in w['nodeIds']):missing.append(w['osmId']);continue
 line=[coords[n] for n in w['nodeIds']]
 if len(line)>1 and LineString(line).intersects(region):w['coordinates']=line;records.append(w)
assert sha()==pin['sha256']
report={'reviewed':'2026-11-03','sourceFile':str(source),'sourceUrl':pin['url'],'sourceSha256':pin['sha256'],'sourceDataThrough':pin['providerDataThrough'],'bounds':bounds,'rights':'OpenStreetMap contributors / ODbL1.0','scope':'Full native barrier ways intersecting review rectangle, all eleven connected active-v1 roadway IDs/three northern building ways, and every way sharing gate node9901764852. Relations and untagged physical boundaries are not reconstructed. Map edit dates are not image capture/current condition. No map activation or admission.','selectedNodeBudget':500000,'selectedNodes':len(wanted),'missingCoordinateWays':missing,'ways':records,'barrierNodes':points,'activated':False}
output=Path('docs/realism/liberia-wave-native.json')
text=json.dumps(report,indent=2)+'\n'
if len(sys.argv)>1 and sys.argv[1]=='--verify':
 if output.read_text()!=text:raise ValueError('Native boundary snapshot does not reproduce')
else:output.write_text(text)
print(json.dumps({'barrierWayCount':sum(bool(w['tags'].get('barrier')) for w in records),'barrierNodes':len(points),'roadTags':[w['tags'] for w in records if w['osmId']==522486267],'selectedNodes':len(wanted),'missing':missing,'nativeBarrierIds':[w['osmId'] for w in records if w['tags'].get('barrier')]}))
