import { useCallback, useEffect, useRef, useState } from "react";
import { roomEndpoints } from "@/lib/multiplayerOnline";
import { ROOM_TIMEOUT_MS, type Entry, type MultiplayerEvent, type RaceAction } from "@shared/multiplayer";

// The bundled iOS app and HTTPS site share Render. Local HTTP builds keep LAN play.
const endpoints = roomEndpoints(location.protocol === "http:" ? undefined : import.meta.env.VITE_MULTIPLAYER_URL, location.origin);
type Service = "checking" | "offline" | "private" | "matching";
const unavailable = "Multiplayer is unavailable. Try again in a moment.";

/** One short-lived ticket per room entry. Never put it in storage or in a URL. */
export function useMultiplayer(onEvent: (event: MultiplayerEvent) => void) {
  const [service, setService] = useState<Service>("checking");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lost, setLost] = useState(false);
  const [searching, setSearching] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const pending = useRef<AbortController | null>(null);
  const watchdog = useRef<number | undefined>(undefined);
  const handler = useRef(onEvent);
  useEffect(() => { handler.current = onEvent; });

  useEffect(() => {
    if (!endpoints) { setService("offline"); return; }
    const controller = new AbortController();
    setService("checking");
    const timer = window.setTimeout(() => { controller.abort(); setService("offline"); }, 75000);
    fetch(endpoints.http, { signal: controller.signal, cache: "no-store" })
      .then(r => r.json())
      .then(data => {
        if (!controller.signal.aborted) setService(data.version === 2 ? data.matching ? "matching" : "private" : "offline");
      })
      .catch(() => { if (!controller.signal.aborted) setService("offline"); })
      .finally(() => clearTimeout(timer));
    return () => { controller.abort(); clearTimeout(timer); };
  }, [attempt]);

  const disconnect = useCallback(() => {
    clearTimeout(watchdog.current);
    pending.current?.abort();
    pending.current = null;
    const ws = socket.current;
    socket.current = null;
    ws?.close();
  }, []);
  useEffect(() => disconnect, [disconnect]);

  const close = () => {
    disconnect();
    setBusy(false);
    setLost(false);
    setSearching(false);
    setError("");
  };

  const enter = async (entry: Entry) => {
    if (!endpoints || pending.current || socket.current) return;
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setSearching(entry.kind === "find");
    setError("");
    const fail = (message?: string) => {
      if (pending.current !== request) return;
      close();
      if (message) setError(message);
      else setLost(true);
    };
    const watch = () => {
      clearTimeout(watchdog.current);
      watchdog.current = window.setTimeout(() => fail(), ROOM_TIMEOUT_MS);
    };
    watch();
    try {
      const response = await fetch(endpoints.http + "/session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry), signal: request.signal,
      });
      if (response.status === 429) return fail("Too many attempts. Try again in a minute.");
      if (!response.ok) return fail(response.status === 400 ? "Check the room code or setup." : unavailable);
      const { ticket } = await response.json();
      if (request.signal.aborted) return;
      if (!ticket) return fail(unavailable);
      const ws = new WebSocket(endpoints.ws);
      socket.current = ws;
      ws.onopen = () => { if (ws === socket.current) ws.send(JSON.stringify({ ticket })); };
      ws.onclose = () => fail();
      ws.onmessage = e => {
        if (ws !== socket.current) return;
        let event: MultiplayerEvent;
        try { event = JSON.parse(e.data); } catch { return fail(); }
        watch();
        if (event.type === "ping") {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "pong" }));
          return;
        }
        if (event.type === "error" && event.fatal) return fail(event.message);
        if (event.type === "room") setSearching(false);
        setBusy(false);
        handler.current(event);
      };
    } catch { fail(unavailable); }
  };

  const send = (action: RaceAction) => {
    if (socket.current?.readyState !== WebSocket.OPEN) {
      close();
      setLost(true);
      return;
    }
    socket.current.send(JSON.stringify(action));
  };
  return { service, retry: () => setAttempt(n => n + 1), enter, send, close, busy, error, setError, lost, searching };
}
