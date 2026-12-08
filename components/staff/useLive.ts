"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Calls onChange (debounced) when the server signals a change in one of `topics`.
 * Falls back to polling every `pollMs` when the stream is down. Returns connection state.
 */
export function useLive(topics: string[], onChange: () => void, pollMs = 15000) {
  const cb = useRef(onChange);
  useEffect(() => { cb.current = onChange; });
  const [online, setOnline] = useState(true);
  const key = topics.join(",");
  useEffect(() => {
    const wanted = new Set(key.split(","));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fire = () => { clearTimeout(timer); timer = setTimeout(() => cb.current(), 250); };
    const es = new EventSource("/api/staff/stream");
    es.addEventListener("open", () => setOnline(true));
    es.addEventListener("error", () => setOnline(false));
    es.addEventListener("change", (m) => {
      try { const d = JSON.parse((m as MessageEvent).data); if (wanted.has(d.t) || wanted.has("*")) fire(); } catch {}
    });
    const poll = setInterval(() => { if (es.readyState !== EventSource.OPEN && document.visibilityState === "visible") cb.current(); }, pollMs);
    const onVis = () => { if (document.visibilityState === "visible") fire(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { es.close(); clearInterval(poll); clearTimeout(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [key, pollMs]);
  return online;
}
