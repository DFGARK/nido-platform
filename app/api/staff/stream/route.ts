import { getSession } from "@/lib/auth/session";
import { subscribe } from "@/lib/realtime/bus";

export const dynamic = "force-dynamic";

/** Server-sent events for staff screens. Only topic names and ids are sent; screens re-fetch with their own permissions. */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session?.staff) return new Response("unauthorized", { status: 401 });
  const business = session.staff.business_id;
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    async start(controller) {
      const send = (s: string) => { try { controller.enqueue(enc.encode(s)); } catch { cleanup(); } };
      send("retry: 3000\n\n");
      const unsub = await subscribe((e) => { if (e.b === business) send(`event: change\ndata: ${JSON.stringify({ t: e.t, r: e.r ?? null })}\n\n`); });
      const ping = setInterval(() => send(": ping\n\n"), 25000);
      cleanup = () => { clearInterval(ping); unsub(); };
      req.signal.addEventListener("abort", () => { cleanup(); try { controller.close(); } catch {} });
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
