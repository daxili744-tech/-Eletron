import { EventEmitter } from "node:events";
import { SerialPort } from "serialport";
import type {
  AccelerationSample,
  DeviceStatus,
  PortInfo,
  ReceivedTelemetry,
  ServerMessage,
} from "../../shared/protocol.ts";
import { MAX_LINE, parseAcceleration, parseTelemetryLine } from "./protocol.ts";
export interface Port extends EventEmitter {
  isOpen: boolean;
  open(callback: (error?: Error | null) => void): void;
  close(callback: (error?: Error | null) => void): void;
}
export interface SerialAdapter {
  list(): Promise<PortInfo[]>;
  create(path: string): Port;
}
const realAdapter: SerialAdapter = {
  list: () => SerialPort.list(),
  create: (path) => new SerialPort({ path, baudRate: 115200, autoOpen: false }),
};
export class SerialManager {
  status: DeviceStatus = {
    connected: false,
    connecting: false,
    path: null,
    stale: true,
    lastReceivedAt: null,
    error: null,
  };
  latest: ReceivedTelemetry | null = null;
  private events = new EventEmitter();
  private port: Port | null = null;
  private wanted: string | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private timer: ReturnType<typeof setInterval>;
  private batch: AccelerationSample[] = [];
  private buffer = "";
  private discard = false;
  private generation = 0;
  private stopped = false;
  private freshSinceOpen = false;
  private connectPending = false;
  private adapter: SerialAdapter;
  private now: () => number;
  private retryMs: number;
  constructor(
    adapter: SerialAdapter = realAdapter,
    now = Date.now,
    retryMs = 2000,
  ) {
    this.adapter = adapter;
    this.now = now;
    this.retryMs = retryMs;
    this.timer = setInterval(() => this.checkFreshness(), 250);
    this.timer.unref();
  }
  list() {
    return this.adapter.list();
  }
  subscribe(listener: (message: ServerMessage) => void) {
    this.events.on("message", listener);
    return () => {
      this.events.off("message", listener);
    };
  }
  private statusChanged(patch: Partial<DeviceStatus>) {
    this.status = { ...this.status, ...patch };
    this.events.emit("message", { type: "status", status: this.status });
  }
  checkFreshness() {
    const stale =
      !this.status.connected ||
      !this.freshSinceOpen ||
      this.status.lastReceivedAt === null ||
      this.now() - this.status.lastReceivedAt >= 5000;
    if (stale !== this.status.stale) this.statusChanged({ stale });
  }
  private consume(chunk: Buffer | string) {
    for (const char of chunk.toString()) {
      if (char === "\n") {
        if (!this.discard) {
          const line = this.buffer.trim();
          const sample = parseAcceleration(line);
          if (sample) {
            // Bound pending data if JSON snapshots stop arriving.
            if (this.batch.length >= 200) this.batch.shift();
            this.batch.push(sample);
          }
          const data = sample ? null : parseTelemetryLine(line);
          if (data) {
            this.latest = { ...data, receivedAt: this.now() };
            if (this.batch.length) {
              this.latest.accelerationBatch = this.batch;
              this.batch = [];
            }
            this.freshSinceOpen = true;
            this.statusChanged({
              lastReceivedAt: this.latest.receivedAt,
              stale: false,
              error: null,
            });
            this.events.emit("message", {
              type: "telemetry",
              data: this.latest,
            });
          }
        }
        this.buffer = "";
        this.discard = false;
      } else if (!this.discard) {
        this.buffer += char;
        if (this.buffer.length > MAX_LINE) {
          this.buffer = "";
          this.discard = true;
        }
      }
    }
  }
  private schedule() {
    if (this.retry || !this.wanted || this.stopped) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      const path = this.wanted;
      if (path) void this.open(path).catch(() => {});
    }, this.retryMs);
    this.retry.unref();
  }
  async connect(path: string) {
    if (this.connectPending || this.status.connected || this.status.connecting)
      throw new Error("已有串口连接，请先断开。");
    this.connectPending = true;
    try {
      if (!(await this.list()).some((p) => p.path === path))
        throw new Error("串口不在当前设备列表中，请刷新。");
      await this.disconnect();
      this.wanted = path;
      this.latest = null;
      this.statusChanged({
        path,
        lastReceivedAt: null,
        stale: true,
        error: null,
      });
      await this.open(path);
    } finally {
      this.connectPending = false;
    }
  }
  private async open(path: string) {
    const token = ++this.generation;
    this.freshSinceOpen = false;
    this.statusChanged({ connecting: true, error: null });
    let port: Port;
    try {
      if (!(await this.list()).some((p) => p.path === path))
        throw new Error("设备已拔出，等待串口重新出现。");
      if (token !== this.generation || !this.wanted) return;
      port = this.adapter.create(path);
      this.port = port;
      this.batch = [];
      this.buffer = "";
      this.discard = false;
      port.on("data", (chunk) => {
        if (this.port === port && this.status.connected) this.consume(chunk);
      });
      port.on("error", (error: Error) => {
        if (this.port === port) this.statusChanged({ error: error.message });
      });
      port.on("close", () => {
        if (this.port !== port) return;
        this.port = null;
        this.statusChanged({
          connected: false,
          connecting: false,
          stale: true,
          error: this.wanted ? "USB连接已断开，正在等待重连。" : null,
        });
        this.schedule();
      });
      await new Promise<void>((resolve, reject) =>
        port.open((error) => (error ? reject(error) : resolve())),
      );
      if (token !== this.generation) {
        if (port.isOpen) port.close(() => {});
        return;
      }
      this.statusChanged({
        connected: true,
        connecting: false,
        stale: true,
        error: null,
      });
    } catch (error) {
      if (token !== this.generation) return;
      this.port = null;
      this.statusChanged({
        connected: false,
        connecting: false,
        stale: true,
        error: error instanceof Error ? error.message : String(error),
      });
      this.schedule();
      throw error;
    }
  }
  async disconnect() {
    this.wanted = null;
    ++this.generation;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const port = this.port;
    this.port = null;
    this.batch = [];
    this.buffer = "";
    this.discard = false;
    if (port?.isOpen)
      await new Promise<void>((resolve) => port.close(() => resolve()));
    this.statusChanged({
      connected: false,
      connecting: false,
      path: null,
      stale: true,
      error: null,
    });
  }
  async shutdown() {
    this.stopped = true;
    clearInterval(this.timer);
    await this.disconnect();
    this.events.removeAllListeners();
  }
}
