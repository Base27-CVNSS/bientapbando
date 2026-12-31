// 4 × 3 single-band test scene. UTM 48N, 10 m pixels, 255 is NoData.
const zlib=require('node:zlib');
module.exports=function fixture(compressed=false){
  const pixels=Buffer.from([1,1,2,255,1,2,2,3,3,3,3,3]);
  const block=compressed?zlib.deflateSync(pixels):pixels;
  const buf=Buffer.alloc(512+block.length);
  buf.write('II');buf.writeUInt16LE(42,2);buf.writeUInt32LE(8,4);
  const tags=[[256,4,4],[257,4,3],[258,3,8],[259,3,compressed?8:1],[262,3,1],[273,4,512],[277,3,1],[278,4,3],
    [279,4,block.length],[33550,12,240,3],[33922,12,264,6],[34735,3,312,16],[42113,2,0x353532,4]];
  buf.writeUInt16LE(tags.length,8);
  tags.forEach(([tag,fmt,value,count=1],i)=>{
    const offset=10+12*i;
    buf.writeUInt16LE(tag,offset);buf.writeUInt16LE(fmt,offset+2);
    buf.writeUInt32LE(count,offset+4);buf.writeUInt32LE(value,offset+8);
  });
  [10,10,0,0,0,0,500000,30,0].forEach((v,i)=>buf.writeDoubleLE(v,240+i*8));
  [1,1,0,3,1024,0,1,1,3072,0,1,32648,3076,0,1,9001].forEach((v,i)=>buf.writeUInt16LE(v,312+i*2));
  block.copy(buf,512);
  return buf;
};
