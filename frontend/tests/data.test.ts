import test from "node:test";
import assert from "node:assert/strict";
import {
  formatValue,
  receivedRate,
  appendHistory,
  pruneHistory,
  chartPoints,
  chartDomain,
  displayPort,
  resolveSelectedPort,
} from "../src/data.ts";
test("connected device path overrides the idle port selection", () => {
  assert.equal(displayPort("COM4", "COM5", true), "COM5");
  assert.equal(displayPort("COM4", null, false), "COM4");
});
test("chart domains remain stable for live acceleration and tilt data", () => {
  assert.deepEqual(chartDomain("acceleration"), [-20, 20]);
  assert.deepEqual(chartDomain("angle"), [-180, 180]);
});
test("refreshed ports retain a valid selection and replace removed devices", () => {
  assert.equal(resolveSelectedPort("COM7", [{ path: "COM3" }, { path: "COM7" }]), "COM7");
  assert.equal(resolveSelectedPort("COM7", [{ path: "COM3" }]), "COM3");
  assert.equal(resolveSelectedPort("COM7", []), "");
  assert.equal(resolveSelectedPort("", [{ path: "COM3" }]), "COM3");
});
test("format missing data as a gap, never zero", () => {
  assert.equal(formatValue(null), "—");
  assert.equal(formatValue(0), "0.0");
});
test("history retains only last sixty seconds and does not mutate input", () => {
  const previous = [{ receivedAt: 1 }, { receivedAt: 1000 }];
  const next = appendHistory(previous, { receivedAt: 61001 });
  assert.deepEqual(next, [{ receivedAt: 61001 }]);
  assert.equal(previous.length, 2);
  assert.deepEqual(pruneHistory(next, 121002), []);
});
test("chart preserves missing axis readings and inserts a gap for serial outages", () => {
  const sample = {
    type: "telemetry" as const,
    uptimeMs: 0,
    tilted: false,
    distanceCm: null,
    temperatureC: null,
    humidityPercent: null,
    acceleration: { x: 1, y: null, z: 9 },
    rollDeg: null,
    pitchDeg: 2,
    receivedAt: 1000,
  };
  const points = chartPoints([sample, { ...sample, receivedAt: 6000 }]);
  assert.equal(points.length, 3);
  assert.deepEqual(points[1], {
    time: 1501,
    x: null,
    y: null,
    z: null,
    roll: null,
    pitch: null,
  });
  assert.equal(points[0].y, null);
  assert.equal(points[2].x, 1);
});
test("preview keeps short spikes and breaks the curve across sequence gaps", () => {
  const accelerationBatch = [1,2,3,5,6].map(sequence =>
    ({sequence, x: sequence === 2 ? 17 : 0, y:0, z:9}));
  const points = chartPoints([{type:"telemetry", uptimeMs:100, receivedAt:1000,
    tilted:false, temperatureC:null, humidityPercent:null, distanceCm:null,
    rollDeg:0, pitchDeg:0, acceleration:{x:0,y:0,z:9}, accelerationBatch}], true);
  assert.ok(points.some(p => p.x === 17));
  assert.ok(points.some(p => p.x === null));
});
test("received rate counts samples, not UI refreshes, and expires", () => {
  const history = Array.from({length:51}, (_,i) => ({receivedAt:i*100, accelerationBatch:Array(20)}));
  assert.equal(receivedRate(history,5000),200);
  assert.equal(receivedRate(history,8000),null);
});
