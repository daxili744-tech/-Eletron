// Only runs with --smoke-test --wave-test and an in-memory database.
export function seed(records) {
  const meta={version:"1.0",model_id:"波形自检",start_time:new Date(0).toISOString(),
    end_time:new Date(3600000).toISOString(),channels:[{channel_id:"A",sensor_type:"acceleration",
      position:"跨中",sample_rate_hz:200,units:["g","g","g"]}]};
  const lines=["timestamp_ms,channel_id,sensor_type,v1,v2,v3,quality"];
  for(let i=0;i<720000;i++) lines.push([i*5,"A","acceleration",i%13,i%37,i%53,0].join(","));
  records.load(JSON.stringify(meta),lines.join("\n"));
}

export async function check() {
  const wait=async fn=>{
    const start=performance.now();
    while(!fn()){
      if(performance.now()-start>15000) throw Error("自检超时 "+fn);
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
  };
  const button=text=>Array.from(document.querySelectorAll("button")).find(b=>b.textContent.includes(text));
  await wait(()=>button("历史记录")?.textContent.includes("1"));
  button("历史记录").click();
  await wait(()=>button("开始问诊"));
  button("开始问诊").click();
  const charts=()=>Array.from(document.querySelectorAll(".review .wave-canvas"));
  const synced=prev=>charts().length===3 && charts().every(c=>c.dataset.window && c.dataset.window!==prev && c.dataset.window===charts()[0].dataset.window);
  await wait(()=>synced(""));
  const el=charts()[0], rect=el.getBoundingClientRect();
  const drag=()=>{
    for(const [type,x] of [["pointerdown",150],["pointermove",320],["pointerup",320]])
      el.dispatchEvent(new PointerEvent(type,{pointerId:1,clientX:rect.left+x,bubbles:true}));
  };
  const measure=async fn=>{
    const prev=el.dataset.window, start=performance.now();
    fn();
    await wait(()=>synced(prev));
    return Math.round(performance.now()-start);
  };
  const zoom=await measure(()=>el.dispatchEvent(new WheelEvent("wheel",{clientX:rect.left+300,deltaY:-100})));
  const pan=await measure(drag);
  button("框选放大").click();
  await wait(()=>button("框选放大").getAttribute("aria-pressed")==="true");
  const box=await measure(drag);
  const reset=await measure(()=>button("显示全部").click());
  if(el.dataset.window!=="0,3600000") throw Error("时间窗未还原");
  const slider=await measure(()=>{
    const input=document.querySelector(".rail input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"120000");
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  if (el.dataset.window!=="120000,3600000") throw Error("双滑块未联动");
  return JSON.stringify({zoom,pan,box,reset,slider});
}
