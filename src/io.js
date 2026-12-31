const filename=name=>(String(name).replace(/[\/\\:*?"<>|\x00-\x1f]/g,'-').trim()||'Ban-do').slice(0,90);
function download(blob,name){
  const link=document.createElement('a');link.download=name;
  link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
const MAX_TOTAL=32*1024*1024;
function projectBlob(record){
  const {name,m,raw,r}=record;
  let encoded='';
  if(raw){
    const bytes=new Uint8Array(raw);
    for(let i=0;i<bytes.length;i+=24576)encoded+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
  }
  return new Blob([JSON.stringify({version:1,name,m,encoded,blank:r.blank||null,blankEPSG:r.blank?r.epsg:null,demo:!!r.demo})],{type:'application/json'});
}
function validateMap(m,r){
  const check=ok=>{if(!ok)throw Error('Cấu hình dự án không hợp lệ.');};
  const color=s=>typeof s==='string'&&/^#[a-f\d]{6}$/i.test(s);
  const range=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
  const style=m.style;
  check(!m.sourceCRS||(!r.epsg&&r.unit!=='px'&&CRS.get(m.sourceCRS)&&(r.unit==='?'||r.unit===CRS.get(m.sourceCRS).unit)));
  check(!m.target||CRS.get(m.target));
  check(!m.lockScale||(Number.isInteger(m.lockScale)&&range(m.lockScale,1,1e8)));
  check((!m.gridStep||steps.includes(m.gridStep))&&(!m.barLength||steps.includes(m.barLength)));
  frameFor(m,r);
  check(Object.hasOwn(pageSizes,m.paper)&&templates.some(([k])=>m.layout===k));
  check(['Inter','Georgia','monospace','Arial'].includes(m.font)&&range(m.titleSize,10,64));
  check(Array.isArray(m.box)&&m.box.length===4&&m.box.every(Number.isInteger));
  const [a,b,c,d]=m.box;
  check(a>=0&&a<c&&c<=r.w&&b>=0&&b<d&&d<=r.h);
  check(Array.isArray(style.colors)&&range(style.colors.length,2,12)&&style.colors.every(color));
  check(Number.isFinite(style.min)&&Number.isFinite(style.max)&&style.min<style.max);
  if(style.classes){
    const classes=style.classes;
    check(Array.isArray(classes)&&range(classes.length,1,8)&&['codes','intervals','lst','ndvi'].includes(style.mode));
    const codes=style.mode==='codes'?summarize(r).unique:null;
    check(style.mode!=='codes'||codes?.length===classes.length);
    check(classes.every((c,i)=>color(c.color)&&typeof c.label==='string'&&
      (codes?c.end===codes[i]:i===classes.length-1?c.end===null:Number.isFinite(c.end)&&(!i||c.end>classes[i-1].end))));
  }
  check(Array.isArray(m.layers)&&m.layers.some(l=>l.id===m.active)&&m.layers.filter(l=>l.kind==='raster').length===1);
  for(const l of m.layers){
    check(['raster','text','line','point','polygon','vector','river'].includes(l.kind)&&color(l.color));
    check(range(l.opacity,0,100)&&range(l.size,8,60)&&range(l.width,1,20));
    check(Array.isArray(l.features)&&typeof l.name==='string'&&typeof l.id==='string');
    for(const f of l.features){
      const g=f.geometry;
      const walk=(p,n)=>Array.isArray(p)&&(n?p.length>0&&p.every(sub=>walk(sub,n-1)):p.length===2&&p.every(Number.isFinite));
      check(['Point','LineString','Polygon'].includes(g.type)&&walk(g.coordinates,{Point:0,LineString:1,Polygon:2}[g.type]));
      check(typeof f.name==='string'&&(!f.color||color(f.color))&&(!f.width||range(f.width,1,25)));
    }
  }
}
function blankRaster(bounds,epsg=4326){
  const def=CRS.get(epsg);
  if(!def)throw Error('Không nhận diện được hệ tọa độ lớp véc-tơ.');
  const [x,y,X,Y]=bounds,w=1000,h=clamp(Math.round(1000*(Y-y)/(X-x)),40,2400);
  if(!(X>x&&Y>y&&bounds.every(Number.isFinite)))throw Error('Phạm vi GeoJSON không hợp lệ.');
  return {x,y:Y,w,h,dx:(X-x)/w,dy:(Y-y)/h,unit:def.unit,epsg,values:new Float64Array(w*h),method:'GeoJSON',blank:bounds};
}
function vectorRecord(features,name,epsg=4326){
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  function walk(p){
    if(Array.isArray(p[0]))return p.forEach(walk);
    left=Math.min(left,p[0]);right=Math.max(right,p[0]);bottom=Math.min(bottom,p[1]);top=Math.max(top,p[1]);
  }
  features.forEach(f=>walk(f.geometry.coordinates));
  const span=Math.max(CRS.get(epsg).unit==='°'?.02:20,right-left,(top-bottom)*.65);
  const mx=(left+right)/2,my=(top+bottom)/2;
  const r=blankRaster([mx-span*.6,my-Math.max(span*.32,(top-bottom)*.6),mx+span*.6,my+Math.max(span*.32,(top-bottom)*.6)],epsg);
  const record=createRecord(r,name);
  record.m.layers[0].visible=false;record.m.layers[0].name='Nền trống';record.m.legend=false;
  record.m.title=name.replace(/\.geojson$|\.json$/i,'');
  frameFor(record.m,r);return record;
}
async function loadProject(file){
  const obj=JSON.parse(await file.text());
  if(obj.version!==1||typeof obj.name!=='string')throw Error('Sai định dạng dự án Atlas.');
  const raw=obj.encoded?Uint8Array.from(atob(obj.encoded),ch=>ch.charCodeAt(0)).buffer:null;
  const r=raw?await TIFF.read(raw):obj.demo?exampleRaster():blankRaster(obj.blank,obj.blankEPSG||4326);
  validateMap(obj.m,r);
  return {...createRecord(r,obj.name,raw),m:obj.m};
}
function appendRecord(record){
  const emptyDemo=records.length===1&&raster().demo&&!rec().undo.length;
  const used=emptyDemo?0:records.reduce((n,z)=>n+z.r.w*z.r.h,0);
  if(used+record.r.w*record.r.h>MAX_TOTAL||records.length>=12)throw Error('Tối đa 12 bản đồ và 32 triệu ô mỗi lượt. Hãy lưu rồi đóng bớt bản đồ.');
  if(emptyDemo)records=[];
  records.push(record);current=records.length-1;
}
async function openFiles(list){
  const files=[...list].sort((a,b)=>Number(/\.geojson$|\.json$/i.test(a.name))-Number(/\.geojson$|\.json$/i.test(b.name)));
  if(!files.length)return;
  await working('Đang đọc dữ liệu…',async el=>{
    const issues=[];
    for(const file of files){
      try{
        el.textContent='Đang mở '+file.name;
        if(/\.tiff?$/i.test(file.name)){
          if(file.size>64*1024*1024)throw Error('GeoTIFF tối đa 64 MiB.');
          const buf=await file.arrayBuffer(),r=await TIFF.read(buf);
          const record=createRecord(r,file.name,buf);frameFor(record.m,r);appendRecord(record);
        }else if(/\.atlas$/i.test(file.name)){
          if(file.size>128*1024*1024)throw Error('Dự án tối đa 128 MiB.');
          appendRecord(await loadProject(file));
        }else if(/\.geojson$|\.json$/i.test(file.name)){
          if(file.size>5*1024*1024)throw Error('GeoJSON tối đa 5 MiB.');
          const solo=raster().demo&&!rec().undo.length;
          const obj=JSON.parse(await file.text());
          const native=jsonCRS(obj);
          const f=parseGeoJSON(obj,solo?native:sourceId(map(),raster()));
          if(!solo&&L.src!==L.dst){
            const walk=p=>Array.isArray(p[0])?p.forEach(walk):CRS.transform(p,L.src,L.dst);
            f.forEach(feature=>walk(feature.geometry.coordinates));
          }
          if(solo)appendRecord(vectorRecord(f,file.name,native));
          snapshot();
          const item=layer('vector',file.name,f,'#087d71');
          map().layers.unshift(item);map().active=item.id;
        }else throw Error('Chỉ nhận .tif, .tiff, .geojson, .json hoặc .atlas.');
      }catch(e){issues.push(file.name+' — '+e.message);}
    }
    focusRecord(current);closePanels();
    if(issues.length)dialog('Tệp chưa mở được',issues.map(m=>'<p>'+esc(m)+'</p>').join(''));
    else toast('Đã mở '+files.length+' tệp trên thiết bị.');
  });
}
$('files').onchange=e=>{openFiles(e.target.files);e.target.value='';};
document.addEventListener('dragover',e=>{
  e.preventDefault();
  if(e.dataTransfer.types.includes('Files'))$('drop').hidden=false;
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true;});
document.addEventListener('drop',e=>{
  e.preventDefault();$('drop').hidden=true;
  if(e.dataTransfer.files.length&&!$('dialog').open)openFiles(e.dataTransfer.files);
});
function projectMenu(){
  dialog('Dự án',action('add','FolderOpen','Mở dữ liệu hoặc dự án','GeoTIFF, GeoJSON hoặc .atlas')+
    action('save','Save','Lưu bản đồ hiện tại','Tệp .atlas gồm dữ liệu gốc, lớp vẽ và bố cục')+
    action('demo','Mountain','Mở bản mẫu Sa Pa','Mô phỏng địa hình và địa danh')+
    action('remove','Trash2','Đóng bản đồ hiện tại',rec().name)+
    '<p class="note">Dữ liệu chỉ nằm trong phiên làm việc. Hãy lưu từng dự án trước khi đóng thẻ trình duyệt.</p>');
}
function exportMenu(){
  const [w,h]=paperSize(map()).map(n=>Math.round(n*300/25.4));
  dialog('Xuất bản đồ','<p class="small">'+esc(map().title)+' · '+map().paper+' · '+w+' × '+h+' px</p>'+
    (L.notice.length?'<p class="warn">'+esc(L.notice.join(' '))+'</p>':'')+
    action('survey','Ruler','Hệ tọa độ và tỷ lệ',L.scale?'1 : '+fmt(L.scale,0)+' · Khoảng cách trên lưới · In 100%':'Xem thông tin khung in')+
    action('png','FileImage','Ảnh PNG · 300 DPI','Giữ màu và chi tiết, không nén mất dữ liệu')+
    action('pdf','FileText','Tài liệu PDF','Trang in theo kích thước giấy, ảnh 300 DPI')+
    action('batch','FileArchive','Tải bộ PNG (.zip)',records.length+' bản đồ theo bố cục riêng')+
    (raster().blank?'':action('stats','FileSpreadsheet','Thống kê và Excel','Phân bố giá trị trong khung cắt hoặc vùng chọn'))+
    '<p class="note">Khi in PDF, chọn kích thước thực 100% để giữ tỷ lệ. Ảnh xuất là trang trình bày, không chứa tham chiếu địa lý GeoTIFF.</p>');
}
async function exportMap(type) {
  await working('Đang dựng trang in…',async el=>{
    await document.fonts.ready;
    const entries=[],items=type==='batch'?records:[rec()];
    for(const item of items){
      const frame=layoutFor(item.m,item.r);
      if(frame.blocked)throw Error(item.name+' · '+frame.notice.join(' '));
    }
    for(const [i,record] of items.entries()){
      const {m,r}=record,canvas=document.createElement('canvas');
      el.textContent='Đang xuất '+(i+1)+' / '+items.length;
      paint(canvas,m,r,record===rec()?pixels:rasterCanvas(r,m.style),300,type);
      const data=type==='pdf'?await pdfPage(canvas,paperSize(m)):await png300(canvas);
      const name=filename(m.title);
      if(type==='batch')entries.push([String(i+1).padStart(2,'0')+'-'+name+'.png',new Uint8Array(await data.arrayBuffer())]);
      else download(data,name+'.'+type);
      canvas.width=canvas.height=1;
    }
    if(type==='batch')download(zip(entries),'Atlas-Studio.zip');
  });
}
function syncRecords(){
  const src=map(),index=current;
  if(src.style.mode==='codes' && records.some(item=>JSON.stringify(item.stats.unique)!==JSON.stringify(rec().stats.unique))){
    return toast('Chỉ đồng bộ theo mã khi tất cả ảnh có cùng danh sách mã.');
  }
  for(let i=0;i<records.length;i++){
    if(i===index)continue;
    current=i;snapshot();
    for(const k of ['style','paper','vertical','layout','font','titleSize','grid','north','scale','legend','legendName','frame'])
      map()[k]=structuredClone(src[k]);
  }
  current=index;refresh();toast('Đã đồng bộ bố cục và thang màu của '+records.length+' bản đồ.');
}
