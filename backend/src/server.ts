import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { SerialManager } from "./serial-manager.ts";
function trustedOrigin(origin: string | undefined) {
  return (
    !origin ||
    /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):(5173|3001)$/.test(origin)
  );
}
function trustedHost(host: string | undefined) {
  return !!host && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}
export function createService(manager = new SerialManager()) {
  const server = http.createServer(async (req, res) => {
    const send = (code: number, value: unknown) => {
      res.writeHead(code, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(value));
    };
    if (!trustedHost(req.headers.host))
      return send(403, { error: "仅允许本机访问。" });
    try {
      if (req.method === "GET" && req.url === "/api/ports")
        return send(200, { ports: await manager.list() });
      if (req.method === "GET" && req.url === "/api/status")
        return send(200, manager.status);
      if (
        req.method === "POST" &&
        ["/api/connect", "/api/disconnect"].includes(req.url || "")
      ) {
        if (!trustedOrigin(req.headers.origin))
          return send(403, { error: "请求来源不允许。" });
        let text = "";
        for await (const chunk of req) {
          text += chunk;
          if (Buffer.byteLength(text) > 4096) {
            send(413, { error: "请求内容过大。" });
            return;
          }
        }
        let body: any;
        try {
          body = JSON.parse(text || "{}");
        } catch {
          return send(400, { error: "无效的JSON请求。" });
        }
        if (req.url === "/api/connect") {
          if (
            !body ||
            typeof body.path !== "string" ||
            !body.path.trim() ||
            body.path.length > 256
          )
            return send(400, { error: "请选择有效串口。" });
          try {
            await manager.connect(body.path);
          } catch (e) {
            return send(409, {
              error: e instanceof Error ? e.message : String(e),
            });
          }
        } else await manager.disconnect();
        return send(200, manager.status);
      }
      send(404, { error: "接口不存在。" });
    } catch (e) {
      send(500, { error: e instanceof Error ? e.message : "串口服务错误。" });
    }
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on("upgrade", (req, socket, head) => {
    if (
      req.url !== "/ws" ||
      !trustedHost(req.headers.host) ||
      !trustedOrigin(req.headers.origin)
    ) {
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
  });
  wss.on("connection", (ws) => {
    // Protocol violations (including maxPayload) belong to this client only.
    ws.on("error", () => ws.terminate());
    ws.send(JSON.stringify({ type: "status", status: manager.status }));
    if (manager.latest)
      ws.send(JSON.stringify({ type: "telemetry", data: manager.latest }));
  });
  const unsubscribe = manager.subscribe((message) => {
    const payload = JSON.stringify(message);
    for (const client of wss.clients)
      if (client.readyState === WebSocket.OPEN) {
        if (client.bufferedAmount > 1024 * 1024) client.terminate();
        else client.send(payload);
      }
  });
  return {
    server,
    manager,
    async close() {
      unsubscribe();
      for (const ws of wss.clients) ws.terminate();
      wss.close();
      await manager.shutdown();
      await new Promise<void>((resolve, reject) =>
        server.close((e) => (e ? reject(e) : resolve())),
      );
    },
  };
}
