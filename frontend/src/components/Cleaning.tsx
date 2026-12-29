import {useEffect,useRef,useState} from "react";
import type {Axis} from "./Statistics";
import {useView} from "./WaveView";

type Props={id:number;axis:Axis;limit?:number; changed:(flags:Uint8Array)=>void};
export function Cleaning({id,axis,limit,changed}:Props){
  const {range:[a,b]}=useView()!;
  const {s,j,key,name,unit}=axis;
  const values=s.values[j], times=s.timestamps;
  const [selected,select]=useState<Set<number>>(new Set());
  const [status,note]=useState("");
  const [busy,setBusy]=useState(false);
  const [method,setMethod]=useState<0|2|3>(0);
  const worker=useRef<Worker|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const start=useRef<number|null>(null);
  const box=useRef<HTMLDivElement>(null);
  const channel=key.split(":")[0];
  useEffect(()=>()=>worker.current?.terminate(),[]);
  const suspects:number[]=[];
  let excluded=0,lo=Infinity,hi=-Infinity;
  for(let i=0;i<times.length;i++){
    if(times[i]<a||times[i]>b) continue;
    lo=Math.min(lo,values[i]); hi=Math.max(hi,values[i]);
    if(s.quality[i]===1) suspects.push(i);
    if(s.quality[i]===2) excluded++;
  }
  const pos=(i:number)=>[(times[i]-a)/(b-a)*1000,hi===lo?80:12+(hi-values[i])/(hi-lo)*136];
  useEffect(()=>{
    const ctx=canvas.current!.getContext("2d")!;
    ctx.clearRect(0,0,1000,340);
    ctx.lineWidth=1.4;
    for(const offset of [0,180]){
      ctx.beginPath();ctx.strokeStyle=offset?"#147e76":"#785c83";
      let pen=false;
      for(let i=0;i<times.length;i++){
        if(times[i]<a||times[i]>b) continue;
        if(offset && s.quality[i]===2){pen=false;continue}
        const [x,y]=pos(i);
        if(pen)ctx.lineTo(x,y+offset);
        else {ctx.moveTo(x,y+offset);ctx.lineTo(x+0.5,y+offset)}
        pen=true;
      }
      ctx.stroke();
    }
    for(let i=0;i<times.length;i++){
      if(times[i]<a||times[i]>b||(!selected.has(i)&&!s.quality[i]))continue;
      const [x,y]=pos(i);
      ctx.fillStyle=selected.has(i)?"#c52878":s.quality[i]===1?"#dc7400":"#888";
      ctx.fillRect(x-2.5,y-3,5,6);
    }
  },[s,j,a,b,selected]);
  async function save(flag:0|1|2|"undo",indices=Uint32Array.from(selected)){
    setBusy(true);
    try{
      const flags=await window.bridgeDoctor!.records("quality",id,{channel,flag,indices});
      changed(new Uint8Array(flags));
      select(new Set());
      note(flag==="undo"?"已撤销此通道上一步操作":flag===1?"已标记疑似点，请复核后再排除":"已保存，统计已更新");
    }catch(e){note(String(e))}
    finally{setBusy(false)}
  }
  function scan(){
    setBusy(true);
    note("正在分析…");
    const w=new Worker(new URL("../clean.worker.ts",import.meta.url),{type:"module"});
    worker.current=w;
    w.onmessage=({data})=>{
      w.terminate();
      if(data.length) void save(1,data);
      else {note("没有发现新的疑似点");setBusy(false)}
    };
    w.onerror=()=>{w.terminate();note("识别失败，请重试");setBusy(false)};
    w.postMessage({x:values,times,quality:s.quality,start:a,end:b,limit,k:method});
  }
  return <section className="stats-panel cleaning">
    <div className="record-tools">
      <h3>异常复核 · {name} ({unit})</h3>
      <select aria-label="识别方法" value={method} disabled={busy} onChange={e=>setMethod(Number(e.target.value) as 0|2|3)}>
        <option value="0">{limit===undefined?"阈值法 · 均值 ± 3σ":"阈值法 · 超过上限"}</option>
        <option value="2">K-means · 2 类</option><option value="3">K-means · 3 类</option>
      </select>
      <button disabled={busy||!isFinite(lo)} onClick={scan}>识别疑似点</button>
    </div>
    <p>点击上图的样本，或横向框选一段时间。再次点击可取消选择。{s.values.length>1?"本通道同一行的所有分量将同时处理。":""}</p>
    <div className="clean-plot">
      <canvas width={1000} height={340} ref={canvas} aria-label="原始波形与排除后波形"
        onPointerDown={e=>{
          if(busy||e.button!==0||e.nativeEvent.offsetY>160) return;
          start.current=e.nativeEvent.offsetX;
          if(e.isTrusted)e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          if(start.current===null)return;
          const x=e.nativeEvent.offsetX;
          box.current!.style.left=Math.min(x,start.current)+"px";
          box.current!.style.width=Math.abs(x-start.current)+"px";
        }}
        onPointerCancel={()=>{start.current=null;box.current!.style.width="0"}}
        onPointerUp={e=>{
          if(start.current===null)return;
          const x=start.current,end=e.nativeEvent.offsetX,width=e.currentTarget.clientWidth;
          start.current=null;box.current!.style.width="0";
          const next=new Set(selected);
          let closest=-1,best=15;
          for(let i=0;i<times.length;i++){
            if(times[i]<a||times[i]>b)continue;
            const [px,y]=pos(i),screen=px*width/1000;
            if(Math.abs(end-x)>4){
              if(screen>=Math.min(x,end)&&screen<=Math.max(x,end))next.add(i);
            }else{
              const d=Math.hypot(screen-end,y-e.nativeEvent.offsetY);
              if(d<best){closest=i;best=d}
            }
          }
          if(closest>=0){if(next.has(closest))next.delete(closest);else next.add(closest)}
          select(next);note("");
        }}/>
      <div ref={box}/><span>原始波形</span><span>排除后</span>
    </div>
    <div className="time-hints"><span>{a/1000} 秒</span>
      {isFinite(lo)?lo.toPrecision(4)+" ～ "+hi.toPrecision(4)+" "+unit:"无样本"}<span>{b/1000} 秒</span></div>
    <p>橙色疑似 {suspects.length}　灰色已排除 {excluded}　粉色已选 {selected.size}</p>
    <fieldset className="record-tools" disabled={busy}>
      <button disabled={!suspects.length} onClick={()=>select(new Set(suspects))}>选择疑似点</button>
      <button disabled={!selected.size} onClick={()=>select(new Set())}>清空选择</button>
      <button disabled={!selected.size} className="primary-button" onClick={()=>save(2)}>确认排除</button>
      <button disabled={!selected.size} onClick={()=>save(0)}>标为正常</button>
      <button onClick={()=>save("undo")}>撤销本通道上一步</button>
    </fieldset>
    <p role="status">{status}</p>
  </section>
}
