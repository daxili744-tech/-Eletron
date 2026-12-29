export interface Scan {
  x:Float64Array; times:Uint32Array; quality:Uint8Array;
  start:number; end:number; limit?:number; k:0|2|3;
}

// Deterministic 1-D Lloyd iterations. Ties between equally small groups are ambiguous.
export function detect({x,times,quality,start,end,limit,k}:Scan) {
  const ids:number[]=[];
  let low=Infinity, high=-Infinity, mean=0, sum=0;
  for(let i=0;i<x.length;i++){
    if(times[i]<start || times[i]>end || quality[i]===2) continue;
    ids.push(i);
    const delta=x[i]-mean;
    mean+=delta/ids.length;
    sum+=delta*(x[i]-mean);
    low=Math.min(low,x[i]); high=Math.max(high,x[i]);
  }
  if(!ids.length) return [];
  if(!k) {
    const radius=3*Math.sqrt(sum/ids.length);
    return ids.filter(i=>limit===undefined?Math.abs(x[i]-mean)>radius:x[i]>limit);
  }
  if(low===high || ids.length<k) return [];
  const centres=Array.from({length:k},(_,j)=>low+(high-low)*j/(k-1));
  const group=new Uint8Array(ids.length);
  const counts=new Uint32Array(k), sums=new Float64Array(k);
  for(let pass=0;pass<40;pass++){
    counts.fill(0); sums.fill(0);
    let changed=false;
    for(let p=0;p<ids.length;p++){
      const value=x[ids[p]];
      let nearest=0;
      for(let j=1;j<k;j++)
        if(Math.abs(value-centres[j])<Math.abs(value-centres[nearest])) nearest=j;
      if(group[p]!==nearest) changed=true;
      group[p]=nearest;
      counts[nearest]++;
      sums[nearest]+=value;
    }
    if(!changed) break;
    for(let j=0;j<k;j++) if(counts[j]) centres[j]=sums[j]/counts[j];
  }
  const sizes=[...counts].filter(Boolean).sort((a,b)=>a-b);
  if(sizes.length<2 || sizes[0]===sizes[1]) return [];
  const rare=counts.indexOf(sizes[0]);
  return ids.filter((_,p)=>group[p]===rare);
}
