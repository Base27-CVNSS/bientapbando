const toolset=[
  ['select','MousePointer2','Chọn và di chuyển đối tượng (V)'],
  ['hand','Hand','Di chuyển trang (H)'],['crop','Crop','Cắt vùng (C)'],null,
  ['point','MapPin','Thêm điểm (P)'],['line','Spline','Vẽ đường (L)'],
  ['polygon','Pentagon','Vẽ vùng (G)'],['text','Type','Thêm chữ (T)'],null,
  ['undo','Undo2','Hoàn tác (Ctrl+Z)'],['redo','Redo2','Làm lại (Ctrl+Y)'],null,
  ['full','Maximize','Mở rộng bàn vẽ (F)']
];
const hints={crop:'Kéo một hình chữ nhật trong bản đồ',point:'Chạm vào bản đồ để đặt điểm',text:'Chạm vào bản đồ để đặt chữ',
  polygon:'Chọn ít nhất 3 đỉnh',line:'Chọn ít nhất 2 điểm',hand:'Kéo để di chuyển trang'};
let draft=[],gesture=null,annotationPoint;
function toolbar(){
  $('tools').innerHTML=toolset.map(t=>t?square(t[0],t[2],t[1],tool===t[0]):'<b></b>').join('');
  for(const key of ['undo','redo'])$('tools').querySelector('[data-act="'+key+'"]').disabled=!rec()[key].length;
  const hint=$('hint');
  hint.hidden=tool==='select';
  hint.innerHTML=(hints[tool]||'')+(['line','polygon'].includes(tool)?' · '+draft.length+'<button data-act="finish">Xong</button>':'')+'<button data-act="cancel">Đóng</button>';
  $('viewport').style.cursor=tool==='select'?'default':tool==='hand'?'grab':'crosshair';
}
function setTool(t){
  draft=[];gesture=null;tool=t;toolbar();drawOverlay();closePanels();
}
function drawOverlay(p=null){
  const svg=$('overlay');
  if(gesture?.type==='crop'&&p){
    const [x,y]=gesture.start;
    svg.innerHTML='<rect x="'+Math.min(x,p[0])+'" y="'+Math.min(y,p[1])+'" width="'+Math.abs(p[0]-x)+'" height="'+Math.abs(p[1]-y)+'" stroke="#0c786d" stroke-width="3" fill="#d5fff6" fill-opacity=".4" stroke-dasharray="10 5"/>';
    return;
  }
  const points=draft.map(pt=>mapPosition(L,raster(),pt));
  if(!points.length){svg.innerHTML='';return;}
  const all=p?[...points,p]:points;
  svg.innerHTML='<polyline points="'+all.map(q=>q.join(',')).join(' ')+'" stroke="#c34337" stroke-width="3" fill="'+(tool==='polygon'?'#f5ad9a55':'none')+'"/>'+
    points.map(q=>'<circle cx="'+q[0]+'" cy="'+q[1]+'" r="6" fill="white" stroke="#be4534" stroke-width="3"/>').join('');
}
function onSheet(e) {
  const rect=$('sheet').getBoundingClientRect();
  return [(e.clientX-rect.left)*L.W/rect.width,(e.clientY-rect.top)*L.H/rect.height];
}
const bounded=([x,y])=>[clamp(x,L.x,L.x+L.w),clamp(y,L.y,L.y+L.h)];
const toCell=([x,y])=>[L.a+(x-L.x)/L.w*(L.c-L.a),L.b+(y-L.y)/L.h*(L.d-L.b)];
const within=([x,y])=>x>=L.x&&x<L.x+L.w&&y>=L.y&&y<L.y+L.h;
function addFeature(type,points,name){
  const kind=tool, geom={type,coordinates:points};
  change(m=>{
    const item=layer(kind,name||({polygon:'Vùng',line:'Đường',point:'Điểm',text:'Nhãn'})[kind]+' '+m.layers.length,
      [{name,geometry:geom}],kind==='text'?'#203344':'#b73730',kind==='point'?6:3);
    m.layers.unshift(item);m.active=item.id;
  });
  setTool('select');
}
function finish(){
  if(tool==='polygon'&&draft.length>=3)addFeature('Polygon',[[...draft,draft[0]]],'');
  else if(tool==='line'&&draft.length>=2)addFeature('LineString',draft,'');
  else toast('Cần thêm đỉnh để hoàn tất.');
}
function addAtPoint(p){
  if(!within(p))return;
  if(tool==='point'||tool==='text'){
    annotationPoint=world(raster(),toCell(p));
    dialog(tool==='point'?'Thêm điểm':'Thêm nhãn',field(tool==='point'?'Tên điểm (có thể để trống)':'Nội dung','<input id="annotation" maxlength="80">')+
      '<div class="dialogFoot">'+button('place','Đặt lên bản đồ',null,'primary','Đặt lên bản đồ')+'</div>');
    $('annotation').focus();
  }else if(['line','polygon'].includes(tool)){draft.push(world(raster(),toCell(p)));toolbar();drawOverlay();}
}
function nearest(p){
  const r=raster(),tolerance=Math.min(32,11*L.W/$('sheet').clientWidth);
  let best=null,distance=tolerance;
  for(const l of map().layers){
    if(!l.visible||l.kind==='raster')continue;
    for(const f of l.features){
      const g=f.geometry;
      const points=g.type==='Point'?[g.coordinates]:g.type==='Polygon'?g.coordinates.flat():g.coordinates;
      for(const xy of points){
        const [a,b]=mapPosition(L,r,xy);
        const d=Math.hypot(a-p[0],b-p[1]);
        if(d<distance){distance=d;best={l,f,xy};}
      }
    }
  }
  return best;
}
const viewport=$('viewport');
viewport.onpointerdown=e=>{
  if(gesture)return;
  const start=onSheet(e);
  viewport.setPointerCapture(e.pointerId);
  const base={start,client:[e.clientX,e.clientY],id:e.pointerId};
  if(tool==='hand'||e.button===1)gesture={...base,type:'pan',original:pan};
  else if(tool==='select'){
    const hit=within(start)&&nearest(start);
    if(hit){
      map().active=hit.l.id;leftPanel();
      gesture={...base,type:'move',hit};
    }else gesture={...base,type:'pan',original:pan};
  }else if(within(start)) gesture={...base,type:tool};
};
viewport.onpointermove=e=>{
  const p=onSheet(e),q=bounded(p);
  if(within(p)){
    const cell=toCell(p),r=raster(),[x,y]=world(r,cell);
    const z=r.values[Math.floor(cell[1])*r.w+Math.floor(cell[0])];
    $('coords').textContent='X '+fmt(x,r.unit==='°'?6:1)+'   Y '+fmt(y,r.unit==='°'?6:1)+'   ·   '+fmt(z,4);
  }else $('coords').textContent='';
  if(!gesture){if(draft.length)drawOverlay(q);return;}
  if(gesture.id!==e.pointerId)return;
  const g=gesture,dx=e.clientX-g.client[0],dy=e.clientY-g.client[1];
  if(g.type==='pan'){pan=[g.original[0]+dx,g.original[1]+dy];positionSheet();}
  if(g.type==='crop')drawOverlay(q);
  if(g.type==='move'&&(g.edited||Math.hypot(dx,dy)>3)){
    if(!g.edited){snapshot();g.edited=true;toolbar();}
    const xy=world(raster(),toCell(q)),ref=g.hit.xy;
    const geom=g.hit.f.geometry;
    if(geom.type==='Polygon'){
      for(const ring of geom.coordinates)if(ring[0]===ref||ring.at(-1)===ref){
        ring[0].splice(0,2,...xy);ring.at(-1).splice(0,2,...xy);
      }
    }
    ref.splice(0,2,...xy);renderPaper();
  }
};
viewport.onpointerup=e=>{
  if(!gesture||gesture.id!==e.pointerId)return;
  const p=onSheet(e),g=gesture;gesture=null;
  if(g.type==='crop'){
    const [x,y]=toCell(g.start),[u,v]=toCell(bounded(p));
    if(Math.abs(u-x)>=1&&Math.abs(v-y)>=1){
      change(m=>m.box=[Math.floor(Math.min(x,u)),Math.floor(Math.min(y,v)),Math.ceil(Math.max(x,u)),Math.ceil(Math.max(y,v))]);
      zoom=1;pan=[0,0];positionSheet();
    }
    setTool('select');
  }else if(['text','point','line','polygon'].includes(g.type)) addAtPoint(p);
};
viewport.onpointercancel=()=>{gesture=null;drawOverlay();};
viewport.onpointerleave=()=>$('coords').textContent='';
viewport.onwheel=e=>{
  e.preventDefault();const rect=viewport.getBoundingClientRect();
  zoomAt(e.deltaY<0?1.13:1/1.13,e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
};
new ResizeObserver(positionSheet).observe(viewport);
const mobile=()=>matchMedia('(max-width:960px)').matches;
function closePanels(){for(const k of ['left','right'])$(k).classList.remove('open');}
function togglePanel(k){
  if(mobile()){
    const wasOpen=$(k).classList.contains('open');closePanels();if(!wasOpen)$(k).classList.add('open');
  }else $(k).hidden=!$(k).hidden;
}
matchMedia('(max-width:960px)').addEventListener('change',()=>{closePanels();$('left').hidden=$('right').hidden=false;});
function toggleFull(){
  if(mobile())return document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
  const hide=!($('left').hidden&&$('right').hidden);
  $('left').hidden=$('right').hidden=hide;
}
function shortcut(e){
  if($('dialog').open){
    if(e.key==='Enter'&&e.target.id==='annotation')execute('place');
    return;
  }
  if(busy||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
  const key=e.key.toLowerCase();
  const act=e.ctrlKey||e.metaKey?({s:'save',z:e.shiftKey?'redo':'undo',y:'redo',o:'add'})[key]:
    ({v:'select',h:'hand',c:'crop',p:'point',l:'line',g:'polygon',t:'text',f:'full',escape:'cancel',enter:draft.length?'finish':null})[key];
  if(act){e.preventDefault();execute(act);}
}
