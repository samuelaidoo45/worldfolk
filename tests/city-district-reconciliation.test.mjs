import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const python=process.env.CITY_MAP_PYTHON||path.join(root,'.cache/city-map-tools/bin/python');
const available=fs.existsSync(python)&&spawnSync(python,['-c','import shapely,shapefile'],{cwd:root}).status===0;
function run(code){const result=spawnSync(python,['-c',code],{cwd:root,encoding:'utf8'});assert.equal(result.status,0,result.stderr);}

test('official topology decoder preserves holes, reversed shared arcs and separate polygon parts',{skip:!available},()=>run(`
import importlib.util
s=importlib.util.spec_from_file_location('districts','scripts/city/reconcile-districts.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
t={'transform':{'scale':[1,1],'translate':[0,0]},'arcs':[[[0,0],[10,0],[0,10]],[[10,10],[-10,0],[0,-10]],[[3,3],[0,4],[4,0],[0,-4],[-4,0]],[[20,0],[10,0],[0,10],[-10,0],[0,-10]]]}
a=m.topology_geometry(t,{'type':'Polygon','arcs':[[0,1],[2]]})
b=m.topology_geometry(t,{'type':'Polygon','arcs':[[-2,-1],[2]]})
assert a.is_valid and a.area==84 and a.equals(b)
c=m.topology_geometry(t,{'type':'MultiPolygon','arcs':[[[0,1],[2]],[[3]]]})
assert c.is_valid and c.area==184
try:m.topology_geometry(t,{'type':'Polygon','arcs':[[0,3]]})
except ValueError:pass
else:raise AssertionError('disconnected arcs accepted')
assert m.canonical('Adenta Municipal District')==m.canonical('Adentan Municipal')
assert m.canonical('Okaikoi North Municipal')==m.canonical('Okaikwei North')
assert m.canonical('Accra Metropolitan Area (AMA)')=='accra'
try:m.unique_lookup(['Adenta','Adentan'],lambda x:x)
except ValueError:pass
else:raise AssertionError('ambiguous aliases accepted')
`));

test('pinned original shapefile comparison matches planning identities without accepting current legal boundaries',{skip:!available},()=>run(`
import tempfile,io,zipfile,json,hashlib,pathlib,importlib.util
import shapefile
s=importlib.util.spec_from_file_location('districts','scripts/city/reconcile-districts.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
with tempfile.TemporaryDirectory() as temp:
 p=pathlib.Path(temp);shp,shx,dbf=io.BytesIO(),io.BytesIO(),io.BytesIO()
 ring=[[-.4,5.4],[-.4,5.401],[-.399,5.401],[-.399,5.4],[-.4,5.4]]
 with shapefile.Writer(shp=shp,shx=shx,dbf=dbf,shapeType=shapefile.POLYGON) as w:
  for name in ['Label','Region','District']:w.field(name,'C',size=64)
  w.poly([ring]);w.record('Adentan Municipal','Greater Accra','Adentan Municipal')
 shape_zip=io.BytesIO()
 with zipfile.ZipFile(shape_zip,'w') as z:
  for ext,stream in [('shp',shp),('shx',shx),('dbf',dbf)]:z.writestr('District_261.'+ext,stream.getvalue())
  z.writestr('District_261.prj','GEOGCS["GCS_WGS_1984",UNIT["Degree",0.0174532925199433]]')
 topology={'transform':{'scale':[.0001,.0001],'translate':[-.4,5.4]},'arcs':[[[0,0],[0,10],[10,0],[0,-10],[-10,0]]],'objects':{'District_261':{'geometries':[{'type':'Polygon','arcs':[[0]],'properties':{'Region':'Greater Accra','District':'Adentan Municipal'}}]}}}
 topo_zip=io.BytesIO()
 with zipfile.ZipFile(topo_zip,'w') as z:z.writestr('District_261.json',json.dumps(topology))
 archive=p/'source.zip'
 with zipfile.ZipFile(archive,'w') as z:
  z.writestr('Geo FIles/Districts_261.zip',shape_zip.getvalue());z.writestr('Geo FIles/StatsBank_TopoJson.zip',topo_zip.getvalue())
 pin=p/'pin.json';pin.write_text(json.dumps({'sha256':hashlib.sha256(archive.read_bytes()).hexdigest()}))
 native=p/'native.json';native.write_text(json.dumps({'region':{'geometry':{'type':'Polygon','coordinates':[ring]}},'districts':[{'id':123,'properties':{'name':'Adenta Municipal District'},'geometry':{'type':'Polygon','coordinates':[ring]}}]}))
 planning=p/'planning.csv';planning.write_text('id,name\\nMMDA-01,Adentan\\n')
 result=m.reconcile(archive,pin,native,planning)
 assert result['counts']=={'gss2021':1,'osm':1,'planning':1,'matched':1,'validGeometriesCompared':1}
 assert result['rows'][0]['intersectionOverUnion']==1
 assert result['rows'][0]['currentLegalBoundaryAccepted'] is False and result['mapActivationAccepted'] is False
 assert result['shapefilePartSha256']['shp']==hashlib.sha256(shp.getvalue()).hexdigest()
 pin.write_text(json.dumps({'sha256':'0'*64}))
 try:m.reconcile(archive,pin,native,planning)
 except ValueError:pass
 else:raise AssertionError('changed official source accepted')
 pin.write_text(json.dumps({'sha256':hashlib.sha256(archive.read_bytes()).hexdigest()}))
 data=json.loads(native.read_text());data['districts'][0]['geometry']['coordinates']=[[[-.4,5.4],[-.399,5.401],[-.4,5.401],[-.399,5.4],[-.4,5.4]]];native.write_text(json.dumps(data))
 invalid=m.reconcile(archive,pin,native,planning)
 assert invalid['counts']['validGeometriesCompared']==0
 assert invalid['rows'][0]['osmGeometryValid'] is False and 'intersectionOverUnion' not in invalid['rows'][0]
 assert invalid['combinedValidMatchedAreaIntersectionOverUnion'] is None
`));
