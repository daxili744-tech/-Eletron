import type {Series} from "./experiment.ts";

export function describe(s:Series, axis:number, start:number, end:number, limit?:number) {
  const x=s.values[axis], t=s.timestamps;
  let n=0, mean=0, min=Infinity, max=-Infinity, over=0;
  const count=Math.max(1,Math.ceil((end-start)/600000));
  const tenSum=new Float64Array(count), tenCount=new Uint32Array(count);
  let first=0;
  while(first<t.length && t[first]<start) first++;
  let last=first;
  for(;last<t.length && t[last]<=end;last++) {
    if(s.quality[last]===2) continue;
    const v=x[last];
    mean+=(v-mean)/++n;
    min=Math.min(min,v);
    max=Math.max(max,v);
    if(limit!==undefined && v>limit) over++;
    const bucket=Math.min(count-1,Math.floor((t[last]-start)/600000));
    tenSum[bucket]+=v;
    tenCount[bucket]++;
  }
  if (!n) return null;
  const span=max-min;
  const bins=Array<number>(span ? Math.min(16,Math.ceil(Math.sqrt(n))) : 1).fill(0);
  let m2=0,m3=0,m4=0;
  for(let i=first;i<last;i++){
    if(s.quality[i]===2) continue;
    const d=x[i]-mean, square=d*d;
    m2+=square;
    m3+=square*d;
    m4+=square*square;
    bins[span ? Math.min(bins.length-1,Math.floor((x[i]-min)/span*bins.length)) : 0]++;
  }
  const variance=m2/n, sd=Math.sqrt(variance);
  return {n,mean,min,max,span,sd,rms:Math.sqrt(mean*mean+variance),
    skew:sd ? m3/n/(variance*sd) : null,kurt:sd ? m4/n/(variance*variance) : null,
    bins,over,ten:Array.from(tenSum,(sum,i)=>tenCount[i]?sum/tenCount[i]:null),
    // The data contract limits one experiment to one hour.
    hour:[mean]};
}

export function baseline(s:Series,axis:number) {
  const stats=describe(s,axis,0,9999);
  if(!stats || stats.n<2) return null;
  const {mean,sd}=stats;
  return {mean,sd,limit:mean+3*sd};
}
