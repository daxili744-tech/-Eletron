import {Spectrum} from "./Spectrum";
import {Cleaning} from "./Cleaning";
import {useMemo,useState} from "react";
import type {Experiment} from "../../../shared/experiment";
import {describe,baseline} from "../../../shared/statistics";
import {useView} from "./WaveView";

const labels={acceleration:["X 轴","Y 轴","Z 轴"],temperature_humidity:["温度","湿度"],tilt:["倾斜报警"],displacement:["相对位移"]};
const fmt=(v:number|null)=>v===null?"—":String(+v.toPrecision(5));
export function channels(data:Experiment) {
  const calibrated=data.meta.baseline_ms===10000 &&
    Date.parse(data.meta.end_time)-Date.parse(data.meta.start_time)>=10000;
  return data.meta.channels.flatMap(c=>{
    const s=data.series.get(c.channel_id)!;
    return s.values.map((_,j)=>({
      key:c.channel_id+":"+j, name:c.channel_id+" · "+labels[c.sensor_type][j],
      unit:c.units[j],rate:c.sensor_type==="acceleration"?c.sample_rate_hz:null,s,j,step:c.sensor_type==="tilt",
      base:calibrated && c.sensor_type!=="tilt"?baseline(s,j):null
    }));
  });
}
export type Axis=ReturnType<typeof channels>[number];
export function Statistics({axes,limits,adjust,id,changed}:{id:number;changed:(channel:string,quality:Uint8Array)=>void;axes:Axis[];limits:Record<string,number>;adjust:(key:string,v?:number)=>void}) {
  const {range:[a,b]}=useView()!;
  const [index,select]=useState(0);
  const item=axes[index];
  const {s,j,unit,base,key}=item;
  const limit=limits[key]??base?.limit;
  const [draft,setDraft]=useState<string|null>(null);
  const stats=useMemo(()=>describe(s,j,a,b,limit),[s,j,a,b,limit]);
  const metrics=stats?[
    ["平均值",stats.mean],["最大值",stats.max],["最小值",stats.min],
    ["极差",stats.span],["标准差",stats.sd],["有效值",stats.rms],
    ["峰峰值",stats.span],["偏度",stats.skew],["峭度",stats.kurt]
  ] as const:[];
  const [frequency,display]=useState(false);
  const [show,toggle]=useState(false);
  return <><section className="stats-panel" aria-label="时段统计">
    <div className="record-tools">
      <h2>时段统计</h2>
      <button aria-expanded={show} onClick={()=>toggle(!show)}>异常清洗</button>
      <button aria-expanded={frequency} onClick={()=>display(!frequency)}>频域分析</button>
      <select aria-label="统计通道" value={index} onChange={e=>{select(+e.target.value);setDraft(null)}}>
        {axes.map((x,i)=><option key={x.key} value={i}>{x.name} ({x.unit})</option>)}
      </select>
      <small>{stats?.n.toLocaleString()??0} 个有效样本 · 已排除的点不参与计算</small>
    </div>
    {!item.step && <div className="threshold">
      <span>{base?"健康基线 · 均值 "+fmt(base.mean)+" "+unit+" · 标准差 "+fmt(base.sd)+" "+unit:"未录制完整基线或有效样本不足，可手动设上限"}</span>
      <label>上限 <input key={key} type="number" step="any"
        value={draft??(limit===undefined?"":String(+limit.toPrecision(8)))} placeholder="未设置" onBlur={()=>setDraft(null)} onChange={e=>{
          setDraft(e.target.value);
          if(Number.isFinite(e.target.valueAsNumber)) adjust(key,e.target.valueAsNumber);
          else if(!e.target.value) adjust(key);
        }}/> {unit}</label>
      <button onClick={()=>{setDraft(null);adjust(key)}}>{base?"恢复自动值":"清除上限"}</button>
      {limit!==undefined && <strong>超限 {stats?.over??0} 点</strong>}
    </div>}
    {stats ? <>
      <div className="stats-layout">
        <dl>{metrics.map(([title,v],i)=><div key={title}><dt>{title}</dt>
          <dd>{fmt(v)} <small>{i<7?unit:""}</small></dd></div>)}</dl>
        <div className="distribution"><strong>数据分布</strong> · 纵轴为样本数
          <div className="bars">{stats.bins.map((count,i)=>{
            const left=stats.min+i*stats.span/stats.bins.length;
            const right=stats.min+(i+1)*stats.span/stats.bins.length;
            return <div key={i} title={fmt(left)+" – "+fmt(right)+" "+unit+" · "+count+" 个样本"}
              style={{height:count/Math.max(...stats.bins)*100+"%"}}><small>{count||""}</small></div>;
          })}</div>
          <div className="time-hints"><span>{fmt(stats.min)} {unit}</span><span>{fmt(stats.max)} {unit}</span></div>
        </div>
      </div>
      <details><summary>分段平均值 · 10 分钟与 1 小时</summary>
        <p>从选区起点划分，末段按实际时长计算。无样本显示为 —。</p>
        {[stats.ten,stats.hour].map((values,k)=><div key={k}><b>{k?"1 小时":"10 分钟"}</b>
          {values.map((v,i)=><p key={i}>{(a+i*600000)/1000} – {Math.min(b,a+(i+1)*(k?3600000:600000))/1000} 秒　{fmt(v)} {unit}</p>)}</div>)}
      </details>
      <small>{item.step?"倾斜按事件样本统计，均值不代表报警时长占比。":"橙色标记超过上限的读数。自动上限为基线均值加 3 倍总体标准差。"} 峭度采用普通峭度，恒定序列的偏度和峭度无定义。</small>
    </>:<p>此时段没有有效样本，请调整时间范围或切换通道。</p>}
  </section>{frequency&&<Spectrum key={key+":"+a+":"+b} axis={item} a={a} b={b}/>}{show&&<Cleaning key={key+":"+a+":"+b} id={id} axis={item} limit={limit} changed={flags=>changed(key.split(":")[0],flags)}/>}</>;
}
