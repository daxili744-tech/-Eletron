import {createContext,useContext,useEffect,useRef,useState,useMemo,type ReactNode} from "react";
import {init,use} from "echarts/core";
import {LineChart} from "echarts/charts";
import {GridComponent,TooltipComponent} from "echarts/components";
import {CanvasRenderer} from "echarts/renderers";
import {clampWindow,type Point,type RangeMs} from "../wave";
use([LineChart,GridComponent,TooltipComponent,CanvasRenderer]);
type View={range:RangeMs; duration:number; box:boolean; change:(r:RangeMs)=>void};
const Context=createContext<View|null>(null);
export const useView=()=>useContext(Context);
const seconds=(ms:number)=>Number((ms/1000).toFixed(3));
export function TimeWindow({duration,children}:{duration:number;children:ReactNode}) {
  const [range,change]=useState<RangeMs>([0,duration]);
  const [box,setBox]=useState(false);
  const [a,b]=range;
  const view=useMemo(()=>({range,duration,box,change}),[range,duration,box]);
  return <Context.Provider value={view}>
    <section className="time-tools" aria-label="全局时间范围">
      <div className="time-summary">
        <strong>分析时段</strong><output>{seconds(a)} – {seconds(b)} 秒</output>
        <small>共 {seconds(b-a)} 秒</small>
        <button aria-pressed={!box} onClick={()=>setBox(false)}>拖动平移</button>
        <button aria-pressed={box} onClick={()=>setBox(true)}>框选放大</button>
        <button onClick={()=>change([0,duration])}>显示全部</button>
      </div>
      <div className="rail">
        <div style={{left:a/duration*100+"%",right:(1-b/duration)*100+"%"}}/>
        <input aria-label="起始毫秒" type="range" min={0} max={duration} value={a}
          style={{zIndex:b===duration&&a>duration/2?3:1}}
          onChange={e=>change([Math.min(+e.target.value,b-1),b])}/>
        <input aria-label="结束毫秒" type="range" min={0} max={duration} value={b}
          onChange={e=>change([a,Math.max(+e.target.value,a+1)])}/>
      </div>
      <div className="time-hints"><span>0 秒</span>滚轮缩放 · 双击还原 · 所有通道同步<span>{seconds(duration)} 秒</span></div>
    </section>
    {children}
  </Context.Provider>;
}

export const colors=["#c52878","#147e76","#7254ae","#bf6916"];
type Trace={limit?:number;name:string;data:Point[];step?:boolean;color?:string};
export function WaveView({traces,label,range}:{traces:Trace[];label:string;range:RangeMs}) {
  const host=useRef<HTMLDivElement>(null);
  const chart=useRef<ReturnType<typeof init>|null>(null);
  const view=useView();
  const current=useRef(view);
  current.current=view;
  useEffect(()=>{
    const el=host.current!;
    const instance=init(el);
    chart.current=instance;
    const observer=new ResizeObserver(()=>instance.resize());
    observer.observe(el);
    const ratio=(x:number)=>Math.min(1,Math.max(0,(x-el.getBoundingClientRect().left-57)/Math.max(1,el.clientWidth-75)));
    let drag:{x:number;v:View}|null=null;
    const shade=el.parentElement!.querySelector<HTMLElement>(".selection")!;
    function wheel(e:WheelEvent){
      const v=current.current;
      if(!v) return;
      e.preventDefault();
      const [a,b]=v.range;
      const span=Math.min(v.duration,Math.max(1,(b-a)*(e.deltaY>0?1.35:0.74)));
      v.change(clampWindow(a+ratio(e.clientX)*(b-a-span),span,v.duration));
    }
    el.addEventListener("wheel",wheel,{passive:false});
    el.onpointercancel=()=>{drag=null;shade.style.width="0"};
    el.onpointerdown=e=>{
      if(!current.current || e.button!==0) return;
      if(e.isTrusted) el.setPointerCapture(e.pointerId);
      drag={x:ratio(e.clientX),v:current.current};
    };
    el.onpointermove=e=>{
      if(!drag) return;
      const {x,v}=drag, r=ratio(e.clientX), [a,b]=v.range;
      if(!v.box) v.change(clampWindow(a+(x-r)*(b-a),b-a,v.duration));
      else {
        shade.style.left=57+Math.min(x,r)*(el.clientWidth-75)+"px";
        shade.style.width=Math.abs(x-r)*(el.clientWidth-75)+"px";
      }
    };
    el.onpointerup=e=>{
      if(!drag) return;
      const {x,v}=drag, r=ratio(e.clientX), [a,b]=v.range;
      if(v.box && Math.abs(x-r)*el.clientWidth>4)
        v.change(clampWindow(a+Math.min(x,r)*(b-a),Math.abs(x-r)*(b-a),v.duration));
      drag=null;
      shade.style.width="0";
    };
    el.onlostpointercapture=()=>{drag=null;shade.style.width="0"};
    el.ondblclick=()=>current.current?.change([0,current.current.duration]);
    return ()=>{observer.disconnect();el.removeEventListener("wheel",wheel);
      el.onpointercancel=el.onpointerdown=el.onpointermove=el.onpointerup=el.onlostpointercapture=el.ondblclick=null;
      instance.dispose();};
  },[]);
  useEffect(()=>{
    const instance=chart.current!;
    const painted=()=>{instance.getDom().dataset.window=range.join(",")};
    instance.on("finished",painted);
    instance.setOption({
      animation:false,color:colors,grid:{left:57,right:18,top:15,bottom:32},
      tooltip:{trigger:"axis",confine:true,renderMode:"richText"},
      xAxis:{type:"value",min:range[0],max:range[1],splitNumber:5,
        axisPointer:{label:{formatter:(p:{value:number})=>seconds(p.value)+" 秒"}},
        axisLabel:{formatter:(v:number)=>seconds(v)+"s",hideOverlap:true},splitLine:{show:false}},
      yAxis:{type:"value",scale:true,splitNumber:4,splitLine:{lineStyle:{color:"#e9ded4"}}},
      series:traces.flatMap(t=>{
        const line={name:t.name,type:"line",data:t.data,step:t.step?"end":false,
          showSymbol:t.data.length<30,symbolSize:5,lineStyle:{width:1.6},color:t.color};
        const limit=t.limit;
        if(limit===undefined || !t.data.some(([,v])=>v!==null && v>limit)) return [line];
        return [line,{...line,name:t.name+" · 超限",silent:true,tooltip:{show:false},
          color:"#e76500",showSymbol:true,symbol:"circle",symbolSize:4,lineStyle:{width:2.5},
          data:t.data.map(([x,v])=>[x,v!==null && v>limit?v:null] as Point)}];
      })
    },{lazyUpdate:true,replaceMerge:["series"]});
    return ()=>{instance.off("finished",painted)};
  },[traces,range]);
  return <div className="plot" role="img" aria-label={label}>
    <div className="wave-canvas" ref={host} style={{cursor:view?(view.box?"crosshair":"grab"):"default"}}/>
    <div className="selection"/>
    {!traces.some(t=>t.data.length)&&<div className="empty-chart">{view?"此时段暂无样本":"等待设备数据"}</div>}
  </div>;
}
