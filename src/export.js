/* PNG physical resolution, single-page PDF, ZIP (stored) and spreadsheet writer. */
const utf8=text=>new TextEncoder().encode(text);
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let k=0;k<8;k++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i>>>0;
});
function crc32(bytes){
  let crc=0xffffffff;
  for(const b of bytes)crc=(crc>>>8)^crcTable[(crc^b)&255];
  return (crc^0xffffffff)>>>0;
}
function canvasBlob(canvas,type='image/png'){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Trình duyệt không thể tạo ảnh. Hãy chọn khổ nhỏ hơn.')),type,.98));
}
function setDpi(src,dpi){
  const dv=new DataView(src.buffer,src.byteOffset,src.byteLength),chunk=new Uint8Array(21);
  const phys=new DataView(chunk.buffer);
  phys.setUint32(0,9);chunk.set(utf8('pHYs'),4);
  phys.setUint32(8,Math.round(dpi/.0254));phys.setUint32(12,Math.round(dpi/.0254));chunk[16]=1;
  phys.setUint32(17,crc32(chunk.subarray(4,17)));
  const chunks=[src.subarray(0,33),chunk];
  for(let i=33;i<src.length;){
    const next=i+12+dv.getUint32(i);
    if(dv.getUint32(i+4)!==0x70485973)chunks.push(src.subarray(i,next));
    i=next;
  }
  return new Blob(chunks,{type:'image/png'});
}
async function png300(canvas){
  return setDpi(new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer()),300);
}
async function pdfPage(canvas,mm){
  const jpg=await canvasBlob(canvas,'image/jpeg'),[w,h]=mm.map(n=>(n*72/25.4).toFixed(4));
  const commands='q\n'+w+' 0 0 '+h+' 0 0 cm\n/Map Do\nQ\n';
  const objects=[
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Map 4 0 R >> >> /Contents 5 0 R >>'],
    ['<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.size+' >>\nstream\n',jpg,'\nendstream'],
    ['<< /Length '+commands.length+' >>\nstream\n'+commands+'endstream']
  ];
  const chunks=['%PDF-1.4\n'],offsets=[];
  let offset=chunks[0].length;
  objects.forEach((parts,i)=>{
    offsets.push(offset);
    for(const p of [(i+1)+' 0 obj\n',...parts,'\nendobj\n']){
      chunks.push(p);offset+=typeof p==='string'?p.length:p.size;
    }
  });
  chunks.push('xref\n0 6\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
}
function zip(entries,mime='application/zip'){
  const chunks=[],directory=[];
  let offset=0,dirLen=0;
  for(const [name,data] of entries){
    const path=utf8(name),bytes=typeof data==='string'?utf8(data):data;
    const crc=crc32(bytes);
    for(const central of [false,true]){
      const p=central?6:0,head=new Uint8Array(central?46:30),dv=new DataView(head.buffer);
      const set16=(i,v)=>dv.setUint16(i,v,true),set32=(i,v)=>dv.setUint32(i,v,true);
      set32(0,central?0x02014b50:0x04034b50);
      if(central)set16(4,20);
      const delta=p?2:0;
      set16(4+delta,20);set16(6+delta,0x800);set16(12+delta,33);
      set32(14+delta,crc);set32(18+delta,bytes.length);set32(22+delta,bytes.length);
      set16(26+delta,path.length);
      if(central){
        set32(42,offset);directory.push(head,path);dirLen+=head.length+path.length;
      }else chunks.push(head,path,bytes);
    }
    offset+=30+path.length+bytes.length;
  }
  const end=new Uint8Array(22),dv=new DataView(end.buffer);
  dv.setUint32(0,0x06054b50,true);dv.setUint16(8,entries.length,true);dv.setUint16(10,entries.length,true);
  dv.setUint32(12,dirLen,true);dv.setUint32(16,offset,true);
  return new Blob([...chunks,...directory,end],{type:mime});
}
function spreadsheet(rows) {
  const x='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const relation=(type,target)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>';
  const body=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>{
    const ref=String.fromCharCode(65+j)+(i+1);
    if(Number.isFinite(value))return '<c r="'+ref+'"><v>'+value+'</v></c>';
    const text=String(value??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    return '<c r="'+ref+'" t="inlineStr"><is><t>'+text+'</t></is></c>';
  }).join('')+'</row>').join('');
  return zip([
    ['[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
    ['_rels/.rels',relation('officeDocument','xl/workbook.xml')],
    ['xl/workbook.xml','<workbook xmlns="'+x+'" xmlns:r="'+rel+'"><sheets><sheet name="Thống kê" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels',relation('worksheet','worksheets/sheet1.xml')],
    ['xl/worksheets/sheet1.xml','<worksheet xmlns="'+x+'"><cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="10" width="23" customWidth="1"/></cols><sheetData>'+body+'</sheetData></worksheet>']
  ],'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
