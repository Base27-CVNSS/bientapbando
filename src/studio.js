'use strict';
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
const truncate=(s,n=80)=>String(s??'').slice(0,n);
const uid=()=>crypto.randomUUID?.()||Math.random().toString(36).slice(2);
const checked=v=>v?'checked':'';
const opt=(value,name,selected)=>'<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(name)+'</option>';
const button=(act,label,ico,cls='',text='')=>'<button type="button" data-act="'+act+'" class="'+cls+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+(ico?icon(ico):'')+esc(text)+'</button>';
const square=(act,label,ico,active=false)=>button(act,label,ico,'square'+(active?' selected':''));
const action=(act,ico,title,desc='')=>'<button class="actionrow" data-act="'+act+'">'+icon(ico,21)+'<span><strong>'+esc(title)+'</strong><small>'+esc(desc)+'</small></span></button>';
const field=(label,html)=>'<label class="field"><span>'+esc(label)+'</span>'+html+'</label>';
const input=(key,label,value,type='text',extra='')=>field(label,'<input type="'+type+'" data-bind="'+key+'" value="'+esc(value)+'" maxlength="110" '+extra+'>');
const select=(key,choices,current)=>'<select data-bind="'+key+'">'+choices.map(([k,name])=>opt(k,name,current)).join('')+'</select>';
const toggle=(key,name,value,ico,disabled=false)=>'<label class="between switch"><span class="row">'+icon(ico,16)+esc(name)+'</span><input type="checkbox" data-bind="'+key+'" '+checked(value)+(disabled?' disabled':'')+'></label>';
const slider=(key,name,v,min,max,suffix='')=>'<label class="range"><span class="between">'+esc(name)+'<span class="value">'+v+suffix+'</span></span><input type="range" data-bind="'+key+'" min="'+min+'" max="'+max+'" value="'+v+'" data-suffix="'+suffix+'"></label>';
const closePanelButton=button('closePanel','Đóng','X','mobile square');
let toastTimer;
function toast(msg){
  clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,3800);
}
function dialog(title,html,wide=false){
  const d=$('dialog');
  d.className=wide?'wide':'';
  d.innerHTML='<div class="dialogHead between"><h2 id="dialogTitle">'+esc(title)+'</h2>'+square('close','Đóng','X')+'</div><div class="body">'+html+'</div>';
  if(!d.open)d.showModal();
  d.scrollTop=0;
}
const closeDialog=()=>$('dialog').close();
let busy=false;
async function working(msg,fn) {
  if(busy)return;
  busy=true;closeDialog();
  const el=document.createElement('div');
  el.id='busy';el.textContent=msg;document.body.append(el);
  await new Promise(res=>setTimeout(res,30));
  try{await fn(el);}
  catch(e){console.error(e);dialog('Không thể hoàn tất','<p>'+esc(e.message)+'</p>');}
  finally{el.remove();busy=false;}
}
function layer(kind,name,features=[],color='#243934',width=3) {
  return {id:uid(),kind,name,visible:true,opacity:100,features,color,width,size:18,labels:true};
}
function createRecord(r,name,raw=null) {
  const stats=summarize(r);
  if(!stats.n)throw Error('Ảnh không chứa ô có giá trị hợp lệ.');
  const demo=r.demo, base=layer('raster',demo?'Độ cao địa hình':name);
  const layers=demo?[layer('point','Địa danh',r.places),layer('river','Sông suối',r.streams,'#209fd2'),base]:[base];
  const m={title:demo?'BẢN ĐỒ ĐỊA HÌNH SA PA':name.replace(/\.tiff?$/i,'').slice(0,100),
    subtitle:demo?'Tỉnh Lào Cai, Việt Nam':'',author:'',source:demo?'':name,box:[0,0,r.w,r.h],
    paper:'A4',vertical:!demo&&r.h*r.dy>r.w*r.dx,layout:'classic',font:'Inter',titleSize:32,
    grid:true,frame:true,north:true,scale:true,legend:true,legendName:demo?'Độ cao (m)':'Giá trị',layers,active:base.id,
    style:{palette:'terrain',colors:palettes.terrain.slice(1),min:stats.min,max:stats.max>stats.min?stats.max:stats.min+1,
      reverse:false,shade:!!demo,smooth:!!demo}};
  return {r,name,raw,m,stats,undo:[],redo:[]};
}
let records=[],current=0,panel='layout',tool='select',pixels=null,signature='',lastRaster=null,L,zoom=1,pan=[0,0];
const rec=()=>records[current],map=()=>rec().m,raster=()=>rec().r,active=()=>map().layers.find(l=>l.id===map().active);
function snapshot(){
  const record=rec();
  record.undo.push(structuredClone(record.m));
  if(record.undo.length>25)record.undo.shift();
  record.redo=[];
}
function change(fn){snapshot();fn(map());refresh();}
function historyMove(from,to){
  const r=rec();
  if(!r[from].length)return;
  r[to].push(r.m);r.m=r[from].pop();draft=[];refresh();
}
function focusRecord(i){
  current=i;zoom=1;pan=[0,0];draft=[];tool='select';panel='layout';refresh();
}
function renderPaper(){
  const m=map(),r=raster(),key=JSON.stringify(m.style);
  if(lastRaster!==r||signature!==key){
    pixels=rasterCanvas(r,m.style);lastRaster=r;signature=key;
  }
  L=paint($('paper'),m,r,pixels);
  $('overlay').setAttribute('viewBox','0 0 '+L.W+' '+L.H);
  $('pageInfo').innerHTML=icon('FileImage')+m.paper+(m.vertical?' dọc':' ngang')+' · '+L.mw+' × '+L.mh+' mm · 300 DPI';
  $('crs').innerHTML=icon('Globe2')+(L.dst?'EPSG:'+L.dst:'Chưa rõ CRS')+' · '+esc(L.unit);
  positionSheet();
}
function positionSheet(){
  if(!L)return;
  const wrap=$('viewport'),sheet=$('sheet'),gutter=wrap.clientWidth>550?58:23;
  const w=wrap.clientWidth, h=wrap.clientHeight;
  const k=Math.max(.02,Math.min((w-gutter)/L.W,(h-30)/L.H))*zoom;
  const pw=L.W*k,ph=L.H*k;
  pan[0]=clamp(pan[0],-pw*.85,pw*.85);pan[1]=clamp(pan[1],-ph*.85,ph*.85);
  Object.assign(sheet.style,{width:pw+'px',height:ph+'px',left:(w-pw)/2+pan[0]+'px',top:(h-ph)/2+pan[1]+'px'});
  $('zoomValue').textContent=Math.round(100*zoom)+'%';
}
function zoomAt(factor,x=0,y=0){
  const next=clamp(zoom*factor,.35,8);
  pan=[x+(pan[0]-x)*next/zoom,y+(pan[1]-y)*next/zoom];
  zoom=next;positionSheet();
}
function refresh(){
  renderPaper();leftPanel();rightPanel();toolbar();drawOverlay();
}
function leftPanel(){
  const m=map(),s=m.style,l=active(),r=raster();
  const list=m.layers.map((item,i)=>{
    const thumb={point:'MapPin',river:'Waves',text:'Type',line:'Spline',polygon:'Pentagon',vector:'Shapes'}[item.kind];
    return '<div class="layer '+(l===item?'active':'')+(item.visible?'':' off')+'" data-idx="'+i+'" draggable="true">'+
      '<span class="drag">'+icon('GripVertical',14)+'</span><span class="thumb '+item.kind+'">'+(thumb?icon(thumb,17):'<canvas id="thumb"></canvas>')+'</span>'+
      '<button class="grow ellipsis" style="display:block;text-align:left;padding:0" data-act="selectLayer" title="'+esc(item.name)+'"><strong>'+esc(item.name)+'</strong></button>'+
      square('eye',item.visible?'Ẩn lớp':'Hiện lớp',item.visible?'Eye':'EyeOff')+square('layerMenu','Tùy chọn lớp','Ellipsis')+'</div>';
  }).join('');
  let style='';
  if(l.kind==='raster'){
    style=s.classes?'<div class="note">'+s.classes.map((c,i)=>'<div><span class="swatch" style="background:'+c.color+'"></span>'+esc(classLabel(s,i))+'</div>').join('')+'</div>':field('Bảng màu',select('style.palette',Object.entries(palettes).map(([k,p])=>[k,p[0]]).concat([['custom','Tùy chỉnh…']]),s.palette))+
      '<div class="ramp" style="background:linear-gradient(to right,'+colors(s).join(',')+')"></div>'+
      '<div class="between small"><span>'+fmt(s.min)+'</span><span>'+fmt(s.max)+'</span></div>';
  }else{
    style=input('layer.name','Tên lớp',l.name)+field('Màu ký hiệu','<input type="color" data-bind="layer.color" value="'+l.color+'">')+
      (l.kind==='text'?'':slider('layer.width','Kích thước',l.width,1,14,' px'))+
      (l.features.some(f=>f.geometry.type==='Point')?slider('layer.size','Cỡ chữ',l.size,10,44,' px')+toggle('layer.labels','Nhãn',l.labels,'Type'):'');
  }
  const multi=records.length>1?field('Bản đồ đang chọn',select('current',records.map((r,i)=>[i,(i+1)+'. '+r.name]),current)):'';
  $('left').innerHTML='<div class="block"><div class="row"><h2>Lớp bản đồ</h2><span class="pill">'+m.layers.length+'</span>'+closePanelButton+'</div>'+
    multi+'<button data-act="add" class="dropzone">'+icon('CloudUpload')+'Thêm dữ liệu<small>GeoTIFF, GeoJSON</small></button>'+list+'</div>'+
    '<div class="block"><div class="between"><h2>Kiểu hiển thị</h2>'+square('layerMenu','Cài đặt lớp','SlidersHorizontal')+'</div>'+style+
    slider('layer.opacity','Độ hiển thị',l.opacity,0,100,'%')+
    (l.kind==='raster'?toggle('style.shade','Đổ bóng địa hình',s.shade,'SunMedium')+(s.classes?'':toggle('style.reverse','Đảo màu',s.reverse,'ArrowLeftRight')+
      '<button class="link" data-act="colors">Chỉnh thang màu '+icon('ChevronRight',14)+'</button>')+
      '<button class="link full" style="justify-content:flex-start;margin-top:5px" data-act="classes">Phân lớp và chú giải '+icon('ChevronRight',14)+'</button>':'')+
    '</div><div class="block"><div class="row">'+icon('FileImage',16)+'<strong class="grow ellipsis">'+esc(rec().name)+'</strong>'+(r.demo?'<span class="pill tag">Mẫu</span>':'')+
    '</div><div class="note">'+r.w+' × '+r.h+' px · '+esc(r.method)+(r.demo?'<br>Dữ liệu mô phỏng để thực hành.':'')+'</div></div>';
  const thumb=$('thumb');thumb.width=thumb.height=60;thumb.getContext('2d').drawImage(pixels,0,0,60,60);
}
const templates=[['classic','Tiêu chuẩn'],['side','Chú giải phải'],['inside','Chú giải trong'],['simple','Tối giản']];
function miniature(key) {
  const w=key==='side'?32:45,h=key==='classic'?21:25;
  return '<svg viewBox="0 0 55 42" aria-hidden="true"><rect x="1" y="1" width="53" height="40" rx="2" stroke="#bccacb" fill="white"/>'+
    '<rect x="'+(key==='simple'?5:16)+'" y="5" width="23" height="2.5" rx="1" fill="#758989"/>'+
    '<rect x="5" y="10" width="'+w+'" height="'+h+'" fill="#d5e8e4"/>'+
    '<path d="M5 '+(h+10)+'v-7l9-8 8 8 6-5 9 7v'+(h-15)+'Z" fill="#87b8ad"/>'+
    (key==='side'?'<rect x="40" y="10" width="10" height="25" fill="#b0d3cb"/>':
    key==='classic'?'<path stroke="#91a7a7" stroke-width="2.5" d="M5 35h22m11 0h12"/>':
    key==='inside'?'<rect x="8" y="27" width="17" height="5" fill="white"/>':'')+'</svg>';
}
function rightPanel(){
  const m=map();
  const layout=panel==='layout';
  const tabs='<div class="tabs"><button data-act="layout" class="'+(layout?'selected':'')+'">'+icon('LayoutTemplate',16)+'Bố cục</button>'+
    '<button data-act="content" class="'+(!layout?'selected':'')+'">'+icon('Type',16)+'Nội dung</button>'+closePanelButton+'</div>';
  const designs=templates.map(([key,name])=>'<button class="'+(key===m.layout?'selected':'')+'" data-act="template" data-key="'+key+'" title="'+name+'" aria-label="'+name+'">'+miniature(key)+'</button>').join('');
  const form=layout?'<div class="block"><div class="between"><h2>Mẫu bố cục</h2><span class="small">'+templates.find(t=>t[0]===m.layout)[1]+'</span></div>'+
    '<div class="designs">'+designs+'</div><div class="row"><div style="width:34%">'+field('Khổ giấy',select('paper',Object.keys(pageSizes).map(k=>[k,k]),m.paper))+'</div><div class="grow">'+
    field('Hướng giấy','<div class="seg">'+button('land','Ngang',null,m.vertical?'':'selected','Ngang')+button('portrait','Dọc',null,m.vertical?'selected':'','Dọc')+'</div>')+'</div></div>'+frameSummary(L,m)+'</div>'+
    '<div class="block"><h2>Tiêu đề</h2>'+input('title','Tên bản đồ',m.title)+input('subtitle','Phụ đề',m.subtitle)+'</div>'+
    '<div class="block"><h2 class="sectionTitle">Thành phần bản đồ</h2>'+
    toggle('grid',L.metric?'Lưới vuông':L.unit==='°'?'Kinh vĩ tuyến':'Lưới tọa độ',m.grid,'Grid3X3')+toggle('north','Mũi tên Bắc',m.north,'Navigation')+
    toggle('scale','Thước tỷ lệ',m.scale && !!L.scale,'Ruler',!L.scale)+toggle('legend','Chú giải',m.legend,'Palette')+
    toggle('frame','Khung bản đồ',m.frame,'Square')+(!L.scale?'<p class="note">Chọn UTM hoặc TM-3 trong Hệ tọa độ và tỷ lệ để dùng thước mét.</p>':'')+'</div>':
    '<div class="block"><h2>Thông tin trình bày</h2>'+input('title','Tên bản đồ',m.title)+input('subtitle','Phụ đề',m.subtitle)+
    field('Phông chữ',select('font',[['Inter','Inter'],['Georgia','Georgia'],['Arial','Arial'],['monospace','Đơn cách']],m.font))+
    slider('titleSize','Cỡ tiêu đề',m.titleSize,18,48,' px')+input('legendName','Tên chú giải và đơn vị',m.legendName)+
    input('author','Người biên tập',m.author)+(raster().demo?'<p class="note">Bản mẫu luôn ghi rõ dữ liệu mô phỏng.</p>':input('source','Nguồn dữ liệu',m.source))+
    '</div><div class="block">'+toggle('style.smooth','Làm mịn khi phóng to',m.style.smooth,'Image')+
    '<p class="note">Tắt làm mịn để giữ ranh giới ô của bản đồ phân loại.</p></div>';
  const cropped=m.box.join()!==[0,0,raster().w,raster().h].join();
  $('right').innerHTML=tabs+form+'<div class="block">'+(cropped?button('resetCrop','Bỏ cắt vùng','Crop','outline full','Bỏ cắt vùng'):'')+
    (records.length>1?button('sync','Đồng bộ các bản đồ','Copy','outline full','Áp dụng cả lô'):'')+
    button('save','Lưu dự án','Save','outline full','Lưu dự án')+'</div>';
}
function bind(el,live=false) {
  const key=el.dataset.bind;
  if(!key)return;
  if(key==='current'){focusRecord(Number(el.value));return;}
  let target=map(),field=key;
  if(key.startsWith('layer.')){target=active();field=key.slice(6);}
  if(key.startsWith('style.')){target=map().style;field=key.slice(6);}
  if(field==='palette' && el.value==='custom'){el.value=target.palette;return showColors();}
  if(el.dataset.edit!=='true'){snapshot();el.dataset.edit='true';}
  const value=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
  target[field]=value;
  if(field==='palette')target.colors=palettes[value].slice(1);
  if(el.type==='range')el.closest('label').querySelector('.value').textContent=value+el.dataset.suffix;
  if(live){renderPaper();toolbar();}
  else {delete el.dataset.edit;refresh();}
}
document.addEventListener('input',e=>{
  if(['text','range','color'].includes(e.target.type))bind(e.target,true);
});
document.addEventListener('change',e=>{
  if(e.target.type==='text' && e.target.dataset.bind){delete e.target.dataset.edit;return;}
  bind(e.target);
});
function showColors(){
  const s=map().style;
  dialog('Thang màu liên tục','<div class="row"><div class="grow">'+field('Nhỏ nhất','<input id="min" type="number" step="any" value="'+s.min+'">')+'</div><div class="grow">'+
    field('Lớn nhất','<input id="max" type="number" step="any" value="'+s.max+'">')+'</div></div>'+
    '<button class="link" data-act="rangeReset">Lấy khoảng dữ liệu gốc</button>'+
    field('Từ 2 đến 12 màu HEX','<textarea rows="3" id="hex">'+s.colors.join(', ')+'</textarea>')+
    '<p class="note">Các mốc màu cách đều từ nhỏ nhất đến lớn nhất. Giá trị vượt khoảng dùng màu ở đầu tương ứng.</p>'+
    '<div class="dialogFoot">'+button('applyColors','Áp dụng',null,'primary','Áp dụng')+'</div>');
}
function applyColors(){
  const min=$('min').valueAsNumber,max=$('max').valueAsNumber,hex=$('hex').value.trim().split(/[,\s;]+/);
  if(!(max>min) || hex.length<2 || hex.length>12 || hex.some(c=>!/^#[0-9a-f]{6}$/i.test(c))){
    $('hex').setCustomValidity('Cần Min < Max và 2–12 mã màu dạng #008080.');$('hex').reportValidity();return;
  }
  closeDialog();change(m=>Object.assign(m.style,{min,max,colors:hex,palette:'custom'}));
}
function layerMenu(){
  const m=map(),l=active(),i=m.layers.indexOf(l);
  dialog(l.name,(i>0?action('up','ArrowUp','Đưa lên trên'):'')+(i<m.layers.length-1?action('down','ArrowDown','Đưa xuống dưới'):'')+
    (l.kind==='raster'?action('classes','Palette','Phân lớp và chú giải')+action('metadata','Database','Xem metadata'):
    action('deleteLayer','Trash2','Xóa lớp','Có thể hoàn tác'))+action('rename','Pencil','Đổi tên lớp'));
}
function moveLayer(from,to){
  if(from===to)return;
  change(m=>m.layers.splice(to,0,m.layers.splice(from,1)[0]));
}
let movingLayer=null;
$('left').addEventListener('dragstart',e=>{
  const item=e.target.closest('.layer');
  if(!item)return;
  movingLayer=Number(item.dataset.idx);e.dataTransfer.setData('text/plain','layer');
});
$('left').addEventListener('dragend',()=>movingLayer=null);
$('left').addEventListener('drop',e=>{
  const item=e.target.closest('.layer');
  if(item&&movingLayer!==null){e.preventDefault();moveLayer(movingLayer,Number(item.dataset.idx));movingLayer=null;}
});
