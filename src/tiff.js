/* Local, bounded decoder for north-up, single-band classic TIFF. */
const TIFF = (() => {
  const types = {1:1, 2:1, 3:2, 4:4, 5:8, 6:1, 7:1, 8:2, 9:4, 10:8, 11:4, 12:8};
  const MAX_PIXELS = 16_777_216;
  function header(buffer) {
    const dv = new DataView(buffer);
    const order = dv.getUint16(0), le = order === 0x4949;
    const u16 = i => dv.getUint16(i, le), u32 = i => dv.getUint32(i, le);
    if ((!le && order !== 0x4d4d) || u16(2) !== 42)
      throw Error('Cần TIFF cổ điển (không hỗ trợ BigTIFF).');
    const first = u32(4), n = u16(first), tags = {};
    for (let k = 0; k < n; k++) {
      const off = first + 2 + 12*k, t = u16(off), fmt = u16(off+2), len = u32(off+4);
      if (![256,257,258,259,262,270,273,274,277,278,279,284,306,317,322,323,324,325,339,
            33550,33922,34264,34735,34737,42112,42113].includes(t)) continue;
      const size = types[fmt];
      if (!size || len > 1_048_576 || !len) throw Error('Thẻ TIFF không hợp lệ.');
      const i = len*size > 4 ? u32(off+8) : off+8;
      if (i+len*size > buffer.byteLength) throw Error('Dữ liệu TIFF bị thiếu.');
      if (fmt === 2) {
        tags[t] = new TextDecoder().decode(new Uint8Array(buffer,i,len)).replace(/\0+$/,'');
      } else {
        tags[t] = Array.from({length:len}, (_, j) => {
          const p = i + j*size;
          switch (fmt) {
            case 3: return u16(p);
            case 4: return u32(p);
            case 5: return u32(p)/u32(p+4);
            case 8: return dv.getInt16(p,le);
            case 9: return dv.getInt32(p,le);
            case 11: return dv.getFloat32(p,le);
            case 12: return dv.getFloat64(p,le);
            default: return dv.getUint8(p);
          }
        });
      }
    }
    const tag = (k, fallback) => tags[k]?.[0] ?? fallback;
    const w=tag(256), h=tag(257), bits=tag(258,1), format=tag(339,1);
    if (!w || !h || w*h > MAX_PIXELS || Math.max(w,h)>16384)
      throw Error('Ảnh vượt 16.777.216 ô hoặc 16.384 px một chiều. Hãy cắt ảnh trước.');
    if (tag(277,1)!==1) throw Error('Hãy tách ảnh thành GeoTIFF đơn băng trước khi mở.');
    if (tag(274,1)!==1) throw Error('Hướng lưu TIFF chưa được hỗ trợ.');
    const method = ({1:{8:'Uint8',16:'Uint16',32:'Uint32'},2:{8:'Int8',16:'Int16',32:'Int32'},
      3:{32:'Float32',64:'Float64'}})[format]?.[bits];
    if (!method) throw Error('Kiểu dữ liệu điểm ảnh chưa được hỗ trợ.');
    const keys = {}, dir = tags[34735] || [];
    for (let j=4; j+3<dir.length; j+=4) if (!dir[j+1]) keys[dir[j]]=dir[j+3];
    const epsg = keys[3072] || (keys[1024]===1?0:keys[2048]) || 0;
    const projected = !!keys[3072] || keys[1024] === 1;
    const scale = tags[33550], tie = tags[33922], matrix = tags[34264];
    let x=0, y=h, dx=1, dy=1, affine=null;
    if (matrix) {
      if (matrix.length!==16 || matrix[12] || matrix[13] || matrix[15]!==1)
        throw Error('Chỉ hỗ trợ ma trận affine phẳng.');
      const [b,c,,X,e,f,,Y]=matrix;
      dx=Math.hypot(b,e);dy=Math.hypot(c,f);x=X;y=Y;
      if(Math.abs(b*f-c*e)<dx*dy*1e-12)throw Error('Ma trận affine suy biến.');
      if(c||e||b<0||f>0)affine=[b,c,e,f];
    } else if (scale && tie) {
      dx=scale[0]; dy=scale[1]; x=tie[3]-tie[0]*dx; y=tie[4]+tie[1]*dy;
    }
    if (!(dx>0 && dy>0 && [x,y,dx,dy].every(Number.isFinite))) throw Error('Phép biến đổi tọa độ không hợp lệ.');
    const ref = !!(matrix || (scale && tie));
    if (ref && keys[1025]===2) {
      const [b,c,e,f]=affine||[dx,0,0,-dy]; x-=(b+c)/2;y-=(e+f)/2;
    }
    const def=CRS.get(epsg);
    if(ref&&def&&((def.unit==='m'&&(!projected||keys[3076]&&keys[3076]!==9001))||
       (def.unit==='°'&&(projected||keys[2054]&&![9102,9122].includes(keys[2054])))))
      throw Error('Mã EPSG mâu thuẫn với đơn vị hoặc kiểu hệ tọa độ của tệp.');
    const unit=!ref?'px':def?.unit||(!projected&&keys[1024]===2?'°':projected&&keys[3076]===9001?'m':'?');
    return {le,tags,w,h,method,bits,format,predictor:tag(317,1),compression:tag(259,1),
      epsg:ref && epsg!==32767 ? epsg : 0,unit,x,y,dx,dy,affine,nodata:tags[42113]==null ? null : Number(tags[42113]),
      description:tags[270]||'', date:tags[306]||'', gdal:tags[42112]||'', citation:tags[34737]||''};
  }

  function lzw(src, expected) {
    const output = new Uint8Array(expected), stack = new Uint8Array(4097);
    const prefix = new Uint16Array(4096), tail = new Uint8Array(4096);
    let width=9, next=258, bit=0, pos=0, last=-1, head=0;
    while (bit+width <= src.length*8 && pos<expected) {
      const i = bit >> 3;
      const code = ((src[i]<<16 | src[i+1]<<8 | src[i+2]) >>> (24-(bit%8)-width)) & ((1<<width)-1);
      bit+=width;
      if (code===257) break;
      if (code===256) { width=9; next=258; last=-1; continue; }
      let c=code, count=0;
      if (c>next || (last<0 && c>255)) throw Error('Mã LZW không hợp lệ.');
      if (c===next) { stack[count++]=head; c=last; }
      while (c>=258) {
        if (count>4095) throw Error('Từ điển LZW lỗi.');
        stack[count++]=tail[c]; c=prefix[c];
      }
      head=c; output[pos++]=head;
      while(count) output[pos++]=stack[--count];
      if(last>=0 && next<4096) {
        prefix[next]=last; tail[next++]=head;
        if (next===(1<<width)-1 && width<12) width++;
      }
      last=code;
    }
    if (pos!==expected) throw Error('Khối LZW thiếu dữ liệu.');
    return output;
  }

  async function inflate(src, size) {
    const input = new Blob([src]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    const out = new Uint8Array(size);
    let pos=0;
    for (;;) {
      const {value,done} = await input.read();
      if (done) break;
      if (pos+value.length>size) { await input.cancel(); throw Error('Khối TIFF vượt kích thước khai báo.'); }
      out.set(value,pos); pos+=value.length;
    }
    if (pos!==size) throw Error('Khối Deflate thiếu dữ liệu.');
    return out;
  }

  async function read(buffer) {
    const meta = header(buffer);
    const {w,h,tags,le,bits,compression,predictor,method,nodata} = meta;
    const tile=!!tags[324], offsets=tags[324]||tags[273], counts=tags[325]||tags[279];
    const bw=tile?tags[322]?.[0]:w, bh=tile?tags[323]?.[0]:Math.min(tags[278]?.[0]||h,h);
    const across=Math.ceil(w/bw), b=bits/8;
    if (!bw || !bh || bw*bh*b>134217728 || offsets?.length!==across*Math.ceil(h/bh) || counts?.length!==offsets.length)
      throw Error('Cấu trúc khối TIFF không hợp lệ.');
    if (![1,5,8,32946].includes(compression)) throw Error('Chỉ hỗ trợ TIFF thô, LZW hoặc Deflate.');
    if (predictor!==1 && !(predictor===2 && meta.format!==3) && !(predictor===3 && meta.format===3))
      throw Error('Kiểu dự đoán TIFF không được hỗ trợ.');
    const values = new Float64Array(w*h);
    for (let k=0; k<offsets.length; k++) {
      const xo=k%across*bw, yo=Math.floor(k/across)*bh, rows=tile?bh:Math.min(bh,h-yo);
      const size=rows*bw*b;
      if (!counts[k] && !offsets[k]) {
        for (let j=yo;j<Math.min(yo+rows,h);j++) values.fill(nodata===null?0:NaN, j*w+xo, j*w+Math.min(xo+bw,w));
        continue;
      }
      const src=new Uint8Array(buffer, offsets[k], counts[k]);
      const data = compression===1 ? src : compression===5 ? lzw(src,size) : await inflate(src,size);
      if (data.length<size) throw Error('Khối TIFF thiếu dữ liệu.');
      const dv=new DataView(data.buffer,data.byteOffset,data.length);
      const tmp=new Uint8Array(bw*b), floatView=new DataView(tmp.buffer);
      const getter='get'+method;
      for (let j=0;j<rows && j+yo<h;j++) {
        const start=j*bw*b;
        if (predictor===3) {
          let prev=0;
          for(let z=0;z<bw*b;z++) {
            prev=(prev+data[start+z])&255;
            tmp[(z%bw)*b+Math.floor(z/bw)]=prev;
          }
        }
        let previous=0;
        for (let i=0; i<bw && i+xo<w; i++) {
          let val=predictor===3 ? floatView[getter](i*b,false) : dv[getter](start+i*b,le);
          if (predictor===2) {
            const n=previous+val;
            previous=val=meta.format===1 ? (n>>>0)%(2**bits) : (n<<(32-bits))>>(32-bits);
          }
          values[(j+yo)*w+xo+i] = Number.isFinite(val) && val!==nodata && !(method==='Float32' && nodata!==null && val===Math.fround(nodata)) ? val : NaN;
        }
      }
    }
    delete meta.tags;
    return {...meta,values};
  }
  return {header,read};
})();
