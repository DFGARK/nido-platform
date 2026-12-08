import "server-only";
import { getDriver } from "@/lib/db";

export type LiveEvent = { b: string; t: string; r?: string | null };
type Sub = (e: LiveEvent) => void;

const g = globalThis as unknown as { __nidoBus?: { subs: Set<Sub>; ready?: Promise<void> } };
const bus = (g.__nidoBus ??= { subs: new Set() });

/** One LISTEN per server process, fanned out to every open staff stream. */
async function ensureListening() {
  if (!bus.ready) {
    bus.ready = (async () => {
      const driver = await getDriver();
      await driver.listen("nido_events", (payload) => {
        let e: LiveEvent;
        try { e = JSON.parse(payload); } catch { return; }
        for (const s of bus.subs) s(e);
      });
    })().catch((err) => { bus.ready = undefined; throw err; });
  }
  return bus.ready;
}

export async function subscribe(fn: Sub): Promise<() => void> {
  await ensureListening();
  bus.subs.add(fn);
  return () => { bus.subs.delete(fn); };
}
