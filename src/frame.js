const scaleChoices=[10000,25000,50000,100000,250000];
const steps=[100,200,500,1000,2000,5000,10000,20000,50000];
const sourceId=(m,r)=>r.epsg||m.sourceCRS||0;
function frameFor(m,r) {
  const [a,b,c,d]=m.box,src=sourceId(m,r),dst=m.target||src;
  const from=CRS.get(src),def=CRS.get(dst);
  if(src!==dst&&(!def||!from))throw Error('Chưa biết hệ tọa độ nguồn. Không thể chuyển hệ.');
  const unit=def?.unit||r.unit;
  let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity;
  const projectCell=cell=>CRS.transform(world(r,cell),src,dst);
  const add=pt=>{
    const [x,y]=projectCell(pt);
    west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);
  };
  const count=src===dst?1:48;
  for(let k=0;k<=count;k++){
    const i=a+(c-a)*k/count,j=b+(d-b)*k/count;
    add([i,b]);add([i,d]);add([a,j]);add([c,j]);
  }
  if(![west,east,south,north].every(Number.isFinite)||east<=west||north<=south)throw Error('Khung tọa độ không hợp lệ.');
  const cx=(west+east)/2,cy=(south+north)/2,notice=[];
  if(def){
    const [lon,lat]=CRS.inverse([cx,cy],def);
    if((from?.vn||def.vn)&&(lon<101.8||lon>110||lat<8||lat>24)){
      if(src!==dst||m.sourceCRS)throw Error('Tâm khung ngoài phạm vi VN-2000 trên đất liền. Kiểm tra lại hệ nguồn.');
      notice.push('Tâm khung ngoài phạm vi VN-2000 trên đất liền.');
    }
    if(def.cm!=null){
      const half=def.k0===.9999?1.5:3;
      if(Math.abs(lon-def.cm)>half || (def.fn?lat>0:lat<0))notice.push('Tâm khung ngoài múi danh nghĩa. Kiểm tra kinh tuyến trục và bán cầu.');
      if(!Number.isFinite(lon+lat)||Math.abs(lon-def.cm)>11.9 ||Math.abs(lat)>85.9)
        throw Error('Tọa độ không phù hợp múi chiếu đã chọn.');
    }
  }
  return {src,dst,unit,def,west,east,south,north,cx,cy,notice,metric:unit==='m'&&dst!==3857&&dst>0,
    warped:src!==dst||!!r.affine};
}
function mapPosition(L,r,point){
  const [x,y]=CRS.transform(point,L.src,L.dst);
  return [L.x+(x-L.west)*L.w/(L.east-L.west),L.y+(L.north-y)*L.h/(L.north-L.south)];
}
function gridAt(L,[x,y]){
  return [L.west+(x-L.x)/L.w*(L.east-L.west),L.north-(y-L.y)/L.h*(L.north-L.south)];
}
function cellAt(L,r,p){
  return pixelOf(r,CRS.transform(gridAt(L,p),L.dst,L.src));
}
function cropBox(L,r,p,q){
  const cs=[[p[0],p[1]],[p[0],q[1]],[q[0],q[1]],[q[0],p[1]]].map(t=>cellAt(L,r,t));
  const xs=cs.map(t=>t[0]),ys=cs.map(t=>t[1]);
  const box=[Math.max(L.a,Math.floor(Math.min(...xs))),Math.max(L.b,Math.floor(Math.min(...ys))),
    Math.min(L.c,Math.ceil(Math.max(...xs))),Math.min(L.d,Math.ceil(Math.max(...ys)))];
  return box[0]<box[2]&&box[1]<box[3]?box:null;
}
function barFor(L,m){
  if(!L.scale)return null;
  const units=(L.east-L.west)/L.w;
  const maxLen=Math.min(222,L.w);
  const power=10**Math.floor(Math.log10(maxLen*units));
  const auto=([5,2,1].find(t=>t*power<=maxLen*units)||1)*power;
  const dist=m.barLength||auto;
  const length=dist/units;
  return {dist,length,mm:1000*dist/L.scale,px:dist*300/(L.scale*.0254),fits:length<=250&&length>=18};
}

// Inverse-map print pixels in small tiles. Interpolate the coordinate transform,
// never the numeric data. Categorical colours use nearest neighbour.
const warpCache=new WeakMap();
function warpCanvas(pixels,r,m,L,ratio){
  const W=Math.max(1,Math.ceil(L.w*ratio)),H=Math.max(1,Math.ceil(L.h*ratio));
  const key=[W,H,L.src,L.dst,L.west,L.north,L.east,L.south,...m.box].join('/');
  const prior=warpCache.get(pixels);
  if(prior?.key===key)return prior.canvas;
  const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(W,H);
  const data=new Uint32Array(image.data.buffer);
  const bytes=pixels.getContext('2d').getImageData(0,0,r.w,r.h).data;
  const rgba=new Uint32Array(bytes.buffer);
  const lookup=(i,j)=>cellAt(L,r,[L.x+i*L.w/W,L.y+j*L.h/H]);
  function tile(x,y,x1,y1){
    const p=lookup(x,y),q=lookup(x1,y),s=lookup(x,y1),t=lookup(x1,y1);
    const w=x1-x,h=y1-y;
    if((w>2||h>2)&&L.src!==L.dst){
      const mid=lookup(x+w/2,y+h/2);
      const error=Math.max(...mid.map((z,i)=>Math.abs(z-(p[i]+q[i]+s[i]+t[i])/4)));
      if(error>.02){
        const u=x+(w>>1),v=y+(h>>1);
        if(w<=2){tile(x,y,x1,v);tile(x,v,x1,y1);}
        else if(h<=2){tile(x,y,u,y1);tile(u,y,x1,y1);}
        else {tile(x,y,u,v);tile(u,y,x1,v);tile(x,v,u,y1);tile(u,v,x1,y1);}
        return;
      }
    }
    for(let j=y;j<y1;j++){
      const f=(j-y+.5)/h;
      const u0=p[0]+(s[0]-p[0])*f,v0=p[1]+(s[1]-p[1])*f;
      const du=(q[0]+(t[0]-q[0])*f-u0)/w,dv=(q[1]+(t[1]-q[1])*f-v0)/w;
      for(let i=x;i<x1;i++){
        const u=Math.floor(u0+(i-x+.5)*du),v=Math.floor(v0+(i-x+.5)*dv);
        if(u>=L.a&&u<L.c&&v>=L.b&&v<L.d)data[j*W+i]=rgba[v*r.w+u];
      }
    }
  }
  for(let j=0;j<H;j+=48)for(let i=0;i<W;i+=48)tile(i,j,Math.min(W,i+48),Math.min(H,j+48));
  ctx.putImageData(image,0,0);
  warpCache.set(pixels,{key,canvas});return canvas;
}
