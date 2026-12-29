import assert from "node:assert/strict";
import test from "node:test";
import {detect} from "../src/clean.ts";
const input={x:new Float64Array([90,1,1,2,1,50,2,98]),times:new Uint32Array([0,1,2,3,4,5,6,7]),
  quality:new Uint8Array([0,0,0,0,0,0,0,2]),start:1,end:7};
test("threshold and clustering respect window and exclusions",()=>{
  for(const k of [0,2,3] as const) assert.deepEqual(detect({...input,k,limit:10}),[5]);
  assert.deepEqual(detect({...input,k:2,start:2,end:2}),[]);
  assert.deepEqual(detect({...input,k:2,start:4,end:5}),[]);
});
