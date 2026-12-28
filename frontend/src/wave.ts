export type RangeMs = [number, number];
export type Point = [number, number | null];

export function clampWindow(start:number, width:number, duration:number):RangeMs {
  const span=Math.min(duration, Math.max(1, Math.round(width)));
  const left=Math.min(duration-span,Math.max(0,Math.round(start)));
  return [left,left+span];
}

function bound(times:Uint32Array, target:number) {
  let lo=0, hi=times.length;
  while(lo<hi) {
    const mid=(lo+hi)>>>1;
    if(times[mid]<target) lo=mid+1;
    else hi=mid;
  }
  return lo;
}

// Largest triangle three buckets, directly on the visible typed-array slice.
export function visiblePoints(times:Uint32Array, values:Float64Array, [start,end]:RangeMs,
  step=false, limit=4000):Point[] {
  const first=bound(times,start), stop=bound(times,end+1);
  const points:Point[]=[];
  if(step && first>0 && times[first]!==start) points.push([start,values[first-1]]);
  const add=(i:number)=>points.push([times[i],values[i]]);
  const count=stop-first, budget=limit-Number(step)*2;
  if(count<=budget) {
    for(let i=first;i<stop;i++) add(i);
  } else {
    const size=(count-2)/(budget-2);
    const edge=(b:number)=>Math.min(stop,first+1+Math.floor(b*size));
    let a=first;
    add(a);
    for(let b=0;b<budget-2;b++) {
      const left=edge(b), right=edge(b+1), next=edge(b+2);
      let x=0,y=0;
      for(let i=right;i<next;i++){ x+=times[i]; y+=values[i]; }
      x=x/(next-right)-times[a];
      y=y/(next-right)-values[a];
      let best=left, area=-1;
      for(let i=left;i<right;i++){
        const triangle=Math.abs(x*(values[i]-values[a])-y*(times[i]-times[a]));
        if(triangle>area){area=triangle;best=i;}
      }
      add(best);
      a=best;
    }
    add(stop-1);
  }
  if(step && stop && times[stop-1]<end) points.push([end,values[stop-1]]);
  return points;
}
