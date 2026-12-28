export const formatValue = (value: number | null | undefined, digits = 1) =>
  value == null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
export function pruneHistory<T extends { receivedAt: number }>(
  history: T[],
  now: number,
): T[] {
  return history.filter((point) => point.receivedAt > now - 60000);
}
export function appendHistory<T extends { receivedAt: number }>(
  history: T[],
  sample: T,
): T[] {
  return [...pruneHistory(history, sample.receivedAt), sample];
}
export function chartPoints(history: ReceivedTelemetry[], highRate = false, fullBatch = false) {
  const data: {
    time: number;
    x: number | null;
    y: number | null;
    z: number | null;
    roll: number | null;
    pitch: number | null;
  }[] = [];
  let lastSequence: number | undefined;
  for (const point of history) {
    const previous = data[data.length - 1];
    if (previous && point.receivedAt - previous.time > 1500)
      data.push({
        time: previous.time + 501,
        x: null,
        y: null,
        z: null,
        roll: null,
        pitch: null,
      });
    const batch = highRate && point.accelerationBatch;
    if (batch && batch.length) {
      // Preview only: keep extrema on all axes, without modifying raw batches.
      const keep = new Set([0, batch.length - 1]);
      for (const axis of ["x", "y", "z"] as const) {
        let min = 0, max = 0;
        for (let i = 1; i < batch.length; i++) {
          if (batch[i][axis] < batch[min][axis]) min = i;
          if (batch[i][axis] > batch[max][axis]) max = i;
        }
        keep.add(min);
        keep.add(max);
      }
      const start = Math.max(previous?.time ?? 0, point.receivedAt - batch.length * 5);
      for (const [i, sample] of batch.entries()) {
        const time = start + (point.receivedAt - start) * (i + 1) / batch.length;
        if (lastSequence !== undefined && sample.sequence !== ((lastSequence + 1) >>> 0)) {
          data.push({time, x:null, y:null, z:null, roll:null, pitch:null});
          keep.add(i);
        }
        lastSequence = sample.sequence;
        if (fullBatch || keep.has(i)) data.push({time, x:sample.x, y:sample.y, z:sample.z, roll:null, pitch:null});
      }
      continue;
    }
    lastSequence = undefined;
    data.push({
      time: point.receivedAt,
      ...point.acceleration,
      roll: point.rollDeg,
      pitch: point.pitchDeg,
    });
  }
  return data;
}
import type { ReceivedTelemetry } from "../../shared/protocol.ts";
export function resolveSelectedPort(selected: string, ports: { path: string }[]) {
  return ports.some((port) => port.path === selected)
    ? selected
    : ports[0]?.path || "";
}
export function displayPort(
  idlePort: string,
  connectedPath: string | null,
  connected: boolean,
) {
  return connected && connectedPath ? connectedPath : idlePort;
}
export function chartDomain(kind: "acceleration" | "angle"): [number, number] {
  return kind === "acceleration" ? [-20, 20] : [-180, 180];
}

// Count delivered samples between two complete batch boundaries, excluding the first batch.
export function receivedRate(history: ReceivedTelemetry[], now: number) {
  const last = history.at(-1);
  if (!last?.accelerationBatch?.length || now - last.receivedAt > 1500) return null;
  let start = last.receivedAt, count = 0;
  for (let i = history.length - 1; i > 0; i--) {
    const previous = history[i - 1];
    if (!previous.accelerationBatch?.length || last.receivedAt - previous.receivedAt > 5000) break;
    count += history[i].accelerationBatch!.length;
    start = previous.receivedAt;
  }
  return last.receivedAt - start >= 2000 ? Math.round(count * 1000 / (last.receivedAt - start)) : null;
}
