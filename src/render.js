const pageSizes={A4:[297,210],A3:[420,297],A5:[210,148]};
function paperSize(m) {
  const [w,h]=pageSizes[m.paper];
  return m.vertical?[h,w]:[w,h];
}
function layoutFor(m,r) {
  const [mw,mh]=paperSize(m), W=m.vertical?850:1200,H=W*mh/mw;
  const side=m.layout==='side',inside=m.layout==='inside',simple=m.layout==='simple';
  const margin=m.grid?70:36, y0=m.grid?119:96;
  const availW=W-margin*2-(side?185:0),availH=H-y0-146;
  const [a,b,c,d]=m.box,F=frameFor(m,r),spanX=F.east-F.west,spanY=F.north-F.south;
  const fit=Math.max(spanX/availW,spanY/availH);
  const lock=F.metric&&m.lockScale;
  const u=lock?lock*mw/(1000*W):fit;
  const w=Math.min(availW,spanX/u),h=Math.min(availH,spanY/u);
  const x=margin+(availW-w)/2,y=y0+(availH-h)/2;
  const scale=F.metric?u*1000*W/mw:0;
  const clipped=!!lock&&u<fit*(1-1e-10);
  if(clipped){
    F.west=F.cx-w*u/2;F.east=F.cx+w*u/2;F.north=F.cy+h*u/2;F.south=F.cy-h*u/2;
    F.notice.push('Tỷ lệ khóa chỉ in phần giữa ảnh. Chọn Vừa khung để in hết.');
  }
  const auto=tickStep(u*143,1);
  const step=F.metric&&m.gridStep||auto;
  if(m.grid&&step/u<8)F.notice.push('Lưới quá dày. Hãy tăng bước lưới trước khi xuất.');
  if(m.grid&&step>Math.min(w,h)*u)F.notice.push('Bước lưới lớn hơn cạnh ngắn của khung.');
  const L={...F,W,H,mw,mh,x,y,w,h,a,b,c,d,side,inside,simple,scale,clipped,step,u,fitScale:F.metric?fit*1000*W/mw:0};
  L.bar=barFor(L,m);
  if(m.scale&&L.bar&&!L.bar.fits)L.notice.push('Thước không vừa trang. Hãy chọn độ dài tự động.');
  L.blocked=!!(m.grid&&step/u<8||m.scale&&L.bar&&!L.bar.fits);
  return L;
}
function tickStep(range,n) {
  const d=10**Math.floor(Math.log10(range/n)), t=range/n/d;
  return ([1,2,2.5,5,10].find(x=>x>=t)||10)*d;
}
function drawGrid(ctx,L,r,font) {
  const {x,y,w,h,step}=L;
  if(step/L.u<8)return;
  ctx.save();
  ctx.fillStyle='#34423f';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='14px '+font;
  for(let vertical of [true,false]){
    const lo=vertical?L.west:L.south;
    const high=vertical?L.east:L.north;
    const every=Math.max(1,Math.ceil(88*L.u/step));
    const start=Math.ceil(lo/step);
    for(let z=0;z<180;z++){
      const t=(start+z)*step;
      if(t>=high)break;
      const p=(t-lo)/(high-lo);
      if(p<.001||p>.999)continue;
      const X=x+w*p,Y=y+h*(1-p);
      ctx.strokeStyle='rgba(23,51,47,.36)';ctx.lineWidth=1;
      ctx.setLineDash([5,6]);ctx.beginPath();
      if(vertical){ctx.moveTo(X,y);ctx.lineTo(X,y+h);}
      else{ctx.moveTo(x,Y);ctx.lineTo(x+w,Y);}
      ctx.stroke();ctx.setLineDash([]);
      if((start+z)%every||p<.026||p>.974)continue;
      const text=fmt(t,Math.min(12,Math.max(0,Math.ceil(-Math.log10(step))+1)))+(L.unit==='°'?'°':'');
      for(let end of [0,1]) {
        ctx.save();
        if(vertical){ctx.translate(X,y+end*h);if(!end)ctx.scale(1,-1);}
        else {ctx.translate(x+end*w,Y);ctx.rotate(-Math.PI/2);if(!end)ctx.scale(1,-1);}
        ctx.fillRect(-.55,0,1.1,6);
        ctx.translate(0,17); if(!end)ctx.scale(1,-1);
        ctx.fillText(text,0,0,Math.max(12,(vertical?w:h)*step*every/(high-lo)-8));ctx.restore();
      }
    }
  }
  ctx.restore();
}
function north(ctx,x,y) {
  ctx.save();ctx.translate(x,y);ctx.fillStyle='#ffffffed';
  ctx.beginPath();ctx.arc(0,0,36,0,2*Math.PI);ctx.fill();
  ctx.font='bold 15px Georgia,serif';ctx.textAlign='center';ctx.fillStyle='#162c2b';ctx.fillText('N',0,-16);
  ctx.translate(0,7);ctx.lineWidth=1.2;ctx.strokeStyle=ctx.fillStyle;
  ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<4;i++){
    const len=i%2?16:20;
    ctx.beginPath();ctx.moveTo(0,-len);ctx.lineTo(4,-4);ctx.lineTo(0,0);ctx.lineTo(-4,-4);
    ctx.closePath();ctx.fillStyle='white';ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,-len);ctx.lineTo(-4,-4);ctx.lineTo(0,0);
    ctx.fillStyle='#162c2b';ctx.fill();ctx.rotate(Math.PI/2);
  }
  ctx.restore();
}
function drawVector(ctx,L,r,layer,font) {
  const map=pt=>mapPosition(L,r,pt);
  const {color,width}=layer;
  ctx.save();
  ctx.globalAlpha=layer.opacity/100;
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const f of layer.features){
    const {type,coordinates:xy}=f.geometry;
    const c=f.color||color;
    ctx.strokeStyle=c;ctx.fillStyle=c;ctx.lineWidth=f.width||width;
    if(type!=='Point'){
      ctx.beginPath();
      for(const coords of type==='Polygon'?xy:[xy]){
        coords.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](...map(p)));
        if(type==='Polygon')ctx.closePath();
      }
      if(type==='Polygon'){
        ctx.save();ctx.globalAlpha*=.2;ctx.fill('evenodd');ctx.restore();
      }
      if(layer.kind==='river') {
        ctx.save();ctx.lineWidth+=2;ctx.strokeStyle='#e0f7ffad';ctx.stroke();ctx.restore();
      }
      ctx.stroke();
      continue;
    }
    const [x,y]=map(xy), size=f.main?8:f.peak?8:width+2;
    ctx.save();ctx.translate(x,y);
    if(layer.kind!=='text'){
      ctx.beginPath();
      if(f.peak){ctx.moveTo(0,-10);ctx.lineTo(-9,6);ctx.lineTo(9,6);ctx.closePath();}
      else ctx.arc(0,0,size,0,Math.PI*2);
      ctx.fillStyle=f.main?'#be4939':c;ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2.8;ctx.stroke();
    }
    if(f.name && layer.labels!==false) {
      const textSize=layer.size||18;
      ctx.font='700 '+(f.main?textSize*1.42:textSize)+'px '+font;
      ctx.textAlign='center';ctx.lineWidth=4;ctx.strokeStyle='#fffffff5';ctx.fillStyle=c;
      const labelY=layer.kind==='text'?5:-size-6;
      const tx=clamp(0,L.x-x+ctx.measureText(f.name).width/2+3,L.x+L.w-x-ctx.measureText(f.name).width/2-3);
      ctx.strokeText(f.name,tx,labelY,L.w-10);ctx.fillText(f.name,tx,labelY,L.w-10);
    }
    ctx.restore();
  }
  ctx.restore();
}
function drawLegend(ctx,m,L) {
  const {W,H,x,y,w,h,side,inside}=L;
  const s=m.style, left=side?W-200:inside?x+22:70,top=side?H/2-65:inside?y+h-110:H-99;
  const length=side?156:Math.min(inside?w-92:W*.415,465);
  if(length<64)return;
  ctx.save();ctx.translate(left,top);
  if(inside){ctx.fillStyle='#ffffffef';ctx.fillRect(-13,-8,length+38,96);}
  ctx.fillStyle='#243f3c';ctx.textAlign='left';ctx.font='bold 16px '+m.font;
  ctx.fillText(m.legendName||'Giá trị',0,16,length);
  if(s.classes){
    const cols=side?1:Math.ceil(s.classes.length/2);
    const width=side?160:inside?length:W-440;
    const cell=width/cols;
    ctx.font='14px '+m.font;
    s.classes.forEach((c,i)=>{
      const px=(i%cols)*cell,py=28+Math.floor(i/cols)*21;
      ctx.fillStyle=c.color;ctx.fillRect(px,py,14,14);
      ctx.fillStyle='#253e3b';ctx.fillText(classLabel(s,i),px+19,py+12,cell-25);
    });
    ctx.restore();return;
  }
  const grad=ctx.createLinearGradient(0,0,length,0);
  colors(s).forEach((c,i,all)=>grad.addColorStop(i/(all.length-1),c));
  ctx.fillStyle=grad;ctx.fillRect(0,27,length,15);
  ctx.fillStyle='#2a3b39';ctx.font='14px '+m.font;
  const n=length<280?2:5;
  for(let i=0;i<=n;i++){
    const pos=length*i/n;
    ctx.fillRect(pos,42,1,4);
    ctx.textAlign=i===0?'left':i===n?'right':'center';
    ctx.fillText(fmt(s.min+(s.max-s.min)*i/n,s.max-s.min>30?0:3),pos,63,length/n-4);
  }
  ctx.restore();
}
function drawScale(ctx,L,m,r) {
  const {W,H,scale}=L;
  if(!L.bar?.fits)return;
  const {length:len,dist}=L.bar;
  ctx.save();ctx.translate(W-168-len/2,H-81);
  ctx.fillStyle=ctx.strokeStyle='#243733';ctx.font='bold 16px '+m.font;
  ctx.textAlign='center';ctx.fillText('1 : '+fmt(scale,scale<10?3:0)+' · Lưới',len/2,-6);
  ctx.lineWidth=1.2;ctx.strokeRect(0,7,len,8);
  // Vertical witnesses mark the exact reference points for a physical ruler.
  ctx.beginPath();
  for(const end of [0,len]){ctx.moveTo(end,2);ctx.lineTo(end,18);}
  ctx.stroke();
  for(let i=0;i<4;i+=2)ctx.fillRect(len*i/4,7,len/4,8);
  ctx.font='14px '+m.font;
  for(let i=0;i<=2;i++){
    if(i===1&&len<85)continue;
    ctx.fillText(fmt(dist*i/2/(dist>=1000?1000:1),6)+(i===2?(dist>=1000?' km':' m'):''),len*i/2,34);
  }
  ctx.restore();
}
function paint(canvas,m,r,pixels,outputDpi=0,format='png') {
  const L=layoutFor(m,r),{W,H,x,y,w,h,a,b,c,d,side,inside,simple}=L;
  canvas.width=outputDpi?Math.round(L.mw*outputDpi/25.4):W*2;
  canvas.height=outputDpi?Math.round(L.mh*outputDpi/25.4):H*2;
  const ctx=canvas.getContext('2d',{alpha:false});
  // PNG pixels have equal pitch. PDF embeds its bitmap in an exact mm rectangle.
  if(outputDpi && format!=='pdf'){
    const k=outputDpi*L.mw/(25.4*W);
    ctx.scale(k,k);
  }else ctx.scale(canvas.width/W,canvas.height/H);
  ctx.fillStyle='white';ctx.fillRect(0,0,W+1,H+1);
  ctx.fillStyle='#132f2c';ctx.textAlign=simple||side?'left':'center';
  const tx=simple||side?55:W/2;
  ctx.font='700 '+m.titleSize+'px '+m.font;
  ctx.fillText(m.title,tx,m.subtitle?51:64,W-105);
  ctx.font='16px '+m.font;ctx.fillStyle='#46645e';ctx.fillText(m.subtitle,tx,78,W-105);
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.fillStyle='#f5f7f6';ctx.fillRect(x,y,w,h);
  for(const layer of [...m.layers].reverse()){
    if(!layer.visible)continue;
    if(layer.kind==='raster'){
      ctx.globalAlpha=layer.opacity/100;
      ctx.imageSmoothingEnabled=m.style.smooth;
      if(L.warped){
        ctx.imageSmoothingEnabled=false;
        ctx.drawImage(warpCanvas(pixels,r,m,L,canvas.width/W),x,y,w,h);
      }else{
        const [i,j]=pixelOf(r,[L.west,L.north]),[u,v]=pixelOf(r,[L.east,L.south]);
        ctx.drawImage(pixels,i,j,u-i,v-j,x,y,w,h);
      }
      ctx.globalAlpha=1;
    }else drawVector(ctx,L,r,layer,m.font);
  }
  ctx.restore();
  if(m.grid)drawGrid(ctx,L,r,m.font);
  if(m.frame){
    ctx.lineWidth=1.6;ctx.strokeStyle='#284542';ctx.strokeRect(x,y,w,h);
    if(m.layout==='double'){ctx.lineWidth=.85;ctx.strokeRect(x-5,y-5,w+10,h+10);}
  }
  if(m.north && w>90 && h>90)north(ctx,simple?x+54:x+w-54,y+54);
  if(m.legend && m.layers.some(l=>l.kind==='raster'&&l.visible))drawLegend(ctx,m,L);
  if(m.scale)drawScale(ctx,L,m,r);
  ctx.fillStyle='#536762';ctx.font='13px '+m.font;
  ctx.textAlign='left';
  const source=[r.demo?'Dữ liệu mô phỏng':m.source,m.author].filter(Boolean).join('   ·   ');
  const note=L.scale&&m.scale?'In 100% · Đổi kích thước làm thay đổi tỷ lệ số':'';
  ctx.fillText(source,side||inside?38:70,H-13,W*.29);
  ctx.textAlign='center';ctx.fillText(note,W/2,H-13,W*.31);
  ctx.textAlign='right';ctx.fillText(L.dst?(L.def?.name||'')+' · EPSG:'+L.dst:'Chưa rõ CRS',W-40,H-13,W*.29);
  return L;
}
