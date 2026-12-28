import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { Records } from "./records.mjs";
import { importExperiment } from "../backend/dist/shared/experiment.js";

test("record, recover, export, import and delete without losing original rows", t=>{
  const folder=mkdtempSync(join(tmpdir(),"bridge-test-"));
  const file=join(folder,"records.sqlite");
  let store=new Records(file);
  t.after(()=>{store.close();rmSync(folder,{recursive:true,force:true})});
  const id=store.start(0);
  const frame={tilted:false,distanceCm:30,temperatureC:20,humidityPercent:32,
    acceleration:{x:0,y:0,z:9.80665}};
  for (let i=0;i<30;i++) store.record({...frame,receivedAt:100*(i+1)+(i%2)*10,
    distanceCm:30+i,tilted:i>10,
    accelerationBatch:Array.from({length:20},(_,j)=>({sequence:i*20+j,...frame.acceleration}))});
  store.stop();
  store.close();
  store=new Records(file);
  const original=store.files(id);
  const data=importExperiment(original.metaJson,original.dataCsv);
  assert.equal(data.series.get("CH1").timestamps.length,600);
  assert.equal(data.series.get("CH1").timestamps[599],3000);
  assert.equal(data.series.get("CH1").values[2][5],1);
  assert.equal(data.series.get("CH2").values[0][1],10);
  assert.equal(data.series.get("CH3").timestamps.length,2);
  assert.deepEqual([...data.series.get("CH4").values[0]],[0,1]);
  assert.throws(()=>store.load(original.metaJson,original.dataCsv+"bad"));
  assert.equal(store.list().length,1);
  const copy=store.load(original.metaJson,original.dataCsv);
  const files=store.files(copy);
  assert.deepEqual(importExperiment(files.metaJson,files.dataCsv),data);
  store.remove(copy);
  assert.throws(()=>store.files(copy));
  const interrupted=store.start(0);
  store.record({...frame,receivedAt:500});
  store.db.close();
  store=new Records(file);
  assert.equal(store.list()[0].state,"中断");
  assert.ok(store.files(interrupted).dataCsv.includes("CH1"));
  assert.deepEqual(store.files(id),original);
});
