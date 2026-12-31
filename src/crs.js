/* Internal axes: longitude, latitude in degrees or Easting, Northing in metres.
   Krüger series on the WGS 84 ellipsoid. See docs/kiem-dinh.md. */
const CRS=(()=>{
  const rad=Math.PI/180,a=6378137,f=1/298.257223563,e2=f*(2-f),ecc=Math.sqrt(e2);
  const n=f/(2-f),A=a/(1+n)*(1+n*n/4+n**4/64+n**6/256);
  const series=rows=>rows.map((row,j)=>row.reduce((v,c,k)=>v+c*n**(1+j+k),0));
  const alpha=series([[1/2,-2/3,5/16,41/180,-127/288],[13/48,-3/5,557/1440,281/630],
    [61/240,-103/140,15061/26880],[49561/161280,-179/168],[34729/80640]]);
  const beta=series([[-1/2,2/3,-37/96,1/360,81/512],[-1/48,-1/15,437/1440,-46/105],
    [-17/480,37/840,209/4480],[-4397/161280,11/504],[-4583/161280]]);
  // Sexagesimal EPSG longitudes are converted to decimal degrees here.
  const local=[
    [5896,102,'Múi 481'],[9205,103,'Điện Biên, Lai Châu'],[9206,104,'Sơn La'],
    [9207,104.5,'Cà Mau, Kiên Giang'],[9208,104.75,'Lào Cai, An Giang, Nghệ An, Phú Thọ, Yên Bái'],
    [5897,105,'Múi 482 · Hà Nội, Cần Thơ, Đồng Tháp'],[9209,105.5,'Vĩnh Long, Trà Vinh, Tây Ninh, Sóc Trăng…'],
    [9210,105.75,'TP.HCM, Bến Tre, Long An, Tiền Giang…'],[9211,106,'Hòa Bình, Quảng Bình, Tuyên Quang'],
    [9212,106.25,'Bình Phước, Quảng Trị'],[9213,106.5,'Bắc Kạn, Thái Nguyên'],
    [9214,107,'Bắc Giang, Thừa Thiên Huế'],[9215,107.25,'Lạng Sơn'],[9216,107.5,'Kon Tum'],
    [5899,107.75,'Đà Nẵng, Đồng Nai, Quảng Ninh…'],[5898,108,'Múi 491 · Quảng Ngãi'],
    [9217,108.25,'Bình Định, Khánh Hòa, Ninh Thuận'],[9218,108.5,'Bình Thuận, Đắk Lắk, Gia Lai…']
  ];
  const dms=v=>Math.floor(v)+'°'+String(Math.round(60*(v%1))).padStart(2,'0')+'′Đ';
  const cache=new Map();
  function get(id){
    if(cache.has(id))return cache.get(id);
    if(!Number.isInteger(id))return null;
    const vn=[4756,3405,3406].includes(id)||local.some(row=>row[0]===id);
    const datum=vn?'VN-2000':'WGS 84',info={id,vn,datum,unit:'m',fn:0};
    if(id===4326||id===4756)Object.assign(info,{unit:'°',name:datum+' · Kinh vĩ độ'});
    else if(id===3857)info.name='WGS 84 · Web Mercator';
    else{
      const row=local.find(z=>z[0]===id);
      if(row)Object.assign(info,{cm:row[1],k0:.9999,name:datum+' / TM-3 '+dms(row[1]),region:row[2]});
      else{
        const zone=vn?id-3357:id%100;
        if(zone<1||zone>60||(!vn&&![326,327].includes(Math.floor(id/100))))return null;
        const south=!vn&&id>32700;
        Object.assign(info,{cm:zone*6-183,k0:.9996,fn:south?1e7:0,name:datum+' / UTM '+zone+(south?'S':'N')});
      }
    }
    cache.set(id,info);return info;
  }
  function correct(x,y,coef){
    let u=x,v=y;
    for(let j=1;j<=coef.length;j++){
      const dx=2*j*x,dy=2*j*y;
      u+=coef[j-1]*Math.sin(dx)*Math.cosh(dy);
      v+=coef[j-1]*Math.cos(dx)*Math.sinh(dy);
    }
    return [u,v];
  }
  function forward([lon,lat],def){
    if(def.unit==='°')return [lon,lat];
    const p=lat*rad;
    if(def.id===3857)return [lon*rad*a,a*Math.asinh(Math.tan(p))];
    const lam=(lon-def.cm)*rad;
    // Refuse distant zones rather than drawing a plausible but unusable map.
    if(Math.abs(lam)>rad*12||Math.abs(lat)>86)throw Error('Khu vực nằm quá xa múi chiếu đã chọn.');
    const t=Math.sinh(Math.asinh(Math.tan(p))-ecc*Math.atanh(ecc*Math.sin(p)));
    const u=Math.atan2(t,Math.cos(lam)),v=Math.asinh(Math.sin(lam)/Math.hypot(t,Math.cos(lam)));
    const [xi,eta]=correct(u,v,alpha);
    return [500000+def.k0*A*eta,def.fn+def.k0*A*xi];
  }
  function inverse([x,y],def){
    if(def.unit==='°')return [x,y];
    if(def.id===3857)return [x/a/rad,Math.atan(Math.sinh(y/a))/rad];
    const [xi,eta]=correct((y-def.fn)/(def.k0*A),(x-500000)/(def.k0*A),beta);
    const tau=Math.sin(xi)/Math.hypot(Math.sinh(eta),Math.cos(xi)),psi=Math.asinh(tau);
    let phi=Math.atan(tau);
    for(let i=0;i<6;i++)phi=Math.atan(Math.sinh(psi+ecc*Math.atanh(ecc*Math.sin(phi))));
    return [def.cm+Math.atan2(Math.sinh(eta),Math.cos(xi))/rad,phi/rad];
  }
  // EPSG:6960, Coordinate Frame rotation (9607), VN-2000 -> WGS 84.
  // Geography is 2D, so input ellipsoid height is taken as 0 and output height discarded.
  function datumShift([lon,lat],toWGS){
    const p=lat*rad,l=lon*rad,nu=a/Math.sqrt(1-e2*Math.sin(p)**2);
    let x=nu*Math.cos(p)*Math.cos(l),y=nu*Math.cos(p)*Math.sin(l),z=nu*(1-e2)*Math.sin(p);
    const tx=-191.90441429,ty=-39.30318279,tz=-111.45032835,k=1.000000252906278;
    const rx=-.00928836*rad/3600,ry=.01975479*rad/3600,rz=-.00427372*rad/3600;
    if(!toWGS){x=(x-tx)/k;y=(y-ty)/k;z=(z-tz)/k;}
    const sign=toWGS?1:-1;
    let X=x+sign*(rz*y-ry*z),Y=y+sign*(rx*z-rz*x),Z=z+sign*(ry*x-rx*y);
    if(toWGS){X=X*k+tx;Y=Y*k+ty;Z=Z*k+tz;}
    const d=Math.hypot(X,Y);
    let phi=Math.atan2(Z,d*(1-e2));
    for(let i=0;i<5;i++)phi=Math.atan2(Z+e2*a*Math.sin(phi)/Math.sqrt(1-e2*Math.sin(phi)**2),d);
    return [Math.atan2(Y,X)/rad,phi/rad];
  }
  function transform(pt,src,dst){
    if(src===dst)return pt;
    const from=get(src),to=get(dst);
    if(!from||!to)throw Error('Chưa hỗ trợ chuyển hệ tọa độ này. Cần mã EPSG hợp lệ.');
    let ll=inverse(pt,from);
    if(!ll.every(Number.isFinite)||Math.abs(ll[1])>90)throw Error('Tọa độ nguồn không hợp lệ.');
    if(from.vn!==to.vn)ll=datumShift(ll,from.vn);
    const result=forward(ll,to);
    if(!result.every(Number.isFinite))throw Error('Không thể đổi tọa độ tại vị trí này.');
    return result;
  }
  // Directional derivative of northing/easting along the ellipsoidal meridian.
  function factor(pt,def){
    if(!def?.k0)return null;
    const [lon,lat]=inverse(pt,def),h=1e-5;
    const M=a*(1-e2)/(1-e2*Math.sin(lat*rad)**2)**1.5;
    const l=forward([lon,lat-h],def),u=forward([lon,lat+h],def);
    return Math.hypot(u[0]-l[0],u[1]-l[1])/(2*h*rad*M);
  }
  // Surface integral between parallels per radian of longitude.
  function band(lat){
    const s=Math.sin(lat*rad);
    return a*a*(1-e2)/2*(s/(1-e2*s*s)+Math.atanh(ecc*s)/ecc);
  }
  return {get,local,dms,transform,forward,inverse,factor,band,rad};
})();
