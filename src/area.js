// Clip a ring against a pixel boundary in pixel space.
function halfPlane(points,k,bound,sign) {
  if(!points.length)return [];
  let p=points.at(-1);
  const output=[];
  for(const q of points){
    const from=sign*(p[k]-bound)>=0,to=sign*(q[k]-bound)>=0;
    if(from!==to){
      const t=(bound-p[k])/(q[k]-p[k]);
      output.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);
    }
    if(to)output.push(q);
    p=q;
  }
  return output;
}
function overlap(ring,i,j){
  const part=halfPlane(halfPlane(ring,0,i,1),0,i+1,-1);
  let twice=0,p=part.at(-1);
  for(const q of part){
    twice+=(p[0]-i)*(q[1]-j)-(q[0]-i)*(p[1]-j);p=q;
  }
  return Math.abs(twice)/2;
}
function fractionalMask(r,feature){
  if(feature.geometry.type!=='Polygon')throw Error('Cần một đa giác đơn để tính giao ô.');
  const rings=feature.geometry.coordinates.map(ring=>ring.map(p=>pixelOf(r,p)));
  const weights=new Float64Array(zoneMask(r,[feature]));
  // Only boundary cells can differ from the centre rule.
  const rows=new Map();
  for(const ring of rings){
    let prev=ring.at(-1);
    for(const point of ring){
      const [[x0,y0],[x1,y1]]=prev[1]<point[1]?[prev,point]:[point,prev];
      prev=point;
      for(let j=Math.max(0,Math.floor(y0));j<=Math.min(r.h-1,Math.floor(y1));j++){
        const u=y0===y1?x0:x0+(x1-x0)*Math.max(0,(j-y0)/(y1-y0));
        const v=y0===y1?x1:x0+(x1-x0)*Math.min(1,(j+1-y0)/(y1-y0));
        if(!rows.has(j))rows.set(j,new Set());
        const cols=rows.get(j);
        for(let i=Math.max(0,Math.floor(Math.min(u,v)));i<=Math.min(r.w-1,Math.floor(Math.max(u,v)));i++)cols.add(i);
      }
    }
  }
  for(const [j,cols] of rows){
    const strips=rings.map(ring=>halfPlane(halfPlane(ring,1,j,1),1,j+1,-1));
    for(const i of cols){
      let fraction=0;
      strips.forEach((ring,k)=>fraction+=(k?-1:1)*overlap(ring,i,j));
      weights[j*r.w+i]=fraction<1e-12?0:clamp(fraction,0,1);
    }
  }
  return weights;
}

// Return square metres per source cell. Display reprojection is deliberately excluded.
function areaModel(r,src) {
  const def=CRS.get(src),det=cellArea(r),plane=(def?.k0||(!def&&src&&r.unit==='m'))?det:null;
  if(!def||def.id===3857)return {plane,ellipsoid:null};
  if(def.unit==='°'&&!r.affine){
    const perRow=Float64Array.from({length:r.h},(_,j)=>{
      const y=r.y-j*r.dy;
      return CRS.rad*r.dx*Math.abs(CRS.band(y)-CRS.band(y-r.dy));
    });
    return {plane,ellipsoid:(i,j)=>perRow[j]};
  }
  // 2 km or smaller sample spacing; retain one value per cell for coarse grids.
  const metres=def.unit==='°'?111320:1;
  const sx=Math.max(1,Math.floor(2000/(metres*r.dx))),sy=Math.max(1,Math.floor(2000/(metres*r.dy)));
  const cache=new Map();
  function at(i,j){
    i=Math.min(r.w-1,i);j=Math.min(r.h-1,j);
    const key=j*r.w+i;
    if(cache.has(key))return cache.get(key);
    const p=world(r,[i+.5,j+.5]);
    const area=def.unit==='°'
      ?det*CRS.rad*(CRS.band(p[1]+.000005)-CRS.band(p[1]-.000005))/.00001
      :det/(CRS.factor(p,def)**2);
    if(cache.size>100000)cache.clear();
    cache.set(key,area);
    return area;
  }
  function ellipsoid(i,j){
    const x=Math.floor(i/sx)*sx,y=Math.floor(j/sy)*sy;
    const u=(i-x)/(Math.min(sx,r.w-1-x)||1),v=(j-y)/(Math.min(sy,r.h-1-y)||1);
    const top=at(x,y)*(1-u)+(u?at(x+sx,y)*u:0);
    if(!v)return top;
    return top*(1-v)+(at(x,y+sy)*(1-u)+(u?at(x+sx,y+sy)*u:0))*v;
  }
  return {plane,ellipsoid};
}
function framePolygon(r,L){
  const ring=[];
  const corners=[[L.x,L.y],[L.x+L.w,L.y],[L.x+L.w,L.y+L.h],[L.x,L.y+L.h]];
  for(let k=0;k<4;k++){
    const a=corners[k],b=corners[(k+1)%4];
    for(let step=0;step<40;step++){
      const p=a.map((v,i)=>v+(b[i]-v)*step/40);
      ring.push(CRS.transform(gridAt(L,p),L.dst,L.src));
    }
  }
  ring.push(ring[0]);
  return {geometry:{type:'Polygon',coordinates:[ring]}};
}
