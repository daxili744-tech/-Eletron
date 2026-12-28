export interface Telemetry {
  type: "telemetry";
  uptimeMs: number;
  tilted: boolean;
  distanceCm: number | null;
  temperatureC: number | null;
  humidityPercent: number | null;
  acceleration: { x: number | null; y: number | null; z: number | null };
  rollDeg: number | null;
  pitchDeg: number | null;
}
export interface AccelerationSample {
  sequence: number;
  x: number;
  y: number;
  z: number;
}
export interface ReceivedTelemetry extends Telemetry {
  // A1: nominal 200 Hz, units m/s². JSON-only devices omit this field.
  accelerationBatch?: AccelerationSample[];
  receivedAt: number;
}
export interface DeviceStatus {
  connected: boolean;
  connecting: boolean;
  path: string | null;
  stale: boolean;
  lastReceivedAt: number | null;
  error: string | null;
}
export type ServerMessage =
  | { type: "status"; status: DeviceStatus }
  | { type: "telemetry"; data: ReceivedTelemetry };
export interface PortInfo {
  path: string;
  manufacturer?: string;
  serialNumber?: string;
}
