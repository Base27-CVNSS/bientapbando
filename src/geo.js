const palettes={
  terrain:['Địa hình','#19705a','#61a96b','#b3ce78','#f3e49a','#e7b272','#c8784e','#935343','#f8ede1'],
  ndvi:['NDVI','#af4838','#e89c63','#f7eab0','#9bc970','#459955','#005835'],
  viridis:['Viridis','#440154','#414487','#2a788e','#22a884','#7ad151','#fde725'],
  blue:['Thủy văn','#e5f6fe','#82d5e8','#2e97cf','#1255a2','#172558'],
  hot:['Nhiệt độ','#382b86','#26a6d0','#c3ebbb','#ffe673','#f79043','#a91930'],
  gray:['Đơn sắc','#151b22','#ffffff']
};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('vi-VN',{maximumFractionDigits:d}):'—';
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const colors=s=>s.reverse ? s.colors.slice().reverse() : s.colors;
function ramp(s,t) {
  const u=clamp(t,0,1)*(s.colors.length-1),v=s.reverse?s.colors.length-1-u:u;
  const i=Math.min(Math.floor(v),s.colors.length-2);
  const a=rgb(s.colors[i]),b=rgb(s.colors[i+1]);
  return a.map((c,k)=>Math.round(c+(b[k]-c)*(v-i)));
}
function summarize(r,box=[0,0,r.w,r.h],mask=null) {
  const [x0,y0,x1,y1]=box;
  let min=Infinity,max=-Infinity,mean=0,m2=0,n=0,total=0;
  const unique=new Set();
  for(let j=y0;j<y1;j++) for(let i=x0;i<x1;i++){
    const p=j*r.w+i, v=r.values[p];
    if(mask && !mask[p]) continue;
    const weight=mask?mask[p]:1;
    total+=weight;
    if(!Number.isFinite(v)) continue;
    min=Math.min(min,v); max=Math.max(max,v);
    n+=weight;
    const delta=v-mean;
    mean+=weight*delta/n; m2+=weight*delta*(v-mean);
    if(unique.size<=12) unique.add(v);
  }
  return {min,max,mean:n?mean:NaN,sd:Math.sqrt(m2/n),n,total,unique:unique.size<=12?[...unique].sort((a,b)=>a-b):null};
}
function classIndex(s,value) {
  for(let i=0;i<s.classes.length;i++){
    const end=s.classes[i].end;
    if(s.mode==='codes'?value===end:end===null||value<end)return i;
  }
  return -1;
}
function classLabel(s,i) {
  const {label,end}=s.classes[i];
  if(label)return label;
  const show=n=>n.toLocaleString('vi-VN',{maximumSignificantDigits:8});
  if(s.mode==='codes')return show(end);
  if(!i)return '< '+show(end);
  const start=show(s.classes[i-1].end);
  return end===null?'≥ '+start:start+' – < '+show(end);
}
function binsFor(r,box,s,mask=null,area=null){
  const stats=summarize(r,box,mask);
  if(!stats.n) return {stats,bins:[]};
  const codes=stats.unique, count=s.classes?.length||codes?.length||10;
  const step=(s.max-s.min)/count;
  const bins=Array.from({length:count},(_,i)=>{
    if(s.classes)return {name:classLabel(s,i),color:s.classes[i].color,n:0};
    const lo=s.min+i*step,hi=lo+step;
    const name=codes?fmt(codes[i],5):i===0?'< '+fmt(hi):i===count-1?'≥ '+fmt(lo):fmt(lo)+' – < '+fmt(hi);
    const color=ramp(s,codes?(codes[i]-s.min)/(s.max-s.min):(i+.5)/count);
    return {name,color:'rgb('+color.join(',')+')',n:0};
  });
  for(let j=box[1];j<box[3];j++) for(let i=box[0];i<box[2];i++){
    const k=j*r.w+i,v=r.values[k];
    if(!Number.isFinite(v)||(mask&&!mask[k])) continue;
    const bin=bins[s.classes?classIndex(s,v):codes?codes.indexOf(v):clamp(Math.floor((v-s.min)/step),0,count-1)];
    const weight=mask?mask[k]:1;
    bin.n+=weight;
    if(area?.ellipsoid)bin.m2=(bin.m2||0)+weight*area.ellipsoid(i,j);
  }
  return {stats,bins};
}
function rasterCanvas(r,s) {
  const {w,h,values:v}=r;
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(w,h),data=img.data;
  const lut=s.classes?s.classes.map(c=>rgb(c.color)):Array.from({length:1025},(_,i)=>ramp(s,i/1024));
  const range=s.max-s.min, mult=1024/range;
  const gradient=s.shade ? Math.min(w,h)*.17/range : 0;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const p=y*w+x, z=v[p];
    if(!Number.isFinite(z))continue;
    const c=lut[s.classes?classIndex(s,z):clamp(Math.round((z-s.min)*mult),0,1024)];
    let light=1;
    if(gradient) {
      const a=((v[p+(x<w-1?1:0)]-v[p-(x?1:0)])||0)*gradient;
      const b=((v[p+(y<h-1?w:0)]-v[p-(y?w:0)])||0)*gradient;
      const dot=(.52*a+.49*b+.70)/Math.sqrt(a*a+b*b+1);
      light=.71+.52*dot;
    }
    for(let k=0;k<3;k++)data[p*4+k]=c[k]*light+Math.max(0,light-1)*28;
    data[p*4+3]=255;
  }
  ctx.putImageData(img,0,0);
  return canvas;
}

// Convert RFC 7946 (longitude, latitude) into the raster's coordinate space.
function project([lon,lat],epsg) {
  if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>90)
    throw Error('Tọa độ GeoJSON phải là kinh độ, vĩ độ WGS 84.');
  return CRS.transform([lon,lat],4326,epsg);
}
// RFC 7946 defaults to WGS 84. Legacy CRS declarations must be explicit.
function jsonCRS(obj){
  if(!obj.crs)return 4326;
  const name=String(obj.crs.properties?.name||'');
  if(/(?:^|:)CRS84$/i.test(name))return 4326;
  const id=Number(name.match(/^(?:urn:ogc:def:crs:)?EPSG:(?:[^:]*:)?(\d+)$/i)?.[1]);
  if(!CRS.get(id))throw Error('Khai báo CRS GeoJSON không được hỗ trợ.');
  return id;
}
function parseGeoJSON(obj,epsg) {
  const src=jsonCRS(obj);
  function convert(p){
    if(src===4326)return project(p,epsg);
    if(!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1]))throw Error('Tọa độ GeoJSON không hợp lệ.');
    if(src===4756&&(Math.abs(p[0])>180||Math.abs(p[1])>90))throw Error('VN-2000 địa lý cần kinh vĩ độ.');
    return CRS.transform(p.slice(0,2),src,epsg);
  }
  const items=obj.type==='FeatureCollection'?obj.features:obj.type==='Feature'?[obj]:[{geometry:obj}];
  const features=[];
  for(const item of items){
    if(!item.geometry)continue;
    const {type,coordinates}=item.geometry;
    const name=String(item.properties?.name||item.properties?.ten||item.properties?.NAME||'').slice(0,80);
    const simple=type.replace(/^Multi/,'');
    const depth={Point:0,LineString:1,Polygon:2}[simple];
    if(depth===undefined)throw Error('Chỉ nhận điểm, đường và vùng GeoJSON.');
    const walk=(a,d)=>d?a.map(x=>walk(x,d-1)):convert(a);
    for(const part of type===simple?[coordinates]:coordinates)
      features.push({name,geometry:{type:simple,coordinates:walk(part,depth)}});
  }
  if(!features.length) throw Error('GeoJSON không có đối tượng.');
  return features;
}
function cellArea(r){
  return r.affine?Math.abs(r.affine[0]*r.affine[3]-r.affine[1]*r.affine[2]):r.dx*r.dy;
}
function pixelOf(r,[x,y]){
  if(!r.affine)return [(x-r.x)/r.dx,(r.y-y)/r.dy];
  const [b,c,e,f]=r.affine,det=b*f-c*e;
  return [((x-r.x)*f-(y-r.y)*c)/det,((y-r.y)*b-(x-r.x)*e)/det];
}
function world(r,[i,j]){
  if(!r.affine)return [r.x+i*r.dx,r.y-j*r.dy];
  const [b,c,e,f]=r.affine;
  return [r.x+i*b+j*c,r.y+i*e+j*f];
}
function gridMetric(r){
  return r.unit==='m'&&r.epsg!==3857&&r.epsg>0&&!r.blank;
}
// Even–odd scan conversion at cell centres, including holes and polygon unions.
function zoneMask(r,features) {
  const mask=new Uint8Array(r.w*r.h);
  for(const f of features){
    if(f.geometry.type!=='Polygon')continue;
    const rows=new Map();
    for(const ring of f.geometry.coordinates) {
      let prev=pixelOf(r,ring.at(-1));
      for(const point of ring) {
        const curr=pixelOf(r,point);
        const [[x0,y0],[x1,y1]]=prev[1]<curr[1]?[prev,curr]:[curr,prev];
        prev=curr;
        for(let j=Math.max(0,Math.ceil(y0-.5));j<Math.min(r.h,y1-.5);j++){
          if(!rows.has(j))rows.set(j,[]);
          rows.get(j).push(x0+(j+.5-y0)*(x1-x0)/(y1-y0));
        }
      }
    }
    for(const [j,hits] of rows) {
      hits.sort((a,b)=>a-b);
      for(let t=0;t+1<hits.length;t+=2){
        const a=clamp(Math.ceil(hits[t]-.5),0,r.w), b=clamp(Math.ceil(hits[t+1]-.5),0,r.w);
        mask.fill(1,j*r.w+a,j*r.w+b);
      }
    }
  }
  return mask;
}
