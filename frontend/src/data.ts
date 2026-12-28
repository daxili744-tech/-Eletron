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
export function chartPoints(history: ReceivedTelemetry[]) {
  const data: {
    time: number;
    x: number | null;
    y: number | null;
    z: number | null;
    roll: number | null;
    pitch: number | null;
  }[] = [];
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
