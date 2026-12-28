import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DeviceStatus,
  PortInfo,
  ReceivedTelemetry,
  ServerMessage,
} from "../../../shared/protocol";
import { appendHistory, pruneHistory } from "../data";
const initial: DeviceStatus = {
  connected: false,
  connecting: false,
  path: null,
  stale: true,
  lastReceivedAt: null,
  error: null,
};
export function useTelemetry() {
  const [status, setStatus] = useState(initial),
    [sample, setSample] = useState<ReceivedTelemetry | null>(null),
    [history, setHistory] = useState<ReceivedTelemetry[]>([]);
  const [ports, setPorts] = useState<PortInfo[]>([]),
    [online, setOnline] = useState(false),
    [error, setError] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [now, setNow] = useState(Date.now());
  const actionLock = useRef(false);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/ports");
      if (!response.ok)
        throw new Error("无法读取串口列表，请确认本地后端已启动。");
      const result = await response.json();
      setPorts(result.ports);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useEffect(() => {
    let alive = true,
      socket: WebSocket | null = null,
      retry: ReturnType<typeof setTimeout> | undefined,
      attempt = 0;
    const connect = () => {
      if (!alive) return;
      socket = new WebSocket(
        `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`,
      );
      socket.onopen = () => {
        if (!alive) return;
        attempt = 0;
        setOnline(true);
      };
      socket.onmessage = (event) => {
        if (!alive) return;
        try {
          const message = JSON.parse(event.data) as ServerMessage;
          if (message.type === "status") setStatus(message.status);
          if (message.type === "telemetry") {
            setSample(message.data);
            setHistory((previous) =>
              previous.some((p) => p.receivedAt === message.data.receivedAt)
                ? previous
                : appendHistory(previous, message.data),
            );
          }
        } catch {
          setError("接收到无效服务消息，请重启本地服务。");
        }
      };
      socket.onerror = () => {
        if (alive) setOnline(false);
      };
      socket.onclose = () => {
        if (!alive) return;
        setOnline(false);
        retry = setTimeout(connect, Math.min(1000 * 2 ** attempt++, 10000));
      };
    };
    connect();
    void refresh();
    const tick = setInterval(() => {
      const time = Date.now();
      setNow(time);
      setHistory((previous) => pruneHistory(previous, time));
    }, 1000);
    return () => {
      alive = false;
      clearInterval(tick);
      clearTimeout(retry);
      if (socket) {
        socket.onclose = null;
        socket.onerror = null;
        socket.onmessage = null;
        if (socket.readyState === WebSocket.CONNECTING)
          socket.onopen = () => socket?.close();
        else socket.close();
      }
    };
  }, [refresh]);
  const action = async (kind: "connect" | "disconnect", path?: string) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    try {
      const response = await fetch(`/api/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(path ? { path } : {}),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "操作失败");
      setStatus(body);
      if (kind === "connect") {
        setSample(null);
        setHistory([]);
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };
  const stale =
    !online ||
    !status.connected ||
    status.stale ||
    sample === null ||
    now - sample.receivedAt >= 5000;
  return {
    status,
    sample,
    history,
    ports,
    online,
    error,
    busy,
    now,
    stale,
    refresh,
    action,
  };
}
