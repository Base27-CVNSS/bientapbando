import ctypes as c
lib=c.CDLL("libproj.so.25")
C=c.c_char_p;P=c.c_void_p;D=c.c_double
class XY(c.Structure):
 _fields_=[('x',D),('y',D),('z',D),('t',D)]
def call(name,args,out):
 fn=getattr(lib,'proj_'+name);fn.argtypes=args;fn.restype=out;return fn
create=call('create_crs_to_crs',[P,C,C,P],P)
norm=call('normalize_for_visualization',[P,P],P)
trans=call('trans',[P,c.c_int,XY],XY)
def transform(a,b,x,y):
 pj=norm(None,create(None,f'EPSG:{a}'.encode(),f'EPSG:{b}'.encode(),None))
 result=trans(pj,1,XY(x,y,0,0))
 return result.x,result.y
op=call('create',[P,C],P)(None,b'urn:ogc:def:coordinateOperation:EPSG::6960')
op=norm(None,op)
for x,y in [(106.7,10.78),(106.376,10.243),(108.22,16.05),(103.84,22.34),(105.83,21.03)]:
 q=trans(op,-1,XY(x,y,0,0))
 for code in ([4756,32648,3405,9210] if y<11 else [32649,3406,5899] if y<17 else [9208,5897]):
  E,N=transform(4326,code,x,y) if code>30000 else transform(4756,code,q.x,q.y)
  if code>30000:
   lon,lat=transform(code,4326,E,N)
  else:
   ve,vn=transform(code,4756,E,N)
   z=trans(op,1,XY(ve,vn,0,0))
   lon,lat=z.x,z.y
  print([x,y,code,E,N,lon,lat],end=',\n')
