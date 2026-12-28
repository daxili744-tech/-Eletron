import type { ReceivedTelemetry } from "../../../shared/protocol";
import {chartPoints} from "../data";
import {WaveView,useView,colors} from "./WaveView";

export default function TrendChart({history,now,kind,limits}:{
  limits?:(number|null)[];
  history:ReceivedTelemetry[]; now:number; kind:"acceleration"|"angle";
}) {
  const view=useView();
  const accel=kind==="acceleration";
  const range=view?.range ?? [-60000,0] as [number,number];
  const origin=view ? now-view.duration : now;
  const points=chartPoints(history,accel,!!view && range[1]-range[0]<=15000).filter(p=>p.time-origin>=range[0]&&p.time-origin<=range[1]);
  const keys=accel?["x","y","z"] as const:["roll","pitch"] as const;
  const names=accel?["X 轴","Y 轴","Z 轴"]:["横滚","俯仰"];
  return <>
    <div className="chart-legend">{names.map((name,i)=><span key={name}>
      <i style={{background:colors[i]}}/>{name}</span>)}<small>{accel?"m/s²":"°"}</small></div>
    <WaveView label={accel?"三轴加速度":"静态倾角"} range={range}
      traces={keys.map((k,i)=>({name:names[i],limit:limits?.[i]!=null?limits[i]*9.80665:undefined,data:points.map(p=>[p.time-origin,p[k]])}))}/>
  </>;
}
