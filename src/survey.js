function crsChoices(selected,allowNative=true){
  const group=(name,ids)=>'<optgroup label="'+esc(name)+'">'+ids.map(id=>{
    const def=CRS.get(id);
    return opt(id,def.name+' · '+id+(def.region?' · '+def.region:''),selected);
  }).join('')+'</optgroup>';
  return (allowNative?opt(0,'Giữ hệ gốc',selected):opt(0,'Chưa gán',selected))+
    group('WGS 84',[4326,32648,32649])+
    group('VN-2000',[4756,3405,3406])+
    group('VN-2000 · TM-3 theo kinh tuyến trục',CRS.local.map(row=>row[0]));
}
const unitLabel=n=>n>=1000?fmt(n/1000)+' km':fmt(n)+' m';
function frameSummary(L,m){
  const scale=L.scale?'1 : '+fmt(L.scale,0):'Không dùng tỷ lệ mét';
  const grid=m.grid?(L.metric?unitLabel(L.step)+' × '+unitLabel(L.step):
    L.unit==='°'?'Kinh vĩ tuyến':L.unit==='px'?'Lưới ô ảnh':'Lưới nguồn'):'Ẩn lưới';
  return '<button class="surveyButton" data-act="survey"><span class="between"><strong>'+icon('Globe2',16)+' Hệ tọa độ và tỷ lệ</strong>'+icon('ChevronRight',15)+'</span>'+
    '<span class="surveyCRS">'+esc(L.def?.name||(L.dst?'EPSG:'+L.dst:'Chưa rõ hệ nguồn'))+'</span>'+
    '<small>'+scale+' · '+grid+'</small></button>'+
    (L.notice.length?'<p class="warn">'+esc(L.notice.join(' '))+'</p>':'');
}
function getAudit(m,r){
  const f=layoutFor(m,r);
  const source=CRS.get(f.src),def=f.def;
  const bounds=[f.west,f.south,f.east,f.north];
  const rows=[['Hệ nguồn',(source?.name||'Chưa hỗ trợ')+' · '+(f.src?'EPSG:'+f.src:'Chưa gán')],
    ['Hệ trình bày',(def?.name||'Theo tệp')+' · '+(f.dst?'EPSG:'+f.dst:'Chưa gán')],
    ['Tâm khung '+(f.unit==='°'?'(kinh, vĩ)':'(E, N)'),[f.cx,f.cy].map(v=>fmt(v,f.unit==='°'?8:3)).join(' / ')+' '+f.unit]];
  if(def?.k0)rows.push(['Transverse Mercator',CRS.dms(def.cm)+' · k₀ = '+fmt(def.k0,4)],['Gốc giả E / N','500.000 / '+fmt(def.fn)+' m']);
  if(source&&def&&source.vn!==def.vn)rows.push(['Chuyển hệ quy chiếu','EPSG:6960 · 7 tham số · h = 0 m']);
  if(f.unit==='°')rows.push(['Lưới','Kinh vĩ tuyến · độ. Chọn UTM hoặc TM-3 để dùng thước mét.']);
  if(f.scale){
    const sx=(f.east-f.west)*1000/(f.mw*f.w/f.W),sy=(f.north-f.south)*1000/(f.mh*f.h/f.H);
    rows.push(['Khung in',fmt(f.w*f.mw/f.W,3)+' × '+fmt(f.h*f.mh/f.H,3)+' mm'],
      ['Mẫu số theo E / N',fmt(sx,3)+' / '+fmt(sy,3)],
      ['Bước lưới E / N',m.grid?unitLabel(f.step)+' / '+unitLabel(f.step):'Ẩn lưới']);
    if(m.scale&&f.bar)rows.push(['Thước lưới '+unitLabel(f.bar.dist),fmt(f.bar.mm,3)+' mm · '+fmt(f.bar.px,2)+' px']);
    if(def?.k0){
      const k=CRS.factor([f.cx,f.cy],def);
      const ks=[[f.west,f.south],[f.west,f.north],[f.east,f.south],[f.east,f.north]].map(p=>CRS.factor(p,def));
      rows.push(['k tại tâm',fmt(k,9)],['k tại bốn góc',ks.map(v=>fmt(v,8)).join(' · ')],
        ['1 km lưới tại tâm','≈ '+fmt(1000/k,3)+' m trên ellipsoid']);
    }
  }
  rows.push(['Kích thước PNG',paperSize(m).map(d=>Math.round(d*300/25.4)).join(' × ')+' px · 300 DPI']);
  return {f,bounds,rows};
}
function survey(){
  const m=map(),r=raster();
  const mayAssign=!r.epsg&&r.unit!=='px';
  const options=(id,entries,selected)=>'<select id="'+id+'">'+entries.map(([n,v])=>opt(n,v,selected)).join('')+'</select>';
  const lengths=steps.map(v=>[v,unitLabel(v)]);
  dialog('Hệ tọa độ và tỷ lệ in',
    '<div class="surveyGrid"><section><h3>Hệ tọa độ</h3>'+
    (mayAssign?field('Gán hệ nguồn theo hồ sơ tệp','<select id="srcId">'+crsChoices(m.sourceCRS||0,false)+'</select>'):
      '<p class="note">Nguồn · '+esc(CRS.get(r.epsg)?.name||'Theo tệp')+' '+(r.epsg?'(EPSG:'+r.epsg+')':'· thiếu định vị')+'</p>')+
    field('Hệ trình bày','<select id="dstId">'+crsChoices(m.target||0)+'</select>')+
    '<p class="note">Chọn theo kinh tuyến trục trong hồ sơ. Địa danh theo vùng tham chiếu EPSG, có thể khác địa giới hiện nay.</p>'+
    '<div id="metricOptions">'+
      field('Bước lưới vuông',options('gridStep',[[0,'Tự động'],...lengths],m.gridStep||0))+
      field('Tỷ lệ in',options('lockScale',[[0,'Vừa khung'],...scaleChoices.map(v=>[v,'1 : '+fmt(v)]),[-1,'Nhập mẫu số…']],scaleChoices.includes(m.lockScale)?m.lockScale:m.lockScale?-1:0))+
      '<div id="customScale">'+field('Mẫu số M (1 : M)','<input type="number" id="denom" min="1" max="100000000" value="'+Number(m.lockScale||210783)+'">')+'</div>'+
      field('Thước đồ họa',options('barLength',[[0,'Tự động'],...lengths],m.barLength||0))+
      '<p class="note">Tỷ lệ theo khoảng cách lưới. Chưa hiệu chỉnh độ cao thực địa. Chỉ đúng khi in ở 100%.</p></div>'+
    '</section><section><h3>Kiểm tra trước khi áp dụng</h3><div id="audit" aria-live="polite"></div></section></div>'+
    '<div class="dialogFoot">'+button('close','Hủy',null,'outline','Hủy')+
    '<button class="outline" id="auditDownload">'+icon('FileJson')+'Phiếu JSON</button>'+
    '<button class="primary" id="applySurvey">'+icon('Check')+'Áp dụng</button></div>',true);
  if(!mayAssign&&!CRS.get(r.epsg))$('dstId').disabled=true;
  let settings,report;
  function preview(){
    const sourceCRS=mayAssign?Number($('srcId').value):0;
    const target=Number($('dstId').value),dst=target||r.epsg||sourceCRS;
    const projected=!!CRS.get(dst)?.k0||(r.unit==='m'&&dst&&dst!==3857);
    const custom=$('lockScale').value==='-1';
    $('metricOptions').hidden=!projected;$('customScale').hidden=!custom;
    const lockScale=projected?(custom?$('denom').valueAsNumber:Number($('lockScale').value)):0;
    settings={sourceCRS,target,lockScale,gridStep:projected?Number($('gridStep').value):0,
      barLength:projected?Number($('barLength').value):0};
    try{
      if(projected&&custom&&(!Number.isInteger(lockScale)||lockScale<1||lockScale>1e8))throw Error('Nhập mẫu số nguyên từ 1 đến 100.000.000.');
      if(sourceCRS&&r.unit!=='?'&&CRS.get(sourceCRS).unit!==r.unit)throw Error('Đơn vị hệ gán khác đơn vị trong GeoTIFF.');
      if(sourceCRS&&m.sourceCRS&&m.sourceCRS!==sourceCRS&&m.layers.some(l=>l.features.length))
        throw Error('Không thể gán lại hệ nguồn khi đã có lớp véc-tơ. Hãy mở lại ảnh gốc.');
      const candidate={...m,...settings};
      const {f,rows,bounds}=getAudit(candidate,r);
      if(f.src!==f.dst){
        for(const l of m.layers)for(const feature of l.features){
          const walk=pts=>Array.isArray(pts[0])?pts.forEach(walk):CRS.transform(pts,f.src,f.dst);
          walk(feature.geometry.coordinates);
        }
      }
      report={file:rec().name,simulation:!!r.demo,sourceEPSG:f.src,displayEPSG:f.dst,bounds,
        axisOrder:f.unit==='°'?'lon,lat':'E,N',settings,gridScale:f.scale||null,gridStep:f.step,
        scaleBar:m.scale?f.bar:null,dimensionsMM:[f.mw,f.mh],dpi:300,info:Object.fromEntries(rows),warnings:f.notice};
      $('audit').innerHTML='<table class="meta">'+rows.map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+esc(v)+'</td></tr>').join('')+'</table>'+
        (f.notice.length?'<p class="warn">'+esc(f.notice.join(' '))+'</p>':'')+
        (f.scale?field('Kích thước khi chèn Word (%)','<input type="number" value="100" min="1" max="1000" id="resizeRatio">')+'<p class="note" id="printRatio"></p>':'')+
        (f.def?.vn||CRS.get(f.src)?.vn?'<p class="note">VN-2000 trên đất liền. Đối chiếu điểm khống chế trước khi dùng cho hồ sơ đo đạc.</p>':'');
      if(f.scale){
        const recalc=()=>{
          const p=$('resizeRatio').valueAsNumber;
          $('printRatio').textContent=p>0?'Tỷ lệ sau khi co giãn đồng dạng ≈ 1 : '+fmt(f.scale*100/p,0):'Cần phần trăm lớn hơn 0.';
        };
        $('resizeRatio').oninput=recalc;recalc();
      }
      $('applySurvey').disabled=$('auditDownload').disabled=f.blocked;
    }catch(e){
      $('audit').innerHTML='<p class="warn">'+esc(e.message)+'</p>';
      $('applySurvey').disabled=$('auditDownload').disabled=true;
    }
  }
  for(const id of ['srcId','dstId','gridStep','lockScale','barLength','denom'])if($(id))$(id).oninput=preview;
  $('auditDownload').onclick=()=>download(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),filename(m.title)+'-kiem-dinh.json');
  $('applySurvey').onclick=()=>{closeDialog();setTool('select');change(m=>Object.assign(m,settings));};
  preview();
}
