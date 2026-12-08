"use client";

import { useEffect, useState } from "react";

/** Current time, refreshed every `ms` (for elapsed-time displays). */
export function useNow(ms = 15000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

export function elapsedLabel(fromIso: string, now: number) {
  const m = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
