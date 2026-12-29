import test from "node:test";
import assert from "node:assert/strict";
import {analyze,peaks,countSecond} from "../src/spectrum.ts";
function tone(n:number){
  const t=Uint32Array.from({length:n},(_,i)=>5*i);
  return {t,x:Float64Array.from(t,(_,i)=>2*Math.sin(Math.PI*i/8)+i*.01+5),
    q:new Uint8Array(n),rate:200,a:0,b:n*5};
}
test("Welch and amplitude recover a drifting 12.5 Hz tone",()=>{
  const input=tone(2560),r=analyze(input)!;
  assert.equal(r.n,1024);
  assert.equal(r.clean!.count,4);
  assert.equal(peaks(r.clean!.power)[0],64);
  assert.ok(Math.abs(r.clean!.amp[64]-2)<.001);
  assert.ok(Math.abs(r.clean!.power.reduce((a,b)=>a+b)*200/r.n-2)<.001);
  assert.equal(countSecond(input)!.marks.length,13);
});
test("short windows, gaps and excluded points never get joined",()=>{
  const input=tone(640);
  assert.equal(analyze(input)!.n,256);
  assert.equal(analyze({...input,b:3195}),null);
  input.q[100]=2;
  assert.equal(countSecond(input),null);
  assert.equal(analyze(input)!.clean,null);
  for(let i=300;i<input.t.length;i++)input.t[i]+=5;
  assert.equal(analyze({...input,b:4000}),null);
  const longer=tone(2560);
  longer.q[1280]=2;
  assert.equal(analyze(longer)!.n,512);
  longer.x.fill(7);
  assert.deepEqual(peaks(analyze(longer)!.clean!.power),[]);
});
