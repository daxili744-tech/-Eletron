import {test} from "node:test";
import assert from "node:assert/strict";
import {describe,baseline} from "../../shared/statistics.ts";

const series={timestamps:new Uint32Array([0,1,2,3,4,600000]),values:[new Float64Array([1,2,3,4,999,5])],quality:new Uint8Array([0,0,1,0,2,0])};
test("population moments and histogram exclude manually removed samples",()=>{
  const s=describe(series,0,0,600000)!;
  assert.deepEqual([s.n,s.mean,s.min,s.max,s.span,s.sd,s.rms,s.skew,s.kurt],[5,3,1,5,4,Math.sqrt(2),Math.sqrt(11),0,1.7]);
  assert.equal(s.bins.reduce((a,b)=>a+b),5);
  assert.equal(describe(series,0,1,3)!.mean,3);
  assert.equal(describe(series,0,4,4),null);
  assert.equal(describe(series,0,2,2)!.skew,null);
});
test("interval boundary belongs to next bucket unless it is the final endpoint",()=>{
  const s=describe(series,0,0,600001)!;
  assert.deepEqual(s.ten,[2.5,5]);
  assert.deepEqual(s.hour,[3]);
});
test("baseline uses the first ten seconds only",()=>{
  const sample={timestamps:new Uint32Array([0,5000,9999,10000]),values:[new Float64Array([1,2,3,100])],quality:new Uint8Array(4)};
  assert.equal(baseline(sample,0)!.limit,2+3*Math.sqrt(2/3));
});
