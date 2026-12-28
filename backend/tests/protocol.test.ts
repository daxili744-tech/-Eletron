import test from "node:test";
import assert from "node:assert/strict";
import { parseTelemetryLine } from "../src/protocol.ts";
export const frame = {
  type: "telemetry",
  uptimeMs: 12345,
  tilted: false,
  distanceCm: 35.6,
  temperatureC: 26,
  humidityPercent: 58,
  acceleration: { x: 0.12, y: -0.25, z: 9.77 },
  rollDeg: -1.5,
  pitchDeg: -0.7,
};
test("valid telemetry and missing measurements preserve values", () => {
  assert.deepEqual(parseTelemetryLine(JSON.stringify(frame)), frame);
  assert.equal(
    parseTelemetryLine(JSON.stringify({ ...frame, distanceCm: null }))
      ?.distanceCm,
    null,
  );
});
test("reject malformed, incomplete, nonfinite and oversized records", () => {
  for (const line of [
    "hello",
    "{}",
    JSON.stringify({ ...frame, tilted: "yes" }),
    JSON.stringify(frame).replace("35.6", "1e400"),
    " ".repeat(2049) + JSON.stringify(frame),
    JSON.stringify({ ...frame, acceleration: { x: 1 } }),
  ])
    assert.equal(parseTelemetryLine(line), null);
});
