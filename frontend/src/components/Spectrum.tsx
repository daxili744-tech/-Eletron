import {useEffect,useState} from "react";
import {peaks,type analyze,type countSecond} from "../spectrum";
import type {Axis} from "./Statistics";

type Output={result:ReturnType<typeof analyze>;second:ReturnType<typeof countSecond>};
const fmt=(n:number)=>String(+n.toPrecision(5));
const pink="#b42368",green="#007269";
export function Spectrum({axis,a,b}:{axis:Axis;a:number;b:number}){
  const {rate,s,j,name,unit}=axis;
  const [output,set]=useState<Output>();
  const [error,fail]=useState(false);
  const [db,mode]=useState(true);
  const [zoom,focus]=useState<number[]>();
  const [cursor,point]=useState<number>();
  useEffect(()=>{
    set(undefined);fail(false);focus(undefined);point(undefined);
    if(!rate)return;
    const worker=new Worker(new URL("../spectrum.worker.ts",import.meta.url),{type:"module"});
    worker.onmessage=e=>set(e.data);
    worker.onerror=()=>fail(true);
    worker.postMessage({rate,x:s.values[j],q:s.quality,t:s.timestamps,a,b});
    return ()=>worker.terminate();
  },[s,rate,j,a,b]);
  if(!rate)return <p>请切换到加速度通道查看频谱。</p>;
  const {result,second}=output??{};
  function chart(){
    if(!result)return <p>连续样本不足。请扩大时段，至少需要 4 段连续数据（无缺口时共 640 点）。</p>;
    const {n,original,clean}=result,df=rate!/n;
    const [left,right]=zoom??[0,n/2];
    const label=db?"dB（参考 1 "+unit+"²/Hz）":unit;
    const lines=[original,clean].map((data,i)=>{
      if(!data)return null;
      const y=db?data.power:data.amp;
      return {title:i?"排除后":"原始",color:i?green:pink,count:data.count,
        ids:peaks(y),v:Array.from(y,x=>db?10*Math.log10(Math.max(1e-16,x)):x)};
    });
    const all=lines.flatMap(l=>l?l.v.slice(left,right+1):[]);
    const high=Math.max(...all),low=db?Math.min(...all):0;
    const X=(i:number)=>80+(i-left)*880/(right-left);
    const Y=(y:number)=>240-214*(y-low)/(high-low||1);
    return <>
      <div className="record-tools">
        <button aria-pressed={db} onClick={()=>mode(true)}>Welch 功率谱</button>
        <button aria-pressed={!db} onClick={()=>mode(false)}>FFT 平均幅值</button>
        <button disabled={!zoom} onClick={()=>{focus(undefined);point(undefined)}}>全频段</button>
        <small>{n} 点 Hann 窗 · 重叠 50% · 频率间隔 {fmt(df)} Hz</small>
      </div>
      <p>{label}　点击曲线局部放大，悬停读取数值。{db?"显示下限 −160 dB。":""}</p>
      <svg viewBox="0 0 1000 282" style={{width:"100%",cursor:"zoom-in",background:"#fff"}} aria-label="频谱对比"
        onPointerMove={e=>{
          const box=e.currentTarget.getBoundingClientRect();
          point(Math.round(left+Math.max(0,Math.min(1,((e.clientX-box.left)*1000/box.width-80)/880))*(right-left)));
        }}
        onPointerLeave={()=>point(undefined)}
        onClick={()=>{
          if(cursor===undefined||right-left<=8)return;
          const radius=Math.max(4,Math.round((right-left)/6));
          focus([Math.max(0,cursor-radius),Math.min(n/2,cursor+radius)]);point(undefined);
        }}>
        {[0,1,2,3,4].map(i=><g key={i} fill="#534657" fontSize="15">
          <path d={`M80 ${240-i*53.5}h880`} stroke="#eee6eb"/>
          <text x="74" y={245-i*53.5} textAnchor="end">{+(low+i*(high-low)/4).toPrecision(3)}</text>
          <text x={80+i*220} y="267" textAnchor="middle">{fmt((left+i*(right-left)/4)*df)} Hz</text>
        </g>)}
        {lines.map((l,i)=>l&&<g key={i} fill={l.color}>
          <polyline stroke={l.color} strokeWidth={i?2:4} opacity={i?1:.55} fill="none"
            points={l.v.slice(left,right+1).map((v,k)=>X(k+left)+","+Y(v)).join(" ")}/>
          {l.ids.filter(k=>k>=left&&k<=right).map(k=><circle key={k} cx={X(k)} cy={Y(l.v[k])} r={i?4:6}/>)}
        </g>)}
        {cursor!==undefined&&<path d={`M${X(cursor)} 20v220`} stroke="#222" strokeDasharray="4 3"/>}
      </svg>
      {lines.map((l,i)=>l?<p key={i} style={{color:l.color}}>
        <strong>{l.title} · {l.count} 段　{l.ids.length?"主频 "+fmt(l.ids[0]*df)+" Hz":"无明显峰"}</strong>
        {l.ids.slice(1).map(k=>"　"+fmt(k*df)+" Hz")}
        {cursor!==undefined&&"　｜　"+fmt(cursor*df)+" Hz　"+fmt(l.v[cursor])+" "+label}
      </p>:<p key={i}>排除后不足四段，仅显示原始频谱。</p>)}
    </>;
  }
  const v=second?.values??[],lo=Math.min(...v),hi=Math.max(...v);
  const pos=(i:number)=>i*990/(v.length-1)+5+","+(95-85*(v[i]-lo)/(hi-lo||1));
  return <section className="stats-panel spectrum">
    <h3>{name} · 记录采样率 {rate} Hz</h3>
    {error?<p>计算失败，请重新打开频域分析。</p>:!output?<p>正在计算频谱…</p>:<>
      {chart()}
      {second?<details><summary>时段首秒 · 局部峰 {second.marks.length} 个（含噪声峰）</summary>
        <svg viewBox="0 0 1000 104" width="100%" aria-label="首秒波形">
          <polyline fill="none" stroke={green} strokeWidth="2" points={v.map((_,i)=>pos(i)).join(" ")}/>
          {second.marks.map(i=><circle key={i} transform={"translate("+pos(i)+")"} r="4" fill={pink}/>)}
        </svg></details>:<small>首秒不完整或含排除点，无法数峰。</small>}
    </>}
  </section>;
}
