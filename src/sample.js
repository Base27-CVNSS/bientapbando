// A deterministic landscape for the editor. No survey measurements or external tiles.
function exampleRaster() {
  const w=1440, h=840, values=new Float64Array(w*h);
  let seed=12271;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const grid = Float32Array.from({length:65536},()=>rand()*2-1);
  const smooth=t=>t*t*(3-2*t);
  function noise(x,y) {
    const u=Math.floor(x),v=Math.floor(y),a=smooth(x-u),b=smooth(y-v);
    const i=u&255,j=(u+1)&255,k=(v&255)<<8,l=((v+1)&255)<<8;
    return (grid[k+i]*(1-a)+grid[k+j]*a)*(1-b)+(grid[l+i]*(1-a)+grid[l+j]*a)*b;
  }
  function warp(x,y) {
    return noise(x*5,y*5)*.043+noise(14*x,14*y)*.015+noise(x*32,y*32)*.006+
      noise(x*67,y*67)*.0024+noise(x*160,y*160)*.0009;
  }
  const river=t=>.34+t*.44+.06*Math.sin(t*6+.8)+.033*Math.sin(16*t+1.5)+.011*Math.sin(39*t)+
    noise(51*t,4)*.008+noise(145*t,4)*.003+noise(t*390,3)*.001;
  const geo=(x,y)=>[342000+48000*x,2480000-28000*y];
  const line=(name,points,width)=>({name,width,color:'#209fd2',geometry:{type:'LineString',coordinates:points}});
  const spring=(t,b)=>.14+.08*b+.09*Math.sin(9*t+b)+noise(t*30,b)*.02+noise(t*81,b)*.007;
  const arms=[.29,.63,.91].map((end,k)=>{
    const pts=[];
    const side=k===1?1:-1;
    for (let i=0;i<=400;i++) {
      const t=i/400,y=end-.22*t+(spring(t,k)-spring(0,k))*.46;
      const x=river(end)+side*(.275*t+.009*noise(50*t,1)*Math.min(1,5*t));
      pts.push([x,y]);
    }
    return pts;
  });
  const streams=[line('Suối Mường Hoa', Array.from({length:h+1},(_,j)=>geo(river(j/h),j/h)),3.8),
    ...arms.map((points,k)=>line('Nhánh '+(k+1),points.map(p=>geo(...p)),1.9))];
  // Euclidean distance to the channel keeps relief shading continuous across bends.
  const valley=new Float32Array(w*h).fill(1e10);
  for (let row=0;row<h;row++) {
    const centre=river(row/h)*w;
    for(let j=Math.max(0,row-175);j<Math.min(h,row+176);j++){
      const ds=(j-row)**2, d=valley.subarray(j*w,(j+1)*w);
      for(let i=Math.max(0,Math.floor(centre-175));i<Math.min(w,centre+176);i++){
        const dist=ds+(i-centre)**2;
        if(dist<d[i])d[i]=dist;
      }
    }
  }
  const channel=new Float32Array(w*h).fill(Infinity);
  for (const arm of arms) for(const [x,y] of arm) {
    const a=Math.floor(w*x),b=Math.floor(h*y);
    for(let j=Math.max(0,b-64);j<Math.min(h,b+64);j++)
      for(let i=Math.max(0,a-64);i<Math.min(w,a+64);i++){
        const d=(i-a)**2+(j-b)**2;
        if(d<channel[j*w+i]) channel[j*w+i]=d;
      }
  }
  const bell=(x,y)=>Math.exp(-x*x-y*y);
  let low=Infinity,high=-Infinity,peak=[0,0];
  for(let j=0;j<h;j++) {
    const y=j/h;
    for(let i=0;i<w;i++) {
      const x=i/w, idx=j*w+i;
      let u=x+warp(x,y*.6), v=y*.6+warp(x+3,y*.6);
      const ridge=u-.37*v;
      const range=1.25*bell((ridge-.12)/.165,(v-.28)/.45)+.84*bell((ridge-.685)/.13,(v-.26)/.32);
      let a=u*5.3,b=v*5.3,r=0,amp=1,weight=1;
      for(let level=0; level<9;level++) {
        const band=1-Math.abs(noise(a,b));
        const part=band*band*weight;
        r+=part*amp;
        weight=.25+.75*Math.min(1,part*2.1);
        amp*=.515;
        const t=1.63*a+1.23*b+15;
        b=1.63*b-1.23*a+8; a=t;
      }
      const distance=Math.min(1,Math.sqrt(valley[idx])/175);
      const spur=Math.min(1,Math.sqrt(channel[idx])/64);
      const z=(1-y)*.35+(range*.84+r*.54+.25+noise(u*7,v*7)*.2)*
        (1-(1-distance)**2)*(.63+.37*(1-(1-spur)**2));
      if(z>high){ high=z; peak=geo(x,y); }
      low=Math.min(low,z);
      values[idx]=z;
    }
  }
  for(let k=0;k<values.length;k++) values[k]=Math.round(400+2743*((values[k]-low)/(high-low))**1.35);
  const names=[['Sa Pa',.485,.315],['Cát Cát',.368,.415],['Ô Quy Hồ',.21,.137],['Lao Chải',.57,.525],
    ['Tả Van',.684,.705],['Bản Hồ',.785,.88],['Hầu Thào',.79,.45]];
  const places=names.map(([name,u,v],i)=>({name,main:i===0,geometry:{type:'Point',coordinates:geo(u,v)}}));
  places.push({name:'Fansipan',peak:true,geometry:{type:'Point',coordinates:peak}});
  return {w,h,values,x:342000,y:2480000,dx:48000/w,dy:28000/h,unit:'m',epsg:32648,
    method:'Uint16',nodata:null,demo:true,description:'Mô hình địa hình giả lập để thực hành. Vị trí địa danh chỉ mang tính minh họa.',
    places,streams};
}
