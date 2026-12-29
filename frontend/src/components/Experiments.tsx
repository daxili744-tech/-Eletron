import {channels,Statistics} from "./Statistics";
import { memo, useMemo, useEffect, useState } from "react";
import {WaveView,useView,colors} from "./WaveView";
import {visiblePoints} from "../wave";
import { importExperiment, type Experiment } from "../../../shared/experiment";

type Row = { calibration?:number; limits?:Record<string,(number|null)[]>; id:number; name:string; state:string; start:string; duration:number };
export type Saved = { id:number; name:string; data:Experiment };
export function Experiments({ready,open,onLimits}: {onLimits:(limits?: (number|null)[])=>void;ready:boolean;open:(record:Saved|null)=>void}) {
  const api=window.bridgeDoctor!;
  const [rows,setRows]=useState<Row[]>([]);
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState("");
  const [edit,setEdit]=useState(0);
  const [name,setName]=useState("");
  const active=rows.find(row=>row.state==="记录中");
  useEffect(()=>onLimits(active?.limits?.CH1),[active,onLimits]);
  useEffect(()=>{
    let alive=true;
    const refresh=()=>api.records("list").then(data=>{if(alive)setRows(data)}).catch(e=>setNote(String(e)));
    void refresh();
    const timer=active ? setInterval(refresh,1000) : undefined;
    return ()=>{alive=false;clearInterval(timer)};
  },[active?.id,api]);
  async function run(action:string,row?:Row) {
    if (action==="delete" && !confirm("永久删除实验“"+row?.name+"”及其数据？")) return;
    setBusy(true);
    setNote("");
    try {
      const result=await api.records(action,row?.id,name);
      const updated:Row[]=await api.records("list");
      setRows(updated);
      if (action==="start" || action==="calibrate") {open(null);setShow(false)}
      if (action==="stop" && !result) setNote("未收到新样本，未生成记录。");
      if (action==="stop" || (action==="import" && result)) setShow(true);
      if (action==="export" && result) setNote("已导出到 "+result);
      if (action==="delete" || action==="rename") {open(null);setEdit(0)}
      if (action==="open" || (action==="stop" && result)) {
        const files=action==="open"?result:await api.records("open",result);
        const data=importExperiment(files.metaJson,files.dataCsv);
        open({id:row?.id ?? result,name:row?.name ?? updated.find(r=>r.id===result)!.name,data});
        setShow(false);
      }
    } catch(e) {setNote(String(e))}
    finally {setBusy(false)}
  }
  return <section className="experiments" aria-label="实验记录">
    <div className="record-tools">
      <strong>{active?"● 记录中 · "+Math.floor(active.duration/1000)+" 秒":"本机实验"}</strong>
      <button className="primary-button" disabled={busy||(!active&&!ready)}
        onClick={()=>run(active?"stop":"start")}>{active?"停止并问诊":"开始记录"}</button>
      {!active && <button disabled={busy||!ready} onClick={()=>run("calibrate")}>录制 10 秒健康基线</button>}
      {active?.calibration && <strong>{active.limits?"基线已完成 · 可操作模型":"请保持模型静止 · "+Math.max(0,Math.ceil((10000-active.duration)/1000))+" 秒"}</strong>}
      <button disabled={busy} onClick={()=>setShow(!show)}>{show?"收起列表":"历史记录"} · {rows.length}</button>
      <button disabled={busy||!!active} onClick={()=>run("import")}>导入实验</button>
      <small>{active?"断连或满一小时自动结束":ready?"可开始新实验":"连接设备后可记录，也可导入或回看实验"}</small>
    </div>
    {note && <p role="status">{note}</p>}
    {show && <div className="record-list">
      {!rows.length && <p>暂无历史记录。可导入含 meta.json 和 data.csv 的文件夹。</p>}
      {rows.map(row=><div className="record-tools" key={row.id}>
        <div style={{flex:1}}><strong>{row.name}</strong><br/>
          <small>{new Date(row.start).toLocaleString()} · {row.duration/1000} 秒 · {row.state}</small></div>
        {edit===row.id ? <>
          <input aria-label="实验名称" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
          <button disabled={busy||!name.trim()||!!active} onClick={()=>run("rename",row)}>保存</button>
          <button onClick={()=>setEdit(0)}>取消</button></> :
          <fieldset disabled={busy||!!active}>
            <button onClick={()=>run("open",row)}>开始问诊</button>
            <button onClick={()=>{setName(row.name);setEdit(row.id)}}>重命名</button>
            <button onClick={()=>run("export",row)}>导出</button>
            <button onClick={()=>run("delete",row)}>删除</button>
          </fieldset>}
      </div>)}
    </div>}
  </section>
}

export const SavedCharts=memo(function SavedCharts({data:initial,id}:{data:Experiment;id:number}) {
  const [data,setData]=useState(initial);
  const {range}=useView()!;
  const axes=useMemo(()=>channels(data),[data]);
  const [limits,setLimits]=useState<Record<string,number>>({});
  return <>
    <Statistics id={id} changed={(channel,quality)=>setData(prev=>{
      const series=new Map(prev.series);
      series.set(channel,{...series.get(channel)!,quality});
      return {...prev,series};
    })} axes={axes} limits={limits} adjust={(key,value)=>setLimits(prev=>{
      const next={...prev};
      if(value===undefined) delete next[key]; else next[key]=value;
      return next;
    })}/>
    <section className="charts-grid">{axes.map(({s,j,key,name,unit,step,base})=>{
      const points=visiblePoints(s.timestamps,s.values[j],range,step);
      const title=name+" ("+unit+")";
      return <article className="chart-card" key={key}>
        <h3>{title}</h3><small>{s.values[j].length} 个原始样本 · 时间（秒）</small>
        <WaveView label={title} range={range} traces={[{name:title,data:points,step,color:colors[j],limit:limits[key]??base?.limit}]}/>
      </article>
    })}</section>
  </>;
});
