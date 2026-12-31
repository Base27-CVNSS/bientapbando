// An explicit color key is shared by the raster, legend, chart and spreadsheet.
function classPanel() {
  const s=map().style,codes=rec().stats.unique;
  const allowCodes=codes&&codes.length<=8;
  const presets=[['continuous','Liên tục'],['ndvi','NDVI · 5 khoảng'],['lst','Nhiệt độ (°C) · 5 khoảng'],['intervals','Tùy chỉnh khoảng']];
  if(allowCodes)presets.push(['codes','Theo từng mã giá trị']);
  const mode=s.classes?s.mode:'continuous';
  dialog('Phân lớp và chú giải',field('Kiểu biểu diễn','<select id="mode">'+presets.map(([k,t])=>opt(k,t,mode)).join('')+'</select>')+
    '<div id="classRows"></div><div class="dialogFoot">'+button('applyClasses','Áp dụng',null,'primary','Áp dụng')+'</div>');
  function setup(initial){
    const k=$('mode').value,isCode=k==='codes';
    if(k==='continuous'){
      $('classRows').innerHTML='<p class="note">Dùng dải màu liên tục theo giá trị nhỏ nhất và lớn nhất. Có thể điều chỉnh bảng màu trong bảng lớp.</p>';
      return;
    }
    const values=isCode?codes:k==='ndvi'?[0,.2,.4,.6,null]:k==='lst'?[20,25,30,35,null]:
      Array.from({length:5},(_,i)=>i===4?null:Number((s.min+(s.max-s.min)*(i+1)/5).toPrecision(8)));
    const swatches=k==='ndvi'?['#4583bb','#bf9666','#e6d77e','#88b35c','#21634b']:
      k==='lst'?['#326bad','#49b8c2','#e7d562','#f79852','#bf392b']:null;
    const list=initial&&s.classes?s.classes:values.map((end,i)=>{
      const color=swatches?.[i]||'#'+ramp(s,i/Math.max(1,values.length-1)).map(b=>b.toString(16).padStart(2,'0')).join('');
      return {end,color,label:isCode?fmt(end,6):''};
    });
    $('classRows').innerHTML='<p class="note">'+(isCode?'Mỗi mã có màu và nhãn riêng.':'Nhập các ngưỡng tăng dần. Mỗi khoảng gồm cận dưới, loại cận trên. Để trống nhãn để tự ghi khoảng. Ngưỡng NDVI và nhiệt độ chỉ là gợi ý, cần đối chiếu đơn vị dữ liệu.')+'</p>'+
      '<table class="classTable"><thead><tr><th>Màu</th><th>'+(isCode?'Mã':'Cận trên')+'</th><th>Nhãn</th></tr></thead><tbody>'+
      list.map((item,i)=>'<tr><td><input aria-label="Màu '+(i+1)+'" type="color" value="'+item.color+'"></td><td>'+
        (isCode?esc(item.end):i===list.length-1?'Không giới hạn':'<input aria-label="Ngưỡng '+(i+1)+'" type="number" step="any" value="'+item.end+'">')+
        '</td><td><input aria-label="Nhãn '+(i+1)+'" type="text" maxlength="32" value="'+esc(item.label)+'"></td></tr>').join('')+'</tbody></table>'+
      '<p class="note" id="classError" role="alert"></p>';
  }
  $('mode').onchange=()=>setup(false);
  setup(true);
}
function applyClasses(){
  const mode=$('mode').value;
  if(mode==='continuous'){
    closeDialog();return change(m=>{delete m.style.classes;delete m.style.mode;});
  }
  const rows=[...$('classRows').querySelectorAll('tbody tr')];
  const items=rows.map((tr,i)=>({
    color:tr.querySelector('[type=color]').value,
    end:mode==='codes'?rec().stats.unique[i]:tr.querySelector('[type=number]')?.valueAsNumber??null,
    label:tr.querySelector('[type=text]').value.trim()
  }));
  if(mode!=='codes'&&items.slice(0,-1).some(({end},i)=>!Number.isFinite(end)||(i>0&&end<=items[i-1].end))){
    $('classError').textContent='Cần nhập đủ các ngưỡng theo thứ tự tăng dần.';return;
  }
  closeDialog();change(m=>{Object.assign(m.style,{classes:items,mode,smooth:false,shade:false});});
}
