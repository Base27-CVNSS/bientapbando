function metadata(){
  const {r,name,stats}=rec();
  const rows=[
    ['Tên tệp',name],['Hệ tọa độ',r.epsg?'EPSG:'+r.epsg:'Chưa xác định'],['Đơn vị',r.unit],['Hệ trình bày',L.def?.name],['EPSG trình bày',L.dst||'Chưa rõ'],
    ['CRS nguồn đã gán',map().sourceCRS||'—'],['Ma trận ô',JSON.stringify(r.affine||[r.dx,0,0,-r.dy])],
    ['Định thức tuyệt đối',cellArea(r)+' '+r.unit+'²'],
    ['Kích thước',r.blank?'Lớp véc-tơ':r.w+' × '+r.h+' px'],
    ['Góc trên trái',[r.x,r.y].join(' / ')],['Góc dưới phải',world(r,[r.w,r.h]).join(' / ')],
    ['Kiểu dữ liệu',r.method],['Mô tả',r.description],['Thời gian',r.date],['CRS gốc',r.citation],['GDAL',r.gdal]
  ];
  if(!r.blank)rows.push(['Độ phân giải',r.dx+' × '+r.dy+' '+r.unit],['Ô hợp lệ',fmt(stats.n)+' / '+fmt(stats.total)],
    ['NoData',r.nodata??'Không khai báo'],['Khoảng giá trị',fmt(stats.min,6)+' → '+fmt(stats.max,6)],
    ['Nén',({1:'Không nén',5:'LZW',8:'Deflate',32946:'Deflate'})[r.compression]]);
  const data=rows.filter(([,v])=>v!=null&&v!=='');
  dialog('Thông tin dữ liệu gốc','<table class="meta">'+data.map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+esc(v)+'</td></tr>').join('')+'</table>'+
    '<div class="dialogFoot"><button id="metaSave" class="primary">'+icon('Download')+'Tải metadata JSON</button></div>',true);
  $('metaSave').onclick=()=>download(new Blob([JSON.stringify(Object.fromEntries(data),null,2)],{type:'application/json'}),filename(name)+'-metadata.json');
}
function statsDialog(){
  const m=map(),r=raster();
  if(r.blank)return toast('Cần một ảnh GeoTIFF để tính thống kê vùng.');
  const zones=[];
  for(const l of m.layers){
    const polys=l.features.filter(f=>f.geometry.type==='Polygon');
    if(polys.length>1)zones.push({name:l.name+' · Hợp tất cả vùng',items:polys});
    polys.forEach((f,i)=>zones.push({name:f.name||l.name+' · '+(i+1),items:[f]}));
  }
  const area=areaModel(r,L.src),canArea=area.plane!=null,hasEllipsoid=!!area.ellipsoid;
  if(L.clipped)zones.unshift({name:'Bên trong khung in khóa tỷ lệ',items:[framePolygon(r,L)]});
  dialog('Thống kê vùng','<div class="row"><div class="grow">'+field('Phạm vi tính','<select id="zone">'+opt(-1,'Toàn bộ vùng nguồn sau cắt',-1)+zones.map((z,i)=>opt(i,z.name,-1)).join('')+'</select>')+'</div>'+
    '<div class="grow">'+field('Dạng biểu đồ','<select id="kind"><option value="bar">Cột</option><option value="line">Đường</option><option value="pie">Vành khuyên</option></select>')+'</div></div>'+
    field('Xử lý ô biên','<select id="edge"><option value="center">Tâm ô nằm trong vùng</option><option value="fraction">Tỷ phần giao với một đa giác</option></select>')+
    '<p class="note">Phân tích ô gốc · '+(L.src?'EPSG:'+L.src:'Chưa rõ CRS')+' · Không lấy mẫu lại.'+(L.clipped?' Phạm vi nguồn và phạm vi in khác nhau. Chọn vùng cần tính.':'')+'</p><div id="results"></div>',true);
  function compute(){
    const zone=zones[Number($('zone').value)];
    $('edge').disabled=zone?.items.length!==1;
    if($('edge').disabled)$('edge').value='center';
    const fraction=$('edge').value==='fraction';
    const mask=fraction?fractionalMask(r,zone.items[0]):zone?zoneMask(r,zone.items):null;
    const {stats:s,bins}=binsFor(r,m.box,m.style,mask,area);
    if(!s.n){$('results').innerHTML='<p class="note">Không có ô hợp lệ trong phạm vi này.</p>';return;}
    const cols=['Khoảng / mã',fraction?'Ô quy đổi':'Số ô','% theo ô',...(canArea?['Lưới nguồn (ha)']:[]),...(hasEllipsoid?['Ellipsoid ≈ ha']:[])];
    const vals=bins.map(b=>[b.name,b.n,100*b.n/s.n,...(canArea?[b.n*area.plane/10000]:[]),...(hasEllipsoid?[(b.m2||0)/10000]:[])]);
    const totals=['Tổng',s.n,100,...(canArea?[s.n*area.plane/10000]:[]),...(hasEllipsoid?[bins.reduce((a,b)=>a+(b.m2||0),0)/10000]:[])];
    const summary=[[fraction?'Ô hợp lệ quy đổi':'Số ô hợp lệ',s.n],['Nhỏ nhất',s.min],['Lớn nhất',s.max],['Trung bình',s.mean]];
    $('results').innerHTML='<div class="chips">'+summary.map(([k,v])=>'<div><small>'+k+'</small><strong>'+fmt(v)+'</strong></div>').join('')+
      '</div><canvas id="plot" width="1800" height="500"></canvas><div class="scroll"><table><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+
      '</tr>'+vals.map((row,i)=>'<tr>'+row.map((v,k)=>'<td>'+(k?fmt(v,6):'<span class="swatch" style="background:'+bins[i].color+'"></span>'+esc(v))+'</td>').join('')+'</tr>').join('')+
      '<tr>'+totals.map(v=>'<th>'+(typeof v==='number'?fmt(v,6):v)+'</th>').join('')+'</tr></table></div><p class="note">Độ lệch chuẩn '+fmt(s.sd,4)+' · Loại '+fmt(s.total-s.n,5)+' ô không hợp lệ. '+(fraction?'Tính trọng số theo diện tích giao trong ô nguồn, trừ lỗ. ':'Quy tắc tâm ô. ')+
      (hasEllipsoid?(CRS.get(L.src).unit==='°'?'Diện tích theo vĩ độ trên ellipsoid.':'Hiệu chỉnh diện tích xấp xỉ theo 1/k² trên lưới nguồn.'):'Chưa tính diện tích ellipsoid.')+
      (r.demo?' Dữ liệu mô phỏng.':'')+'</p><div class="dialogFoot">'+button('chartPNG','Biểu đồ PNG','Image','outline','Tải biểu đồ')+
      '<button id="excel" class="primary">'+icon('FileSpreadsheet')+'Xuất Excel</button></div>';
    const title=(r.demo?'Mô phỏng · ':'')+m.title;
    const zoneName=zone?.name||'Vùng nguồn sau cắt';
    $('excel').onclick=()=>download(spreadsheet([[title,zoneName],['CRS nguồn',L.src||'Chưa rõ'],['CRS trình bày',L.dst||'Chưa rõ'],['Ô biên',$('edge').selectedOptions[0].text],...summary,['Độ lệch chuẩn',s.sd],['Ô bị loại',s.total-s.n],[],cols,...vals,totals]),filename(m.title)+'-thong-ke.xlsx');
    const chart=()=>drawPlot($('plot'),bins,s.n,$('kind').value,title+' · '+zoneName);
    $('kind').onchange=chart;chart();
  }
  $('edge').onchange=$('zone').onchange=compute;compute();
}
function drawPlot(canvas,bins,total,type,title){
  const ctx=canvas.getContext('2d'),max=Math.max(...bins.map(b=>b.n));
  ctx.fillStyle='white';ctx.fillRect(0,0,1800,500);ctx.fillStyle='#1e3734';
  ctx.font='bold 32px Inter';ctx.fillText(title,34,50,1700);ctx.font='28px Inter';
  if(type==='pie'){
    let a=-Math.PI/2;ctx.lineWidth=92;
    bins.forEach((b,i)=>{
      const t=a+b.n/total*2*Math.PI;ctx.beginPath();ctx.arc(375,282,152,a,t);ctx.strokeStyle=b.color;ctx.stroke();a=t;
      const x=720+Math.floor(i/6)*520,y=130+58*(i%6);
      ctx.fillStyle=b.color;ctx.fillRect(x,y-22,24,24);ctx.fillStyle='#173d3b';
      ctx.fillText(b.name+' · '+fmt(100*b.n/total,1)+'%',x+38,y,444);
    });
  }else{
    const step=1710/bins.length;
    ctx.textAlign='center';ctx.lineWidth=7;
    const points=bins.map((b,i)=>[45+step*(i+.5),415-290*b.n/max]);
    if(type==='line'){
      ctx.strokeStyle='#186b66';ctx.beginPath();points.forEach(([x,y])=>ctx.lineTo(x,y));ctx.stroke();
    }
    bins.forEach((b,i)=>{
      const [x,y]=points[i];ctx.fillStyle=b.color;
      if(type==='line'){ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.fill();}
      else ctx.fillRect(x-step*.34,y,step*.68,415-y);
      ctx.fillStyle='#273e3e';ctx.fillText(fmt(100*b.n/total,1)+'%',x,y-23,step*.94);ctx.fillText(b.name,x,465,step*.94);
    });
  }
}
