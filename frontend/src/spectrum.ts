export type Input={x:Float64Array,t:Uint32Array,q:Uint8Array,a:number,b:number,rate:number};

// In-place radix-2 FFT, negative exponent.
function fft(r:Float64Array,z:Float64Array){
  const n=r.length;
  for(let i=1,j=0;i<n;i++){
    let bit=n>>1;
    while(j&bit){j^=bit;bit>>=1}
    j|=bit;
    if(i<j)[r[i],r[j]]=[r[j],r[i]];
  }
  for(let m=2;m<=n;m*=2){
    const c=Math.cos(2*Math.PI/m),s=-Math.sin(2*Math.PI/m);
    for(let i=0;i<n;i+=m){
      let u=1,v=0;
      for(let j=i;j<i+m/2;j++){
        const k=j+m/2,h=u*r[k]-v*z[k],l=u*z[k]+v*r[k];
        r[k]=r[j]-h; z[k]=z[j]-l; r[j]+=h; z[j]+=l;
        const next=u*c-v*s;v=v*c+u*s;u=next;
      }
    }
  }
}
export function peaks(y:Float64Array){
  const ids:number[]=[];
  for(let i=1;i<y.length;i++)
    if(y[i]>y[i-1] && (i===y.length-1||y[i]>y[i+1]))ids.push(i);
  return ids.sort((a,b)=>y[b]-y[a]).filter(i=>y[i]>y[ids[0]]*1e-10).slice(0,3);
}

export function analyze({x,t,q,a,b,rate}:Input){
  const dt=1000/rate;
  if(rate<3 || rate>1000)return null;
  function windows(n:number,clean:boolean){
    const starts:number[]=[];
    let len=0;
    for(let i=0;i<t.length && t[i]<b;i++){
      if(t[i]<a || (clean && q[i]===2)){len=0;continue}
      if(len && Math.abs(t[i]-t[i-1]-dt)>Math.min(.999,dt*.25))len=0;
      if(++len>=n && (len-n)%(n/2)===0)starts.push(i+1-n);
    }
    return starts;
  }
  function spectrum(n:number,starts:number[]){
    const r=new Float64Array(n),z=new Float64Array(n);
    const power=new Float64Array(n/2+1),amp=new Float64Array(power.length);
    const w=Float64Array.from(r,(_,i)=>.5-.5*Math.cos(2*Math.PI*i/n));
    const mid=(n-1)/2;
    for(const start of starts){
      let mean=0,slope=0;
      for(let j=0;j<n;j++){
        const value=x[start+j]-x[start];
        mean+=value;slope+=(j-mid)*value;
      }
      mean/=n;slope*=12/(n*(n*n-1));
      for(let j=0;j<n;j++)r[j]=(x[start+j]-x[start]-mean-slope*(j-mid))*w[j];
      z.fill(0);fft(r,z);
      for(let j=0;j<power.length;j++){
        const v=r[j]*r[j]+z[j]*z[j],factor=(j && j<n/2?2:1)/starts.length;
        power[j]+=factor*v/(rate*n*.375);
        amp[j]+=factor*Math.sqrt(v)/(n*.5);
      }
    }
    return {power,amp,count:starts.length};
  }
  let fallback=null;
  for(const n of [1024,512,256]){
    const raw=windows(n,false);
    if(raw.length<4)continue;
    const clean=windows(n,true);
    if(clean.length<4){fallback??={n,raw};continue}
    const original=spectrum(n,raw);
    return {n,original,clean:raw.every((v,i)=>clean[i]===v)&&raw.length===clean.length?original:spectrum(n,clean)};
  }
  return fallback?{n:fallback.n,original:spectrum(fallback.n,fallback.raw),clean:null}:null;
}

export function countSecond({x,t,q,a,b,rate}:Input){
  if(b-a<1000||rate<3||rate>1000)return null;
  const start=t.findIndex(v=>v>=a);
  if(start<0||t[start]-a>=1000/rate)return null;
  const values:number[]=[],marks:number[]=[];
  for(let i=start;i<t.length&&t[i]<a+1000;i++){
    if(q[i]===2 || (i>start&&Math.abs(t[i]-t[i-1]-1000/rate)>Math.min(.999,250/rate)))return null;
    values.push(x[i]);
  }
  if(values.length!==Math.round(rate))return null;
  for(let i=1;i<values.length-1;i++)
    if(values[i]>values[i-1]&&values[i]>=values[i+1])marks.push(i);
  return {values,marks};
}
