import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { spawn } from "node:child_process";
import WebSocket from "ws";
import { SerialManager, type SerialAdapter } from "../src/serial-manager.ts";
import { createService } from "../src/server.ts";
const frame = {
  type: "telemetry",
  uptimeMs: 500,
  tilted: false,
  distanceCm: null,
  temperatureC: 25,
  humidityPercent: 50,
  acceleration: { x: 1, y: 2, z: 9 },
  rollDeg: 12,
  pitchDeg: -6,
};
test("oversized WebSocket input cannot crash the service process", { timeout: 10000 }, async () => {
  const serverModule = new URL("../src/server.ts", import.meta.url).href;
  const child = spawn(process.execPath, [
    "--experimental-strip-types", "--input-type=module", "-e",
    `import { createService } from ${JSON.stringify(serverModule)};
     const service = createService();
     service.server.listen(0, '127.0.0.1', () => console.log(service.server.address().port));`,
  ], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let stderr = "";
  child.stderr.on("data", chunk => { stderr += chunk; });
  const exited = once(child, "exit");
  let offender: WebSocket | undefined;
  let subscriber: WebSocket | undefined;
  try {
    const port = await Promise.race([
      once(child.stdout, "data").then(([chunk]) => Number(chunk.toString().trim())),
      exited.then(() => { throw new Error(`Service failed to start: ${stderr}`); }),
    ]);
    const origin = `http://127.0.0.1:${port}`;
    offender = new WebSocket(origin.replace("http", "ws") + "/ws");
    await once(offender, "open");
    const closed = once(offender, "close");
    offender.send("x".repeat(4097));
    await closed;
    const response = await fetch(origin + "/api/status");
    assert.equal(response.status, 200);
    assert.equal((await response.json()).connected, false);
    subscriber = new WebSocket(origin.replace("http", "ws") + "/ws");
    const [message] = await once(subscriber, "message");
    assert.equal(JSON.parse(message.toString()).type, "status");
    assert.equal(child.exitCode, null, stderr);
  } finally {
    offender?.terminate();
    subscriber?.terminate();
    if (child.exitCode === null) child.kill();
    await exited;
  }
});
class FakePort extends EventEmitter {
  isOpen = false;
  open(cb: (error?: Error | null) => void) {
    this.isOpen = true;
    cb();
  }
  close(cb: (error?: Error | null) => void) {
    this.isOpen = false;
    this.emit("close");
    cb();
  }
}
function boundary() {
  let now = 10000;
  const ports: FakePort[] = [];
  const adapter: SerialAdapter = {
    list: async () => [{ path: "COM7" }],
    create: () => {
      const p = new FakePort();
      ports.push(p);
      return p;
    },
  };
  const manager = new SerialManager(adapter, () => now, 20);
  return {
    manager,
    ports,
    setNow: (n: number) => {
      now = n;
    },
  };
}
test("stream recovers after malformed and oversize records; freshness requires valid samples", async () => {
  const { manager, ports, setNow } = boundary();
  try {
    await manager.connect("COM7");
    const p = ports[0];
    p.emit("data", Buffer.from("startup\n" + "x".repeat(3000)));
    p.emit("data", Buffer.from("\n" + JSON.stringify(frame).slice(0, 40)));
    assert.equal(manager.latest, null);
    p.emit("data", Buffer.from(JSON.stringify(frame).slice(40) + "\n"));
    assert.deepEqual(manager.latest?.acceleration, { x: 1, y: 2, z: 9 });
    setNow(15001);
    manager.checkFreshness();
    assert.equal(manager.status.stale, true);
    p.emit("data", Buffer.from("bad\n"));
    assert.equal(manager.status.stale, true);
    p.emit("data", Buffer.from(JSON.stringify(frame) + "\n"));
    assert.equal(manager.status.stale, false);
  } finally {
    await manager.shutdown();
  }
});
test("unknown ports remain offline and intentional disconnect cancels USB retries", async () => {
  const { manager, ports } = boundary();
  try {
    await assert.rejects(manager.connect("COM99"), /串口/);
    assert.equal(manager.status.connected, false);
    await manager.connect("COM7");
    ports[0].emit("close");
    assert.equal(manager.status.connected, false);
    await manager.disconnect();
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(manager.status.connecting, false);
    assert.equal(manager.status.path, null);
    assert.equal(ports.length, 1);
  } finally {
    await manager.shutdown();
  }
});
test("USB reconnect stays stale until a new valid frame arrives", async () => {
  const { manager, ports } = boundary();
  try {
    await manager.connect("COM7");
    ports[0].emit("data", Buffer.from(JSON.stringify(frame) + "\n"));
    ports[0].emit("close");
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(manager.status.connected, true);
    manager.checkFreshness();
    assert.equal(manager.status.stale, true);
    ports[1].emit("data", Buffer.from(JSON.stringify(frame) + "\n"));
    assert.equal(manager.status.stale, false);
  } finally {
    await manager.shutdown();
  }
});
test("concurrent connect requests cannot open two serial sessions", async () => {
  const { manager } = boundary();
  try {
    const results = await Promise.allSettled([
      manager.connect("COM7"),
      manager.connect("COM7"),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(results.filter((r) => r.status === "rejected").length, 1);
    assert.equal(manager.status.connected, true);
  } finally {
    await manager.shutdown();
  }
});
test("HTTP and real WebSocket deliver validated serial frames and reject unsafe requests", async () => {
  const { manager, ports } = boundary();
  const service = createService(manager);
  await new Promise<void>((r) => service.server.listen(0, "127.0.0.1", r));
  const address = service.server.address() as { port: number };
  const origin = `http://127.0.0.1:${address.port}`;
  const ws = new WebSocket(origin.replace("http", "ws") + "/ws");
  const seen: any[] = [];
  ws.on("message", (s) => seen.push(JSON.parse(s.toString())));
  await once(ws, "open");
  try {
    assert.equal(
      (await fetch(origin + "/api/status").then((r) => r.json())).connected,
      false,
    );
    assert.equal(
      (
        await fetch(origin + "/api/connect", {
          method: "POST",
          headers: {
            Origin: "https://evil.example",
            "Content-Type": "application/json",
          },
          body: '{"path":"COM7"}',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(origin + "/api/connect", {
          method: "POST",
          body: '{"path":"COM7"}',
        })
      ).status,
      200,
    );
    const received = new Promise<any>((resolve) =>
      ws.on("message", (s) => {
        const m = JSON.parse(s.toString());
        if (m.type === "telemetry") resolve(m);
      }),
    );
    ports[0].emit("data", Buffer.from("bad\n" + JSON.stringify(frame) + "\n"));
    assert.deepEqual((await received).data.acceleration, frame.acceleration);
    assert.equal(seen.filter((m) => m.type === "telemetry").length, 1);
    assert.equal(
      (await fetch(origin + "/api/status").then((r) => r.json())).connected,
      true,
    );
    assert.equal(
      (
        await fetch(origin + "/api/connect", {
          method: "POST",
          body: "x".repeat(5000),
        })
      ).status,
      413,
    );
    await fetch(origin + "/api/disconnect", { method: "POST", body: "{}" });
    assert.equal(manager.status.connected, false);
  } finally {
    ws.close();
    await once(ws, "close");
    await service.close();
  }
});
test("A1 preserves 200 samples across split serial chunks and ten snapshots", async () => {
  const { manager, ports } = boundary();
  try {
    await manager.connect("COM7");
    const samples = [];
    for (let i = 0; i < 200; i++) {
      ports[0].emit("data", "A1," + i + ",-25,");
      ports[0].emit("data", "0,250\r\n");
      if (i % 20 === 19) {
        ports[0].emit("data", "A1,0,0,0,99999\n" + JSON.stringify(frame) + "\n");
        samples.push(...manager.latest!.accelerationBatch!);
      }
    }
    assert.deepEqual(samples.map(s => s.sequence), Array.from({length:200},(_,i)=>i));
    assert.ok(Math.abs(samples[0].z - 9.80665) < 1e-6);
    ports[0].emit("data", "A1,201,1,2,3\n");
    await manager.disconnect();
    await manager.connect("COM7");
    ports[1].emit("data", JSON.stringify(frame)+"\n");
    assert.equal(manager.latest?.accelerationBatch, undefined);
  } finally {
    await manager.shutdown();
  }
});
