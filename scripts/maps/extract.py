"""Build a bounded ODbL game extract from a Geofabrik OSM PBF. No runtime OSM API calls."""
import osmium, json, math, sys, pathlib, re, hashlib, argparse, tempfile, shutil, atexit, os
from collections import Counter, defaultdict
from shapely import wkb
from shapely.geometry import mapping, shape, box, LineString, Point
from regional_geometry import coverage_context, retained_coverage, retained_road_pairs, retained_road_geometry, directed_ocean
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('source'); parser.add_argument('output'); parser.add_argument('--region-json'); parser.add_argument('--source-url')
parser.add_argument('--source-pin'); parser.add_argument('--legacy-manifest')
parser.add_argument('--road-context-metres', type=float, default=500)
parser.add_argument('--offshore-context-metres', type=float, default=3000)
args=parser.parse_args()
extractor_hash=hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()
geometry_recipe_hash=hashlib.sha256(pathlib.Path(__file__).with_name('regional_geometry.py').read_bytes()).hexdigest()
with open(args.source,'rb') as source:initial_checksum=hashlib.file_digest(source,'sha256').hexdigest()
if args.source_pin:
 pin=json.loads(pathlib.Path(args.source_pin).read_text())
 if pin.get('sha256')!=initial_checksum or pin.get('url')!=args.source_url or 'latest' in (args.source_url or ''):raise ValueError('Exact source URL and checksum must match the pin')
BBOX=(-.40,5.40,.12,5.83); region=box(*BBOX); boundary_bytes=None
if args.region_json:
 boundary_bytes=pathlib.Path(args.region_json).read_bytes();boundary=json.loads(boundary_bytes)
 region=shape(boundary['region']['geometry']); BBOX=tuple(region.bounds)
from shapely.prepared import prep
prepared_region=prep(region)
legacy=None; legacy_bytes=None
if args.legacy_manifest:
 legacy_bytes=pathlib.Path(args.legacy_manifest).read_bytes(); legacy=json.loads(legacy_bytes)
 if not re.fullmatch(r'[a-f0-9]{64}',legacy.get('sourceSha256','')):raise ValueError('Legacy manifest needs its exact source fingerprint')
coverage_region=retained_coverage(region,legacy['bounds'] if legacy else None); BBOX=tuple(coverage_region.bounds)
prepared_coverage=prep(coverage_region)
legacy_region=box(*legacy['bounds']) if legacy else None
frame,road_region,display_region=coverage_context(coverage_region,args.road_context_metres,args.offshore_context_metres)
prepared_roads=prep(road_region)
target=pathlib.Path(args.output).resolve()
if target.exists():raise ValueError('Refusing to overwrite an existing candidate directory')
target.parent.mkdir(parents=True,exist_ok=True)
lock_path=target.with_name(target.name+'.lock'); lock=lock_path.open('x'); lock.write(json.dumps({'pid':os.getpid(),'output':target.name}));lock.flush()
output=None;published=False
def cleanup():
 if output is not None and not published:shutil.rmtree(output,ignore_errors=True)
 lock.close();lock_path.unlink(missing_ok=True)
atexit.register(cleanup)
if target.exists():raise ValueError('Candidate appeared after acquiring its output lock')
output=pathlib.Path(tempfile.mkdtemp(prefix='.'+target.name+'.extract-',dir=target.parent))
layers={k:[] for k in ['building','road','landuse','water','waterway','vegetation','surface','poi','place']}
accounting_counts=defaultdict(Counter)
points={}; roads=[]; restrictions=[]; coast=[]; places={}
def inside(p): return BBOX[0]<=p[0]<=BBOX[2] and BBOX[1]<=p[1]<=BBOX[3] and prepared_coverage.covers(Point(p))
def accounting_scope(geom):
 if prepared_region.covers(geom):return 'region'
 if prepared_region.intersects(geom):return 'crosses-region'
 if legacy_region is not None and legacy_region.intersects(geom):return 'legacy-support'
 return 'connector-context'
def native(kind,id):return {'osm_type':kind,'osm_id':id}
def feature(layer,id,geom,props,identity=None):
 if geom.is_empty:return
 scope='context-water' if layer=='water' and id==0 and props.get('class')=='ocean' else accounting_scope(geom)
 accounting_counts[layer][scope]+=1
 if layer=='road' and legacy:props={**props,'coverage_scope':scope}
 layers[layer].append({'type':'Feature','id':id,'geometry':mapping(geom),'properties':{**props,'accounting_scope':scope,**(identity or {})}})
def number(v,default):
 try:return float(re.search(r'[\d.]+',str(v))[0])
 except:return default
def poi(id,t,p,identity):
 if not inside(p) or not t.get('name'):return
 kind=t.get('amenity') or t.get('shop') or t.get('tourism') or t.get('leisure') or t.get('place')
 if not kind:return
 props={'name':t['name'],'class':kind,'type':kind.replace('_',' ')}
 layer='place' if t.get('place') else 'poi'
 feature(layer,id,Point(p),props,identity)
 # Numeric IDs overlap between native node, way and relation namespaces.
 # Keep published feature IDs stable, but never drop a search record because
 # an unrelated namespace happens to have the same number.
 scope=accounting_scope(Point(p))
 places[identity['osm_type']+':'+str(identity['osm_id'])]={'name':t['name'],'type':props['type'],'detail':t.get('addr:suburb') or t.get('addr:city') or ('Accra' if scope=='region' else 'Legacy map support'),'lng':p[0],'lat':p[1],'accounting_scope':scope,**identity}
class Extract(osmium.SimpleHandler):
 count=0
 def node(self,n):
  if not n.location.valid():return
  p=(n.location.lon,n.location.lat); t=dict(n.tags)
  if t.get('natural')=='tree' and inside(p):feature('vegetation',n.id,Point(p),{'class':'tree','species':t.get('species',''),'genus':t.get('genus',''),'height':number(t.get('height'),0),'source':'mapped individual tree'},native('node',n.id))
  if t.get('name'):poi(n.id,t,p,native('node',n.id))
 def way(self,w):
  if not any(w.tags.get(k) for k in ['highway','natural','waterway','barrier']):return
  t=dict(w.tags)
  if not any(k in t for k in ['highway','natural','waterway','barrier']):return
  try:coords=[(round(n.lon,7),round(n.lat,7)) for n in w.nodes]
  except:return
  if len(coords)<2:return
  line=LineString(coords)
  if t.get('natural')=='coastline' and line.intersects(display_region):coast.append((w.id,line))
  h=t.get('highway')
  if not line.intersects(road_region if h else coverage_region):return
  identity=native('way',w.id)
  if t.get('natural')=='tree_row' or t.get('barrier')=='hedge':feature('vegetation',w.id,line.intersection(coverage_region),{'class':'hedge' if t.get('barrier')=='hedge' else 'tree_row','height':number(t.get('height'),0),'source':'mapped linear vegetation'},identity)
  if t.get('waterway'):feature('waterway',w.id,line.intersection(coverage_region),{'class':t['waterway'],'name':t.get('name','')},identity)
  if not h or h in ['proposed','construction','raceway']:return
  kind={'residential':'street','unclassified':'street','living_street':'street_limited','footway':'path','cycleway':'path','track':'service'}.get(h,h.replace('_link',''))
  props={'class':kind,'name':t.get('name',''),'surface':'unpaved' if t.get('surface') in ['unpaved','dirt','earth','ground','sand','gravel','laterite'] else t.get('surface',''),'oneway':-1 if t.get('oneway')=='-1' else 1 if t.get('oneway') in ['yes','1','true'] or t.get('junction')=='roundabout' else 0,'structure':'tunnel' if t.get('tunnel')=='yes' else 'bridge' if t.get('bridge')=='yes' else 'none','layer':int(number(t.get('layer'),0))}
  props.update({'surface_source':'mapped tag' if t.get('surface') else 'missing','surface_raw':t.get('surface',''),'width':number(t.get('width'),0),'lanes':number(t.get('lanes'),0),'sidewalk':t.get('sidewalk',''),'sidewalk:left':t.get('sidewalk:left',''),'sidewalk:right':t.get('sidewalk:right',''),'sidewalk:both':t.get('sidewalk:both',''),'sidewalk:surface':t.get('sidewalk:surface',''),'source:geometry':t.get('source:geometry',''),'source:date':t.get('source:date','')})
  refs=[n.ref for n in w.nodes]
  pairs=retained_road_pairs(refs,coords,prepared_roads)
  road_shape=retained_road_geometry(refs,coords,pairs)
  props['coverage_scope']='region' if region.covers(road_shape) else 'region-and-connector-context' if line.intersects(region) else 'connector-context'
  feature('road',w.id,road_shape,props,identity)
  public=t.get('access') not in ['no','private']; drive=public and h not in ['footway','path','pedestrian','steps','cycleway','bridleway','corridor'] and t.get('motor_vehicle',t.get('vehicle','yes')) not in ['no','private']; foot=public and h not in ['motorway','motorway_link','trunk','trunk_link'] and t.get('foot','yes') not in ['no','private']
  if not drive and not foot:return
  speed=min(100,number(t.get('maxspeed'),{'motorway':90,'trunk':70,'primary':50,'secondary':45,'tertiary':40,'service':20}.get(kind,30))) / 3.6
  flags=(1 if drive and props['oneway']!=-1 else 0)|(2 if drive and props['oneway']!=1 else 0)|(4 if foot else 0)
  retained={node for pair in pairs for node in pair}
  for node,p in zip(refs,coords):
   if node in retained:points[node]=p
  roads.append((w.id,pairs,speed,flags,t.get('name','')))
 def area(self,a):
  self.count+=1
  if self.count%100000==0:print(f'Processed {self.count} areas; retained {len(layers["building"])} Accra buildings',flush=True)
  t=dict(a.tags)
  building=t.get('building') not in [None,'no']; water=t.get('natural')=='water' or t.get('water') or t.get('landuse')=='reservoir'
  land=t.get('landuse') or t.get('leisure') or t.get('natural') or ('parking' if t.get('amenity')=='parking' else None)
  if t.get('boundary') or not (building or water or land in ['residential','commercial','industrial','retail','park','garden','pitch','grass','meadow','forest','wood','sand','beach','scrub','farmland','cemetery','parking','recreation_ground'] or t.get('surface') or any(t.get(k) for k in ['amenity','shop','tourism','leisure'])):return
  try:g=wkb.loads(osmium.geom.WKBFactory().create_multipolygon(a),hex=True)
  except:return
  if not g.intersects(coverage_region):return
  try:g=g.intersection(coverage_region)
  except:g=g.buffer(0).intersection(coverage_region)
  if g.is_empty:return
  identity=native('way' if a.from_way() else 'relation',a.orig_id())
  p=g.representative_point();poi(a.id,t,(p.x,p.y),identity)
  if t.get('surface') and not building:feature('surface',a.id,g,{'class':'surface','surface':t['surface'],'name':t.get('name',''),'source':'mapped surface polygon'},identity)
  if building:
   feature('building',a.id,g,{'height':max(3,number(t.get('height'),number(t.get('building:levels'),1.5)*3)),'min_height':number(t.get('min_height'),0),'class':t['building'],'name':t.get('name',''),'amenity':t.get('amenity',''),'shop':t.get('shop',''),'religion':t.get('religion',''),'building:material':t.get('building:material',''),'building:colour':t.get('building:colour',''),'roof:colour':t.get('roof:colour',''),'roof:shape':t.get('roof:shape',''),'building:levels':t.get('building:levels',''),'height_source':'mapped height' if t.get('height') else 'mapped levels' if t.get('building:levels') else 'estimated default','roof:material':t.get('roof:material',''),'roof:height':t.get('roof:height',''),'roof:direction':t.get('roof:direction','')},identity)
  elif water:feature('water',a.id,g,{'class':'water','name':t.get('name','')},identity)
  elif land:
   kind={'forest':'wood','meadow':'grass','farmland':'agriculture','beach':'sand','recreation_ground':'park'}.get(land,land)
   feature('landuse',a.id,g,{'class':kind,'name':t.get('name',''),'surface':t.get('surface','')},identity)
 def relation(self,r):
  t=dict(r.tags)
  if t.get('type')!='restriction' or not t.get('restriction'):return
  members={m.role:(m.type,m.ref) for m in r.members}
  if all(k in members for k in ['from','via','to']) and members['via'][0]=='n':restrictions.append([members['from'][1],members['via'][1],members['to'][1],t['restriction'],t.get('except','')])
print('Reading OSM roads, places and areas…',flush=True)
Extract().apply_file(args.source,locations=True,idx='flex_mem',filters=[osmium.filter.KeyFilter('name','highway','building','landuse','natural','water','waterway','leisure','amenity','shop','tourism','type','barrier','surface')])
# The legal administrative boundary is not a sea boundary. Derive coastal water
# in a separate visual envelope from the native, directed shoreline.
ocean,ocean_metadata=directed_ocean(display_region,coast,frame)
feature('water',0,ocean,{'class':'ocean','name':'Gulf of Guinea','source':'derived from directed native coastline'})
print('Writing map layers and routing graph…',flush=True)
node_ids=list(points);index={n:i for i,n in enumerate(node_ids)};nodes=[points[n] for n in node_ids];edges=[];names=[];way_index={}
for way,pairs,speed,flags,name in roads:
 wi=len(names);way_index[way]=wi;names.append(name)
 for a,b in pairs:
  x,y=points[a],points[b];d=math.hypot((x[0]-y[0])*110800,(x[1]-y[1])*111320)
  if d>.05:edges.append([index[a],index[b],round(d,2),round(speed,2),flags,wi])
turns=[[way_index[a],index[v],way_index[b],kind] for a,v,b,kind,exc in restrictions if a in way_index and b in way_index and v in index and not any(x in exc for x in ['motorcar','motor_vehicle'])]
graph_bounds=[min(p[0] for p in nodes),min(p[1] for p in nodes),max(p[0] for p in nodes),max(p[1] for p in nodes)] if nodes else BBOX
graph={'version':1,'bounds':graph_bounds,'nodes':nodes,'edges':edges,'names':names,'restrictions':turns}
for name,data in [('layers',layers),('graph',graph),('places',list(places.values()))]:
 (output/(name+'.json')).write_text(json.dumps(data,separators=(',',':')))
(output/'graph-provenance.json').write_text(json.dumps({'nodeIds':node_ids,'wayIds':[way for way,*_ in roads],'note':'Build-only native identities parallel graph nodes and name/way indexes. Do not ship this full provenance table to the gameplay frame loop.'},separators=(',',':')))
print(json.dumps({'layers':{k:len(v) for k,v in layers.items()},'nodes':len(nodes),'edges':len(edges),'restrictions':len(turns),'places':len(places)}))

with open(args.source,'rb') as source:checksum=hashlib.file_digest(source,'sha256').hexdigest()
if checksum!=initial_checksum:raise ValueError('Native source changed during extraction')
if args.legacy_manifest and pathlib.Path(args.legacy_manifest).read_bytes()!=legacy_bytes:raise ValueError('Legacy manifest changed during extraction')
if args.region_json and pathlib.Path(args.region_json).read_bytes()!=boundary_bytes:raise ValueError('Accounting region changed during extraction')
if hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()!=extractor_hash or hashlib.sha256(pathlib.Path(__file__).with_name('regional_geometry.py').read_bytes()).hexdigest()!=geometry_recipe_hash:raise ValueError('Extraction recipe changed during execution')
source_name=pathlib.Path(args.source).name
source_url=args.source_url or ('https://download.geofabrik.de/africa/'+source_name if re.fullmatch(r'ghana-(?:\d{6}|latest)\.osm\.pbf',source_name) else None)
(output/'source.json').write_text(json.dumps({'sha256':checksum,'source':source_url,'source_file':source_name,'extractor_sha256':extractor_hash,'geometry_recipe_sha256':geometry_recipe_hash,'feature_id_scheme':{'area':'osmium area.id = 2 * osm_id + (1 for relation, 0 for way)','road_and_waterway':'native way ID','node':'native node ID'},'native_identity_properties':['osm_type','osm_id'],'regionBounds':list(region.bounds),'accountingRegionSha256':hashlib.sha256(boundary_bytes).hexdigest() if boundary_bytes else None,'coverageBounds':list(coverage_region.bounds),'legacySupport':{'bounds':legacy['bounds'],'manifestSha256':hashlib.sha256(legacy_bytes).hexdigest(),'sourceSha256':legacy['sourceSha256'],'note':'Support envelope only. Every retained feature is read from the fresh pinned source, not copied from the legacy snapshot.'} if legacy else None,'accountingCounts':{layer:dict(rows) for layer,rows in accounting_counts.items()},'displayBounds':list(display_region.bounds),'graphBounds':graph_bounds,'roadContextMetres':args.road_context_metres,'offshoreContextMetres':args.offshore_context_metres,'ocean':ocean_metadata}))
if target.exists():raise ValueError('Refusing to replace a candidate created during extraction')
output.rename(target);published=True
