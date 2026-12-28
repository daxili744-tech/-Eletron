import type { Telemetry } from "../../shared/protocol.ts";
export const MAX_LINE = 2048;
export function parseTelemetryLine(line: string): Telemetry | null {
  if (line.length > MAX_LINE) return null;
  try {
    const f = JSON.parse(line);
    const number = (v: unknown) =>
      v === null || (typeof v === "number" && Number.isFinite(v));
    if (
      !f ||
      f.type !== "telemetry" ||
      typeof f.tilted !== "boolean" ||
      !Number.isSafeInteger(f.uptimeMs) ||
      f.uptimeMs < 0 ||
      !f.acceleration
    )
      return null;
    if (
      ![
        f.distanceCm,
        f.temperatureC,
        f.humidityPercent,
        f.acceleration.x,
        f.acceleration.y,
        f.acceleration.z,
        f.rollDeg,
        f.pitchDeg,
      ].every(number)
    )
      return null;
    return {
      type: "telemetry",
      uptimeMs: f.uptimeMs,
      tilted: f.tilted,
      distanceCm: f.distanceCm,
      temperatureC: f.temperatureC,
      humidityPercent: f.humidityPercent,
      acceleration: {
        x: f.acceleration.x,
        y: f.acceleration.y,
        z: f.acceleration.z,
      },
      rollDeg: f.rollDeg,
      pitchDeg: f.pitchDeg,
    };
  } catch {
    return null;
  }
}

// A1 transmits signed ADXL345 counts, with the same scale as the Arduino library.
export function parseAcceleration(line: string) {
  if (!/^A1,\d{1,10},-?\d{1,5},-?\d{1,5},-?\d{1,5}$/.test(line)) return null;
  const [, sequence, x, y, z] = line.split(",").map(Number);
  if (sequence > 0xffffffff || [x,y,z].some(v => v < -32768 || v > 32767)) return null;
  const scale = 0.004 * 9.80665;
  return { sequence, x: x * scale, y: y * scale, z: z * scale };
}
