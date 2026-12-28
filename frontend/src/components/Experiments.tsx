import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { importExperiment, type Experiment } from "../../../shared/experiment";

type Row = { id:number; name:string; state:string; start:string; duration:number };
export type Saved = { name:string; data:Experiment };
export function Experiments({ready,open}: {ready:boolean;open:(record:Saved|null)=>void}) {
  const api=window.bridgeDoctor!;
  const [rows,setRows]=useState<Row[]>([]);
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState("");
  const [edit,setEdit]=useState(0);
  const [name,setName]=useState("");
  const active=rows.find(row=>row.state==="记录中");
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
      if (action==="start") {open(null);setShow(false)}
      if (action==="stop" && !result) setNote("未收到新样本，未生成记录。");
      if (action==="stop" || (action==="import" && result)) setShow(true);
      if (action==="export" && result) setNote("已导出到 "+result);
      if (action==="delete" || action==="rename") {open(null);setEdit(0)}
      if (action==="open" || (action==="stop" && result)) {
        const files=action==="open"?result:await api.records("open",result);
        const data=importExperiment(files.metaJson,files.dataCsv);
        open({name:row?.name ?? updated.find(r=>r.id===result)!.name,data});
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

const labels={acceleration:["X 轴","Y 轴","Z 轴"],temperature_humidity:["温度","湿度"],tilt:["倾斜报警"],displacement:["相对位移"]};
export function SavedCharts({data}:{data:Experiment}) {
  return <section className="charts-grid">{data.meta.channels.flatMap(c=>{
    const s=data.series.get(c.channel_id)!;
    return s.values.map((values,j)=>{
      const points=[];
      const step=Math.max(1,Math.ceil(values.length/2000));
      for(let i=0;i<values.length;i+=step) {
        let lo=i,hi=i;
        for(let k=i+1;k<Math.min(i+step,values.length);k++){
          if(values[k]<values[lo])lo=k;
          if(values[k]>values[hi])hi=k;
        }
        for(const k of lo===hi?[lo]:[Math.min(lo,hi),Math.max(lo,hi)])
          points.push({t:s.timestamps[k]/1000,v:values[k]});
      }
      const title=labels[c.sensor_type][j]+" ("+c.units[j]+")";
      return <article className="chart-card" key={c.channel_id+j}>
        <h3>{c.channel_id} · {title}</h3><small>{values.length} 个原始样本 · 时间（秒）</small>
        {points.length ? <ResponsiveContainer width="100%" height={220}><LineChart data={points}>
          <XAxis type="number" dataKey="t" domain={[0,Math.max(0.001,(Date.parse(data.meta.end_time)-Date.parse(data.meta.start_time))/1000)]}/>
          <YAxis domain={["auto","auto"]}/><Tooltip/>
          <Line type={c.sensor_type==="tilt"?"stepAfter":"linear"} dataKey="v" name={title} stroke="#ba246c" dot={points.length<30} isAnimationActive={false}/>
        </LineChart></ResponsiveContainer>:<p>此通道没有样本</p>}
      </article>
    })
  })}</section>
}
