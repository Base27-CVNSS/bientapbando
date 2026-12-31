const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const fixture=require('./fixture.cjs');
const src=['crs','tiff','geo','frame','area','render','export'].map(f=>fs.readFileSync(path.join(__dirname,'../src',f+'.js'),'utf8')).join('\n');
const {CRS,cellArea,world,pixelOf,areaModel,fractionalMask,cellAt,mapPosition,framePolygon,TIFF,summarize,binsFor,zoneMask,project,parseGeoJSON,layoutFor,crc32,zip,setDpi,spreadsheet}=Function(src+
  '\nreturn {CRS,cellArea,world,pixelOf,areaModel,fractionalMask,cellAt,mapPosition,framePolygon,TIFF,summarize,binsFor,zoneMask,project,parseGeoJSON,layoutFor,crc32,zip,setDpi,spreadsheet}')();
const buffer=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const scene=()=>TIFF.read(buffer(fixture()));
for(const compressed of [true,false])test(compressed?'TIFF Deflate':'TIFF thô',async()=>{
  const r=await TIFF.read(buffer(fixture(compressed)));
  assert.deepEqual([r.w,r.h,r.x,r.y,r.dx,r.dy,r.unit,r.epsg],[4,3,500000,30,10,10,'m',32648]);
  assert.ok(Number.isNaN(r.values[3]));
  const s=summarize(r);
  assert.equal(s.n,11);assert.equal(s.total,12);assert.ok(Math.abs(s.mean-24/11)<1e-12);
  const bins=binsFor(r,[0,0,4,3],{min:1,max:3,colors:['#fff000','#000000']}).bins;
  assert.deepEqual(bins.map(b=>b.n),[3,3,5]);
});
test('từ chối TIFF hỏng và nhiều băng',async()=>{
  const b=fixture();b.writeUInt32LE(3,10+6*12+8);
  await assert.rejects(TIFF.read(buffer(b)),/đơn băng/);
  await assert.rejects(TIFF.read(new ArrayBuffer(8)));
  await assert.rejects(TIFF.read(buffer(fixture().subarray(0,515))));
});
test('UTM, kinh tuyến trục, bán cầu Nam và GeoJSON',()=>{
  assert.deepEqual(project([105,0],32648),[500000,0]);
  assert.deepEqual(project([105,0],32748),[500000,10000000]);
  const f=parseGeoJSON({type:'MultiPoint',coordinates:[[105,0],[105,.01]]},32648);
  assert.equal(f.length,2);assert.ok(Math.abs(f[1].geometry.coordinates[1]-1105.30)<.1);
  assert.ok(project([106,10],3405).every(Number.isFinite));assert.throws(()=>project([106,10],99999));
});
test('thống kê vùng cắt, lỗ trong vùng và NoData',async()=>{
  const r=await scene();
  const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d],[a,b]];
  const mask=zoneMask(r,[{geometry:{type:'Polygon',coordinates:[rect(500000,0,500040,30),rect(500010,10,500020,20)]}}]);
  assert.equal(summarize(r,undefined,mask).n,10);
  assert.equal(summarize(r,[0,0,2,2],mask).n,3);
  assert.equal(summarize(r,[0,0,2,2],mask).mean,1);
});
test('khổ giấy, tỷ lệ khung in, khóa hệ độ',async()=>{
  const r=await scene();
  const m={box:[0,0,4,3],paper:'A4',grid:true,layout:'classic'};
  const L=layoutFor(m,r);
  assert.equal(L.mw,297);assert.equal(L.mh,210);
  assert.ok(Math.abs(L.scale*L.w*297/L.W-40000)<1e-8);
  assert.equal(layoutFor(m,{...r,unit:'°',epsg:4326}).scale,0);
  assert.equal(layoutFor(m,{...r,epsg:3857}).scale,0);
});
test('CRC và định dạng ZIP, XLSX, mật độ điểm ảnh PNG',async()=>{
  assert.equal(crc32(Buffer.from('123456789')),0xcbf43926);
  const z=Buffer.from(await zip([['a','test']]).arrayBuffer());
  assert.equal(z.readUInt32LE(),0x04034b50);assert.equal(z.readUInt32LE(z.length-22),0x06054b50);
  const x=Buffer.from(await spreadsheet([['=1+1','Vùng & sông',125]]).arrayBuffer());
  assert.ok(x.includes('Vùng &amp; sông'));assert.ok(!x.includes('<f>'));
  const out=Buffer.from(await setDpi(new Uint8Array(33),300).arrayBuffer());
  assert.equal(out.toString('ascii',37,41),'pHYs');assert.equal(out.readUInt32BE(41),11811);
  assert.equal(out.readUInt32BE(50),crc32(out.subarray(37,50)));
});
test('bảng màu theo mã và ngưỡng bao gồm biên dưới',async()=>{
  const r=await scene();
  const items=[1,2,3].map((end,i)=>({end,color:'#102030',label:'Lớp '+i}));
  const {bins}=binsFor(r,[0,0,4,3],{mode:'codes',classes:items});
  assert.deepEqual(bins.map(b=>b.n),[3,3,5]);
  assert.equal(bins[0].name,'Lớp 0');
  const breaks=[{end:2,color:'#012345'},{end:null,color:'#456789'}];
  const result=binsFor(r,[0,0,4,3],{mode:'intervals',classes:breaks});
  assert.deepEqual(result.bins.map(b=>b.n),[3,8]);
});
test('cặp tệp thực hành UTM và GeoJSON có 6 ô hợp lệ',async()=>{
  const data=file=>fs.readFileSync(path.join(__dirname,'../examples',file));
  const r=await TIFF.read(buffer(data('mau-utm.tif')));
  const f=parseGeoJSON(JSON.parse(data('ranh-gioi.geojson')),r.epsg);
  const stats=summarize(r,undefined,zoneMask(r,f));
  assert.equal(stats.n,6);assert.equal(stats.n*r.dx*r.dy/10000,.06);
});
const near=(x,y,tolerance=1e-6)=>assert.ok(Math.abs(x-y)<=tolerance,x+' differs from '+y);
const reference=[
[106.7, 10.78, 4756, 106.69821374304652, 10.781018491364712, 106.70000000057182, 10.779999999671285],
[106.7, 10.78, 32648, 685876.4241817391, 1192169.9821702729, 106.7, 10.779999999999998],
[106.7, 10.78, 3405, 685680.4381421555, 1192281.5580385574, 106.70000000057182, 10.779999999671285],
[106.7, 10.78, 9210, 603697.7624619745, 1192284.909710833, 106.70000000057182, 10.779999999671285],
[106.376, 10.243, 4756, 106.37421600681816, 10.244016981715122, 106.37600000057924, 10.242999999667092],
[106.376, 10.243, 32648, 650703.6910700422, 1132601.4648407206, 106.376, 10.242999999999999],
[106.376, 10.243, 3405, 650507.7875483832, 1132713.1038987124, 106.37600000057924, 10.242999999667092],
[106.376, 10.243, 9210, 568381.4053157174, 1132798.1674128955, 106.37600000057924, 10.242999999667092],
[108.22, 16.05, 32649, 202537.96019136097, 1776462.4177165206, 108.22, 16.049999999999997],
[108.22, 16.05, 3406, 202344.48178308393, 1776578.398822773, 108.22000000211433, 16.049999998801457],
[108.22, 16.05, 5899, 550093.9578862671, 1775168.5348136378, 108.22000000211433, 16.049999998801457],
[103.84, 22.34, 9208, 406068.17600323027, 2471592.4490723577, 103.84000001000196, 22.3399999949307],
[103.84, 22.34, 5897, 380314.34582544904, 2471769.6331558167, 103.84000001000196, 22.339999994930704],
[105.83, 21.03, 9208, 612062.871299898, 2326653.270674576, 105.83000000730917, 21.02999999613996],
[105.83, 21.03, 5897, 586075.5347488133, 2326498.1149190795, 105.83000000730917, 21.02999999613996],
];
test('đối chiếu PROJ và EPSG 6960 tại 5 vị trí, cả hai chiều',()=>{
  for(const [x,y,code,e,n,lon,lat] of reference){
    const p=CRS.transform([x,y],4326,code);
    const tolerance=code===4756?1e-9:.001;
    near(p[0],e,tolerance);near(p[1],n,tolerance);
    const ll=CRS.transform([e,n],code,4326);
    near(ll[0],lon,1e-9);near(ll[1],lat,1e-9);
    assert.ok(Math.hypot(ll[0]-x,ll[1]-y)*111320<.002); // Round-trip at h=0 loses height.
  }
  assert.equal(CRS.get(9210).cm,105.75);
  assert.equal(CRS.get(9207).cm,104.5);
  assert.equal(CRS.get(5899).cm,107.75);
  for(const [code] of CRS.local){
    const c=CRS.get(code);
    near(CRS.factor([500000,1150000],c),.9999,1e-8);
  }
  near(CRS.factor([500000,1150000],CRS.get(32648)),.9996,1e-8);
});
const saigon={w:3600,h:2800,dx:10,dy:10,x:665000,y:1205000,unit:'m',epsg:32648};
const sampleMap={box:[0,0,3600,2800],paper:'A4',grid:true,scale:true,gridStep:5000,lockScale:210783,barLength:5000};
test('một thước 5 km và lưới vuông ở 300 DPI, A3/A4/A5 đứng và ngang',()=>{
  for(const target of [32648,3405,9210])for(const paper of ['A3','A4','A5'])for(const vertical of [true,false]){
    const l=layoutFor({...sampleMap,paper,vertical,target},saigon);
    near(l.scale,210783);
    near(l.bar.mm,23.721078075556377);near(l.bar.px,280.17021349082336);
    near((l.east-l.west)*1000/(l.w*l.mw/l.W),210783);
    near((l.north-l.south)*1000/(l.h*l.mh/l.H),210783);
    near(l.step/l.u,l.bar.length);assert.equal(l.blocked,false);
    const p=[1800,1400],t=cellAt(l,saigon,mapPosition(l,saigon,world(saigon,p)));
    near(t[0],p[0],.0001);near(t[1],p[1],.0001);
  }
});
test('khóa cắt khung, cảnh báo ngoài vùng và không hiển thị mét khi dùng độ',()=>{
  const f=layoutFor({...sampleMap,lockScale:10000},saigon);
  assert.ok(f.clipped&&f.blocked);
  assert.equal(framePolygon(saigon,f).geometry.coordinates[0].length,161);
  for(const target of [4326,4756]){
    const l=layoutFor({...sampleMap,target},saigon);
    assert.equal(l.scale,0);assert.equal(l.unit,'°');assert.equal(l.bar,null);
  }
  assert.throws(()=>layoutFor({...sampleMap,target:3405},{...saigon,y:100000}),/phạm vi/);
});
test('ô biên giao, lỗ, NoData và trung bình có trọng số',async()=>{
  const r=await scene();
  const ring=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d],[a,b]].map(p=>world(r,p));
  const mask=fractionalMask(r,{geometry:{type:'Polygon',coordinates:[ring(.25,0,3.5,2),ring(1.25,.25,1.75,.75)]}});
  const s=summarize(r,undefined,mask);
  near(s.total,6.25);near(s.n,5.75);near(s.mean,(.75+.75+2+.75+2+2+1.5)/5.75);
  const half=fractionalMask(r,{geometry:{type:'Polygon',coordinates:[[[500000,30],[500010,30],[500000,20],[500000,30]]]}});
  near(half[0],.5);near(summarize(r,undefined,half).n,.5);
});
test('ma trận affine xoay, định thức và phép nghịch đảo tọa độ',async()=>{
  const b=fixture();
  const tag=10+9*12;
  b.writeUInt16LE(34264,tag);b.writeUInt32LE(16,tag+4);b.writeUInt32LE(350,tag+8);
  [10,3,0,500000,2,-10,0,1200000,0,0,1,0,0,0,0,1].forEach((v,i)=>b.writeDoubleLE(v,350+i*8));
  const r=await TIFF.read(buffer(b));near(cellArea(r),106);
  const p=pixelOf(r,world(r,[1.4,1.3]));near(p[0],1.4);near(p[1],1.3);
  near(areaModel(r,32648).ellipsoid(0,0),106/.9996**2,.00001);
  const l=layoutFor({box:[0,0,4,3],paper:'A4',grid:true},r);
  assert.equal(l.warped,true);near(l.east-l.west,49);near(l.north-l.south,38);
});
test('phân biệt diện tích phẳng và dải vĩ tuyến WGS 84 / VN-2000',()=>{
  for(const id of [4326,4756]){
    const model=areaModel({w:1,h:1,x:105,y:1,dx:1,dy:1},id);
    near(model.ellipsoid(0,0),12308463893.97535,1);assert.equal(model.plane,null);
  }
  assert.equal(areaModel(saigon,3857).ellipsoid,null);
});
test('tệp VN-2000 TM-3 và GeoJSON hai chiều với CRS khai báo rõ',async()=>{
  const vn=fixture();
  vn.writeUInt16LE(9210,334);
  vn.writeDoubleLE(603690,288);vn.writeDoubleLE(1192300,296);
  const r=await TIFF.read(buffer(vn));
  assert.equal(r.epsg,9210);assert.equal(r.unit,'m');
  const point={type:'Point',coordinates:[106.7,10.78]};
  const [f]=parseGeoJSON(point,r.epsg),[x,y]=pixelOf(r,f.geometry.coordinates);
  near(x,.7762462,1e-6);near(y,1.5090289,1e-6);
  const legacy={...f.geometry,crs:{type:'name',properties:{name:'urn:ogc:def:crs:EPSG::9210'}}};
  const [g]=parseGeoJSON(legacy,32648);
  near(g.geometry.coordinates[0],685876.42418,.001);
  near(g.geometry.coordinates[1],1192169.98217,.001);
  assert.throws(()=>parseGeoJSON({...point,crs:{type:'name',properties:{name:'unknown'}}},4326));
  assert.throws(()=>parseGeoJSON(f.geometry,32648));
});
