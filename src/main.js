function help(){
  dialog('Hướng dẫn biên tập',
    '<p><strong>1. Mở dữ liệu</strong><br>Chọn Thêm dữ liệu hoặc kéo tệp vào bàn vẽ. Mỗi GeoTIFF đơn băng tạo một trang. GeoJSON mặc định dùng WGS 84. Dữ liệu VN-2000 phải có mã EPSG nguồn. Mở GeoJSON trên bản mẫu chưa sửa để tạo bản đồ véc-tơ riêng.</p>'+
    '<p><strong>2. Chỉnh bản đồ</strong><br>Kéo lớp để đổi thứ tự, bấm mắt để ẩn lớp. Dùng V kéo điểm, nhãn hoặc đỉnh đường, vùng. Dùng P đặt điểm, T thêm chữ, L vẽ đường, G vẽ vùng. Bấm Xong hoặc Enter để kết thúc.</p>'+
    '<p><strong>3. Chọn phạm vi</strong><br>Lăn chuột và kéo trang để xem. Nhấn C rồi kéo khung để cắt trang in và thống kê. Mục Thống kê cho phép chọn từng vùng đã vẽ.</p>'+
    '<p><strong>4. Lưu và xuất</strong><br>Chọn Hệ tọa độ và tỷ lệ trong Bố cục để đổi WGS 84 hoặc VN-2000, chọn lưới vuông và kiểm tra khổ in. Ctrl+S lưu trang hiện tại thành tệp .atlas. Ctrl+Z hoàn tác, Ctrl+Y làm lại. Chọn Xuất bản đồ để tải PNG, PDF hoặc ZIP. Bản mẫu chỉ minh họa, không dùng như số liệu khảo sát.</p>'+
    '<p class="note">Atlas Studio 1.1 · Xử lý cục bộ. Dữ liệu sẽ mất nếu tải lại trang trước khi lưu dự án.</p>');
}
function execute(act,el){
  if(busy)return;
  const m=map(),l=active();
  if(['select','hand','crop','point','polygon','line','text'].includes(act))return setTool(act);
  switch(act) {
    case 'editor': case 'cancel':return setTool('select');
    case 'finish':return finish();
    case 'undo':return historyMove('undo','redo');
    case 'redo':return historyMove('redo','undo');
    case 'plus':return zoomAt(1.2);
    case 'minus':return zoomAt(1/1.2);
    case 'fit':zoom=1;pan=[0,0];return positionSheet();
    case 'full':return toggleFull();
    case 'help':return help();
    case 'close':return closeDialog();
    case 'left':case 'right':return togglePanel(act);
    case 'closePanel':return closePanels();
    case 'layout':case 'content':panel=act;return rightPanel();
    case 'land':case 'portrait':return change(m=>m.vertical=act==='portrait');
    case 'template':return change(m=>m.layout=el.dataset.key);
    case 'resetCrop':return change(m=>m.box=[0,0,raster().w,raster().h]);
    case 'eye':{
      const index=Number(el.closest('.layer').dataset.idx);
      return change(m=>m.layers[index].visible=!m.layers[index].visible);
    }
    case 'layerMenu':case 'selectLayer':{
      const row=el.closest('.layer');
      if(row){m.active=m.layers[Number(row.dataset.idx)].id;leftPanel();}
      if(act==='layerMenu')layerMenu();
      return;
    }
    case 'up':case 'down':{
      closeDialog();const i=m.layers.indexOf(l);return moveLayer(i,i+(act==='up'?-1:1));
    }
    case 'deleteLayer':
      closeDialog();
      if(l.kind!=='raster')change(m=>{m.layers=m.layers.filter(z=>z!==l);m.active=m.layers[0].id;});
      return;
    case 'rename':
      dialog('Đổi tên lớp',field('Tên hiển thị','<input id="rename" value="'+esc(l.name)+'" maxlength="80">')+
        '<div class="dialogFoot">'+button('commitName','Lưu',null,'primary','Lưu')+'</div>');
      return;
    case 'commitName':{
      const v=$('rename').value.trim();
      closeDialog();if(v)change(()=>{l.name=v;if(l.kind==='text'||(l.kind==='point'&&l.features.length===1))l.features[0].name=v;});return;
    }
    case 'place':{
      const name=$('annotation').value.trim();
      if(!name&&tool==='text'){$('annotation').setCustomValidity('Cần nhập nội dung.');$('annotation').reportValidity();return;}
      closeDialog();return addFeature('Point',annotationPoint,name);
    }
    case 'classes':return classPanel();
    case 'applyClasses':return applyClasses();
    case 'colors':return showColors();
    case 'rangeReset':$('min').value=rec().stats.min;$('max').value=rec().stats.max;return;
    case 'applyColors':return applyColors();
    case 'survey':return survey();
    case 'metadata':return metadata();
    case 'terrain':return terrain();
    case 'stats':return statsDialog();
    case 'surfacePNG':case 'chartPNG':{
      const is3D=act==='surfacePNG';
      const canvas=$(is3D?'surface':'plot');
      return png300(canvas).then(b=>download(b,filename(m.title)+(is3D?'-3D':'-bieu-do')+'.png'));
    }
    case 'sync':return dialog('Áp dụng cho '+records.length+' bản đồ',
      '<p>Sao chép bố cục, khổ giấy và khoảng giá trị màu của trang hiện tại sang các trang khác. Giữ nguyên dữ liệu, tiêu đề và vùng cắt của từng trang.</p>'+
      '<div class="dialogFoot">'+button('syncNow','Đồng bộ','Copy','primary','Đồng bộ')+'</div>');
    case 'syncNow':closeDialog();return syncRecords();
    case 'project':return projectMenu();
    case 'add':closeDialog();$('files').click();return;
    case 'save':
      return working('Đang lưu dự án…',()=>download(projectBlob(rec()),filename(m.title)+'.atlas'));
    case 'remove':
      return dialog('Đóng bản đồ?', '<p>Thao tác này bỏ các thay đổi chưa lưu của '+esc(rec().name)+' trong phiên hiện tại.</p>'+
        '<div class="dialogFoot">'+button('close','Hủy',null,'outline','Hủy')+button('removeNow','Đóng bản đồ',null,'outline danger','Đóng bản đồ')+'</div>');
    case 'removeNow':
      closeDialog();records.splice(current,1);
      if(records.length)return focusRecord(Math.max(0,current-1));
      records.push(createRecord(exampleRaster(),'Sa Pa · DEM mẫu'));return focusRecord(0);
    case 'demo':
      return working('Đang dựng bản mẫu…',()=>{
        appendRecord(createRecord(exampleRaster(),'Sa Pa · DEM mẫu'));focusRecord(current);
      });
    case 'export':return exportMenu();
    case 'png':case 'pdf':case 'batch':return exportMap(act);
  }
}
document.addEventListener('click',e=>{
  const target=e.target.closest('[data-act]')||e.target.closest('.layer');
  if(target)execute(target.dataset.act||'selectLayer',target);
  else if(e.target===$('dialog')){
    const d=e.target.getBoundingClientRect();
    if(e.clientX<d.left||e.clientX>d.right||e.clientY<d.top||e.clientY>d.bottom)closeDialog();
  }
});
document.addEventListener('keydown',shortcut);
document.querySelectorAll('i[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
records.push(createRecord(exampleRaster(),'Sa Pa · DEM mẫu'));
focusRecord(0);
document.fonts.ready.then(renderPaper);
