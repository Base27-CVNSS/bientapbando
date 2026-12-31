const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const fixture=require('./fixture.cjs');
const src=['tiff','geo','render','export'].map(f=>fs.readFileSync(path.join(__dirname,'../src',f+'.js'),'utf8')).join('\n');
const {TIFF,summarize,binsFor,zoneMask,project,parseGeoJSON,layoutFor,crc32,zip,setDpi,spreadsheet}=Function(src+
  '\nreturn {TIFF,summarize,binsFor,zoneMask,project,parseGeoJSON,layoutFor,crc32,zip,setDpi,spreadsheet}')();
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
  assert.throws(()=>project([106,10],3405));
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
  assert.equal(layoutFor(m,{...r,unit:'°'}).scale,0);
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
