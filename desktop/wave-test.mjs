// Only runs with --smoke-test --wave-test and an in-memory database.
export function seed(records) {
  const meta={version:"1.0",baseline_ms:10000,model_id:"波形自检",start_time:new Date(0).toISOString(),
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
  if(document.querySelectorAll(".stats-layout dd").length!==9 || !document.querySelector(".bars div"))
    throw Error("统计或分布图未显示");
  const limit=document.querySelector(".threshold input");
  if(!limit?.value) throw Error("未计算健康基线");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(limit,"10");
  limit.dispatchEvent(new Event("input",{bubbles:true}));
  await wait(()=>document.querySelector(".threshold strong")?.textContent.includes("110768"));
  button("恢复自动值").click();
  await wait(()=>document.querySelector(".threshold strong")?.textContent==="超限 0 点");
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
  button("频域分析").click();
  const spectrum=()=>document.querySelector(".spectrum")?.textContent;
  await wait(()=>spectrum()?.includes("主频 15.43 Hz"));
  button("FFT 平均幅值").click();
  await wait(()=>spectrum()?.includes("主频 15.43 Hz") && button("FFT 平均幅值").getAttribute("aria-pressed")==="true");
  const plot=document.querySelector(".spectrum svg");
  const bounds=plot.getBoundingClientRect();
  plot.dispatchEvent(new PointerEvent("pointermove",{clientX:bounds.left+bounds.width/2,bubbles:true}));
  await wait(()=>spectrum().includes("｜"));
  plot.dispatchEvent(new MouseEvent("click",{bubbles:true}));
  await wait(()=>!button("全频段").disabled);
  button("全频段").click();
  await wait(()=>button("全频段").disabled);
  const slider=await measure(()=>{
    const input=document.querySelector(".rail input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"120000");
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  if (el.dataset.window!=="120000,3600000") throw Error("双滑块未联动");
  await measure(()=>{
    const input=document.querySelector(".rail input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"3599000");
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await wait(()=>spectrum()?.includes("连续样本不足"));
  button("异常清洗").click();
  await wait(()=>document.querySelector(".cleaning"));
  const method=document.querySelector(".cleaning select");
  method.value="2";
  method.dispatchEvent(new Event("change",{bubbles:true}));
  await new Promise(resolve=>requestAnimationFrame(resolve));
  const stats=()=>document.querySelector(".stats-layout").textContent;
  const original=stats();
  button("识别疑似点").click();
  await wait(()=>!button("选择疑似点").disabled && !button("识别疑似点").disabled);
  button("选择疑似点").click();
  await wait(()=>!button("确认排除").disabled);
  button("确认排除").click();
  const status=()=>document.querySelector(".cleaning [role=status]").textContent;
  await wait(()=>status().includes("已保存") && stats()!==original);
  button("撤销本通道").click();
  await wait(()=>status().includes("已撤销") && stats()===original);
  return JSON.stringify({spectrum:true,cleaning:true,zoom,pan,box,reset,slider});
}
