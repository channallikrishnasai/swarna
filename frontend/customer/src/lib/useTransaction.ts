import { useCallback, useEffect, useState } from "react";
import { api, WS_BASE, type Projection } from "@shared/api";
import { applyMessage, type LiveMessage } from "@shared/liveState";

/** Live state for one transaction over WebSocket, with automatic reconnect. */
export function useTransaction(id: string) {
  const [state, setState] = useState<Projection | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    let retry: number | undefined;
    const connect = () => {
      ws = new WebSocket(`${WS_BASE}/api/ws/transactions/${encodeURIComponent(id)}`);
      ws.onopen = () => setConnected(true);
      ws.onmessage = (ev) => setState((prev) => applyMessage(prev, JSON.parse(ev.data) as LiveMessage));
      ws.onclose = () => {
        setConnected(false);
        if (!closed) retry = window.setTimeout(connect, 1500);
      };
    };
    connect();
    return () => {
      closed = true;
      window.clearTimeout(retry);
      ws?.close();
    };
  }, [id]);

  const act = useCallback(
    async (path: string, body?: unknown) => {
      try {
        setError(null);
        const next = await api<Projection>("POST", `/api/transactions/${encodeURIComponent(id)}${path}`, body);
        setState(next);
        return next;
      } catch (e) {
        setError((e as Error).message);
        return null;
      }
    },
    [id],
  );

  return { state, connected, error, act, setError };
}
