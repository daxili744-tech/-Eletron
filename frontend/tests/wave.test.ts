import test from "node:test";
import assert from "node:assert/strict";
import {visiblePoints,clampWindow} from "../src/wave.ts";
test("hour at 200 Hz preserves endpoints, isolated impact and raw zoom",()=>{
  const times=Uint32Array.from({length:720000},(_,i)=>5*i);
  const values=new Float64Array(times.length);
  values[320001]=9;
  const pts=visiblePoints(times,values,[0,3600000]);
  assert.ok(pts.length<=5000);
  assert.deepEqual(pts[0],[0,0]);
  assert.deepEqual(pts.at(-1),[3599995,0]);
  assert.ok(pts.some(([x,y])=>x===1600005&&y===9));
  assert.deepEqual(visiblePoints(times,values,[1600001,1600010]),[[1600005,9],[1600010,0]]);
});
test("zoom stays inside bounds and tilt carries its last state",()=>{
  assert.deepEqual(clampWindow(-20,100,500),[0,100]);
  assert.deepEqual(clampWindow(480,100,500),[400,500]);
  assert.deepEqual(visiblePoints(new Uint32Array([0,100]),new Float64Array([0,1]),[120,200],true),[[120,1],[200,1]]);
});
