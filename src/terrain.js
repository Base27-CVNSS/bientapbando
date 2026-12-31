// Orthographic mesh, depth sorted from back to front. All heights come from valid cells.
function terrain(){
  if(raster().affine)return toast('Ảnh xoay hoặc xiên cần nắn thẳng trước khi xem 3D.');
  if(raster().blank)return toast('Hãy mở GeoTIFF độ cao để xem địa hình.');
  const m=map(),r=raster(),[a,b,c,d]=m.box;
  const stats=summarize(r,m.box);
  if(!stats.n||c-a<2||d-b<2)return toast('Cần ít nhất 2 × 2 ô và giá trị hợp lệ trong khung.');
  dialog('Bề mặt 3D', '<div class="between"><strong class="ellipsis">'+esc(m.title)+'</strong><span class="pill">Kéo để xoay</span></div>'+
    '<canvas id="surface" width="1350" height="740"></canvas>'+
    '<div class="row"><div class="grow">'+field('Độ nổi','<input id="height" type="range" min="0" max="100" value="46">')+'</div>'+
    '<div class="grow">'+field('Góc nhìn','<input id="angle" type="range" min="12" max="89" value="43">')+'</div></div>'+
    '<p class="note">Giá trị từ '+fmt(stats.min)+' đến '+fmt(stats.max)+'. Độ nổi được chuẩn hóa để quan sát. Chỉ diễn giải là địa hình nếu ảnh là DEM. Lưới hiển thị được lấy mẫu từ vùng đang cắt.</p>'+
    '<div class="dialogFoot">'+button('surfacePNG','Tải ảnh','Download','primary','Tải ảnh 3D')+'</div>',true);
  const canvas=$('surface'),ctx=canvas.getContext('2d');
  const nx=Math.min(170,c-a),ny=Math.min(126,d-b);
  const width=(c-a)*r.dx,height=(d-b)*r.dy,extent=Math.hypot(width,height);
  const mesh=[],faces=[];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const x=i/(nx-1),y=j/(ny-1);
    const idx=(b+Math.round(y*(d-b-1)))*r.w+(a+Math.round(x*(c-a-1)));
    const val=r.values[idx],z=(val-stats.min)/(stats.max-stats.min||1);
    mesh.push({x:(x-.5)*width/extent,y:(y-.5)*height/extent,z,val});
    if(i&&j){
      const k=j*nx+i;
      for(const face of [[k-nx-1,k-nx,k],[k-nx-1,k,k-1]]){
        const pts=face.map(n=>mesh[n]);
        if(!pts.every(p=>Number.isFinite(p.val)))continue;
        const value=(pts[0].val+pts[1].val+pts[2].val)/3;
        const delta=(pts[0].z-pts[2].z)*3;
        const tint=clamp(.97+delta,.6,1.3);
        const base=m.style.classes?rgb(m.style.classes[classIndex(m.style,pts[0].val)].color):ramp(m.style,(value-m.style.min)/(m.style.max-m.style.min));
        const color=base.map(v=>Math.round(tint*v));
        faces.push({pts,fill:'rgb('+color.join(',')+')'});
      }
    }
  }
  let az=-.36,start=null,pending=false;
  function draw(){
    pending=false;
    const alt=Number($('angle').value)*Math.PI/180,ex=Number($('height').value)/245;
    const sc=Math.min(1250,660/(Math.sin(alt)+Math.cos(alt)*ex));
    const sin=Math.sin(az),cos=Math.cos(az);
    for(const p of mesh){
      p.u=675+sc*(cos*p.x-sin*p.y);p.depth=sin*p.x+cos*p.y;
      p.v=370+sc*(Math.sin(alt)*p.depth-Math.cos(alt)*(p.z-.5)*ex);
    }
    for(const f of faces)f.depth=f.pts[0].depth+f.pts[1].depth+f.pts[2].depth;
    faces.sort((x,y)=>x.depth-y.depth);
    ctx.fillStyle='#edf4f4';ctx.fillRect(0,0,1350,740);ctx.lineWidth=.9;
    for(const {pts:[p,q,s],fill} of faces){
      ctx.fillStyle=ctx.strokeStyle=fill;ctx.beginPath();
      ctx.moveTo(p.u,p.v);ctx.lineTo(q.u,q.v);ctx.lineTo(s.u,s.v);
      ctx.closePath();ctx.fill();ctx.stroke();
    }
    ctx.fillStyle='#3b5654';ctx.font='22px Inter';ctx.fillText(m.title+(r.demo?' · Mô phỏng':''),24,716,1250);
  }
  function request(){if(!pending){pending=true;requestAnimationFrame(()=>{if($('surface')===canvas)draw();});}}
  canvas.onpointerdown=e=>{start=[e.clientX,e.clientY,az,Number($('angle').value)];canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{
    if(!start)return;
    az=start[2]+(e.clientX-start[0])*.012;
    $('angle').value=clamp(start[3]+(e.clientY-start[1])*.3,12,89);request();
  };
  canvas.onpointerup=canvas.onpointercancel=()=>start=null;
  $('angle').oninput=$('height').oninput=request;draw();
}
