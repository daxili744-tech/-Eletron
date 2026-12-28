import test from "node:test";
import assert from "node:assert/strict";
import { importExperiment, exportExperiment } from "../../shared/experiment.ts";

const meta = {
  version: "1.0", model_id: "桥梁一号",
  start_time: "2026-12-01T00:00:00.000Z", end_time: "2026-12-01T00:00:01.000Z",
  channels: [
    { channel_id: "A", sensor_type: "acceleration", units: ["g","g","g"], sample_rate_hz: 100, position: "跨中" },
    { channel_id: "T", sensor_type: "temperature_humidity", units: ["℃","%RH"], sample_rate_hz: 0.5, position: "桥面" },
    { channel_id: "S", sensor_type: "tilt", units: ["0/1"], sample_rate_hz: null, position: "桥塔" },
    { channel_id: "D7", sensor_type: "displacement", units: ["mm"], sample_rate_hz: 10, position: "桥底" }
  ]
};
const header = "timestamp_ms,channel_id,sensor_type,v1,v2,v3,quality";
const rows = ["0,A,acceleration,-1.25,0,1,0","0,T,temperature_humidity,25,60,,1",
  "0,S,tilt,0,,,0","10,A,acceleration,1e-3,2,3,2","1000,D7,displacement,-2,,,0"];
const read = (lines = rows, config = meta) =>
  importExperiment(JSON.stringify(config), [header,...lines].join("\r\n"));

test("mixed rates, Chinese metadata, BOM and excluded samples survive file round trip", () => {
  const data = read();
  assert.equal(data.series.get("A")!.quality[1], 2);
  assert.equal(data.series.get("A")!.values[0][1], 0.001);
  const files = exportExperiment(data);
  assert.deepEqual(importExperiment("\uFEFF"+files.metaJson, "\uFEFF"+files.dataCsv), data);
  data.series.get("S")!.values[0][0] = 2;
  assert.throws(() => exportExperiment(data), /tilt/);
});
test("single configured displacement channel needs no other sensors", () => {
  assert.equal(read([rows[4]], {...meta, channels: meta.channels.slice(3)}).series.size, 1);
});
test("invalid fields fail with file and row", () => {
  for (const bad of ["-1,S,tilt,1,,,0","1001,S,tilt,1,,,0","1,X,tilt,1,,,0",
    "1,S,tilt,2,,,0","1,D7,tilt,1,,,0","1,A,acceleration,0,,0,0",
    "1,S,tilt,0,1,,0","1,S,tilt,0,,,3","1,D7,displacement,1e400,,,0",
    "1,T,temperature_humidity,20,101,,0","1,A,acceleration,1,2,3"]) {
    assert.throws(() => read([bad]), /data.csv:2/);
  }
  assert.throws(() => read([rows[3],rows[0]]), /data.csv:3/);
  assert.throws(() => importExperiment(JSON.stringify(meta),"wrong"), /data.csv:1/);
});
test("invalid metadata rejected before data", () => {
  for (const patch of [{version:"2"}, {channels:[]}, {channels:[...meta.channels,meta.channels[0]]},
    {start_time:"2026-02-30T00:00:00.000Z"}, {end_time:meta.start_time.replace("00:00:00","02:00:00")},
    {channels:[{...meta.channels[0],units:["mm"]}]}, {channels:[{...meta.channels[0],sample_rate_hz:0}]}]) {
    assert.throws(() => read([], {...meta,...patch}), /meta.json/);
  }
});
