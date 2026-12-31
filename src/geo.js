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
    total++;
    if(!Number.isFinite(v)) continue;
    min=Math.min(min,v); max=Math.max(max,v);
    n++;
    const delta=v-mean;
    mean+=delta/n; m2+=delta*(v-mean);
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
function binsFor(r,box,s,mask=null){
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
    bins[s.classes?classIndex(s,v):codes?codes.indexOf(v):clamp(Math.floor((v-s.min)/step),0,count-1)].n++;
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
  if(epsg===4326)return [lon,lat];
  const rad=Math.PI/180, a=6378137;
  if(epsg===3857)return [lon*rad*a, a*Math.log(Math.tan(Math.PI/4+clamp(lat,-85.051129,85.051129)*rad/2))];
  const zone=epsg%100, base=Math.floor(epsg/100);
  if(![326,327].includes(base)||zone<1||zone>60)
    throw Error('Ghép GeoJSON hỗ trợ WGS 84, Web Mercator và UTM WGS 84.');
  const phi=lat*rad, d=(lon-(zone*6-183))*rad;
  if(Math.abs(d)>12*rad || lat < -80 || lat >84) throw Error('GeoJSON nằm ngoài vùng chiếu UTM hiện tại.');
  const e=0.00669437999014, ep=e/(1-e), k=.9996;
  const N=a/Math.sqrt(1-e*Math.sin(phi)**2), T=Math.tan(phi)**2, C=ep*Math.cos(phi)**2, A=d*Math.cos(phi);
  const M=a*((1-e/4-3*e**2/64-5*e**3/256)*phi-(3*e/8+3*e**2/32+45*e**3/1024)*Math.sin(2*phi)
    +(15*e**2/256+45*e**3/1024)*Math.sin(4*phi)-(35*e**3/3072)*Math.sin(6*phi));
  return [500000+k*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120),
    (base===327?1e7:0)+k*(M+N*Math.tan(phi)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+
      (61-58*T+T*T+600*C-330*ep)*A**6/720))];
}
function parseGeoJSON(obj,epsg) {
  const items=obj.type==='FeatureCollection'?obj.features:obj.type==='Feature'?[obj]:[{geometry:obj}];
  const features=[];
  for(const item of items){
    if(!item.geometry)continue;
    const {type,coordinates}=item.geometry;
    const name=String(item.properties?.name||item.properties?.ten||item.properties?.NAME||'').slice(0,80);
    const simple=type.replace(/^Multi/,'');
    const depth={Point:0,LineString:1,Polygon:2}[simple];
    if(depth===undefined)throw Error('Chỉ nhận điểm, đường và vùng GeoJSON.');
    const walk=(a,d)=>d?a.map(x=>walk(x,d-1)):project(a,epsg);
    for(const part of type===simple?[coordinates]:coordinates)
      features.push({name,geometry:{type:simple,coordinates:walk(part,depth)}});
  }
  if(!features.length) throw Error('GeoJSON không có đối tượng.');
  return features;
}
function pixelOf(r,[x,y]){return [(x-r.x)/r.dx,(r.y-y)/r.dy];}
function world(r,[i,j]){return [r.x+i*r.dx,r.y-j*r.dy];}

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
