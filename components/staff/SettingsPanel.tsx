"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Table, td } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { addSpecialHours, deleteSpecialHours, saveBookingType, saveCapacity, saveHours, saveRate, saveSetting, setFlag } from "@/features/admin/settings-actions";
import type { settingsData } from "@/features/admin/settings";
import { formatQ, parseQ } from "@/lib/currency";
import { WEEKDAYS, fmtDate } from "@/lib/dates";

type Data = Awaited<ReturnType<typeof settingsData>>;
type I = { es?: string; en?: string } | undefined;
const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";
const area = "mt-1 block w-full rounded-xl border border-line bg-warm-white px-3 py-2";
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const bi = (f: FormData, k: string) => ({ es: s(f, `${k}.es`), en: s(f, `${k}.en`) });
const RATE: Record<string, string> = { child_session: "Por niño (sesión)", child_hour: "Por niño, por hora", adult_extra: "Adulto adicional", flat: "Tarifa fija", extra_time_child_30: "30 min extra por niño" };
const DAYS: Record<string, string> = { all: "todos los días", weekday: "entre semana", weekend: "fin de semana" };

function Bi({ name, label, v, rows = 2 }: { name: string; label: string; v: I; rows?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">{label} (español)<textarea name={`${name}.es`} rows={rows} maxLength={1500} defaultValue={v?.es} className={area} /></label>
      <label className="text-sm">{label} (inglés)<textarea name={`${name}.en`} rows={rows} maxLength={1500} defaultValue={v?.en} className={area} /></label>
    </div>
  );
}

export function SettingsPanel({ tab, data, today }: { tab: string; data: Data; today: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>, ok = "Guardado.", after?: () => void) => start(async () => {
    const r = await fn(); setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) }); if (r.ok) after?.();
  });
  const st = data.settings;
  const get = <T,>(k: string, f: string) => (st[k]?.[f] as T | undefined);
  const save = (key: string, value: unknown) => run(() => saveSetting({ key: key as "business", value }));
  const status = <p role="status" aria-live="polite" className={msg ? `mb-4 rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>;
  const Save = <Button type="submit" size="sm" loading={pending}>Guardar</Button>;

  if (tab === "general") return (
    <div className="space-y-6">{status}
      <Card title="Negocio">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); save("business", { name: s(f, "name"), tagline: bi(f, "tagline") }); }}>
          <label className="block text-sm">Nombre comercial<input name="name" required maxLength={120} defaultValue={get<string>("business", "name")} className={input} /></label>
          <Bi name="tagline" label="Lema" v={get<I>("business", "tagline")} rows={1} />{Save}
        </form>
      </Card>
      <Card title="Contacto">
        <p className="mb-3 text-sm text-muted">Mientras un dato esté vacío, el sitio muestra “Información por confirmar” en lugar de inventarlo.</p>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
          save("contact", { address: s(f, "address"), maps_url: s(f, "maps_url"), whatsapp: s(f, "whatsapp"), phone: s(f, "phone"), email: s(f, "email") }); }}>
          <label className="text-sm sm:col-span-2">Dirección<input name="address" maxLength={300} defaultValue={get<string>("contact", "address") ?? ""} className={input} /></label>
          <label className="text-sm sm:col-span-2">Enlace de Google Maps<input name="maps_url" maxLength={300} defaultValue={get<string>("contact", "maps_url") ?? ""} placeholder="https://maps.app.goo.gl/…" className={input} /></label>
          <label className="text-sm">WhatsApp<input name="whatsapp" type="tel" maxLength={20} defaultValue={get<string>("contact", "whatsapp") ?? ""} placeholder="+502 …" className={input} /></label>
          <label className="text-sm">Teléfono<input name="phone" type="tel" maxLength={20} defaultValue={get<string>("contact", "phone") ?? ""} className={input} /></label>
          <label className="text-sm">Correo<input name="email" type="email" maxLength={160} defaultValue={get<string>("contact", "email") ?? ""} className={input} /></label>
          <div className="sm:col-span-2">{Save}</div>
        </form>
      </Card>
      <Card title="Redes sociales">
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); save("social", { instagram: s(f, "instagram"), facebook: s(f, "facebook"), tiktok: s(f, "tiktok") }); }}>
          {["instagram", "facebook", "tiktok"].map((k) => <label key={k} className="text-sm capitalize">{k}<input name={k} maxLength={300} defaultValue={get<string>("social", k) ?? ""} placeholder="https://" className={input} /></label>)}
          <div className="sm:col-span-3">{Save}</div>
        </form>
      </Card>
    </div>
  );

  if (tab === "playroom") {
    const rules = get<{ es: string; en?: string }[]>("playroom_info", "rules") ?? [];
    return (
      <div className="space-y-6">{status}
        <Card title="Información del playroom">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
            const lines = (k: string) => s(f, k).split("\n").map((x) => x.trim());
            const es = lines("rules.es"), en = lines("rules.en");
            save("playroom_info", { ages: bi(f, "ages"), accompaniment: bi(f, "acc"), food_policy: bi(f, "food"), rules: es.map((x, n) => ({ es: x, en: en[n] ?? "" })).filter((r) => r.es) }); }}>
            <Bi name="ages" label="Edades" v={get<I>("playroom_info", "ages")} rows={1} />
            <Bi name="acc" label="Acompañamiento" v={get<I>("playroom_info", "accompaniment")} />
            <Bi name="food" label="Política de alimentos" v={get<I>("playroom_info", "food_policy")} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">Reglas (una por línea, español)<textarea name="rules.es" rows={5} defaultValue={rules.map((r) => r.es).join("\n")} className={area} /></label>
              <label className="text-sm">Reglas (inglés, mismo orden)<textarea name="rules.en" rows={5} defaultValue={rules.map((r) => r.en ?? "").join("\n")} className={area} /></label>
            </div>{Save}
          </form>
        </Card>
        <Card title="Políticas de reserva">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); save("policies", { cancellation: bi(f, "c"), booking_terms: bi(f, "t") }); }}>
            <Bi name="c" label="Cancelación" v={get<I>("policies", "cancellation")} rows={3} />
            <Bi name="t" label="Condiciones de reserva" v={get<I>("policies", "booking_terms")} rows={3} />{Save}
          </form>
        </Card>
        <Card title="Aviso de alérgenos del menú">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); save("menu_notice", { allergy_notice: bi(f, "a") }); }}>
            <Bi name="a" label="Aviso" v={get<I>("menu_notice", "allergy_notice")} rows={3} />{Save}
          </form>
        </Card>
      </div>
    );
  }

  if (tab === "hours") return <HoursEditor data={data} today={today} run={run} pending={pending} status={status} />;

  if (tab === "booking") return (
    <div className="space-y-6">{status}
      {data.resources.map((r) => (
        <Card key={r.id} title={`Capacidad: ${r.name}`}>
          <form className="grid gap-3 sm:grid-cols-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const n = (k: string) => (s(f, k) ? Number(s(f, k)) : null);
            run(() => saveCapacity({ id: r.id, children: n("ch"), adults: n("ad"), total: n("tot"), hard: n("hard"), showExact: f.get("exact") === "on" })); }}>
            <label className="text-sm">Niños máx.<input name="ch" type="number" min={0} defaultValue={r.capacity_children ?? ""} className={input} /></label>
            <label className="text-sm">Adultos máx.<input name="ad" type="number" min={0} defaultValue={r.capacity_adults ?? ""} className={input} /></label>
            <label className="text-sm">Total máx.<input name="tot" type="number" min={0} defaultValue={r.capacity_total ?? ""} className={input} /></label>
            <label className="text-sm">Límite de seguridad<input name="hard" type="number" min={0} defaultValue={r.hard_max_total ?? ""} className={input} /></label>
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="exact" defaultChecked={r.show_exact_spots} />Mostrar cupos exactos</label>
            <p className="text-xs text-muted sm:col-span-5">El límite de seguridad no se puede superar ni con autorización de recepción.</p>
            <div className="sm:col-span-5">{Save}</div>
          </form>
        </Card>
      ))}
      {data.types.map((t) => (
        <Card key={t.id} title={`Tipo de reserva: ${t.name}`}>
          <form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
            const durations = s(f, "dur").split(",").map((x) => Number(x.trim())).filter((x) => x > 0);
            run(() => saveBookingType({ id: t.id, durations, slotInterval: Number(s(f, "slot")), hold: Number(s(f, "hold")), leadTime: Number(s(f, "lead")), maxDays: Number(s(f, "days")),
              maxChildren: Number(s(f, "maxc")), isPublic: f.get("public") === "on", active: f.get("active") === "on" })); }}>
            <label className="text-sm">Duraciones (min, separadas por coma)<input name="dur" defaultValue={t.durations.join(", ")} className={input} /></label>
            <label className="text-sm">Intervalo de horarios (min)<input name="slot" type="number" min={5} defaultValue={t.slot_interval_minutes} className={input} /></label>
            <label className="text-sm">Retención sin confirmar (min)<input name="hold" type="number" min={5} defaultValue={t.hold_minutes} className={input} /></label>
            <label className="text-sm">Anticipación mínima (min)<input name="lead" type="number" min={0} defaultValue={t.lead_time_minutes} className={input} /></label>
            <label className="text-sm">Días hacia adelante<input name="days" type="number" min={1} max={365} defaultValue={t.max_days_ahead} className={input} /></label>
            <label className="text-sm">Niños por reserva (máx.)<input name="maxc" type="number" min={1} defaultValue={t.max_children} className={input} /></label>
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="public" defaultChecked={t.public} />Reservable en la web</label>
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={t.active} />Activo</label>
            <div className="sm:col-span-4">{Save}</div>
          </form>
          <h3 className="mt-6 font-medium">Tarifas</h3>
          <ul className="mt-2 divide-y divide-line text-sm">
            {t.rates.map((r) => (
              <li key={r.id} className="py-2">
                <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const c = parseQ(s(f, "amt"));
                  if (c === null) { setMsg({ ok: false, text: "Revisa el monto." }); return; }
                  run(() => saveRate({ id: r.id, amountCents: c, active: f.get("active") === "on" }), "Tarifa guardada."); }}>
                  <span className="min-w-56 flex-1">{r.label}<span className="block text-xs text-muted">{RATE[r.kind] ?? r.kind} · {DAYS[r.days]}</span></span>
                  {r.is_demo && <Badge tone="warning">Monto de demostración</Badge>}
                  <label className="text-sm">Monto (Q)<input name="amt" inputMode="decimal" defaultValue={(r.amount_cents / 100).toFixed(2)} className="mt-1 block h-9 w-28 rounded-xl border border-line bg-warm-white px-3" /></label>
                  <label className="flex items-center gap-2 pb-2"><input type="checkbox" name="active" defaultChecked={r.active} />Activa</label>
                  <Button type="submit" size="sm" variant="secondary" loading={pending}>Guardar</Button>
                  <span className="sr-only">Actual {formatQ(r.amount_cents)}</span>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );

  if (tab === "operation") return (
    <div className="space-y-6">{status}
      <Card title="Pedidos por QR">
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
          save("ordering", { qr_mode: s(f, "mode"), require_acceptance: f.get("acc") === "on", max_orders_per_10min: Number(s(f, "max")) }); }}>
          <label className="text-sm">Modo<select name="mode" defaultValue={get<string>("ordering", "qr_mode") ?? "session"} className={input}>
            <option value="session">Requiere abrir la mesa (recomendado)</option><option value="open">Mesa siempre abierta</option></select></label>
          <label className="text-sm">Pedidos máx. por mesa cada 10 min<input name="max" type="number" min={1} max={50} defaultValue={get<number>("ordering", "max_orders_per_10min") ?? 6} className={input} /></label>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="acc" defaultChecked={get<boolean>("ordering", "require_acceptance")} />Mesero aprueba cada pedido</label>
          <div className="sm:col-span-3">{Save}</div>
        </form>
      </Card>
      <Card title="Caja">
        <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
          save("finance", { max_discount_percent: Number(s(f, "disc")), prices_include_tax: f.get("tax") === "on" }); }}>
          <label className="text-sm">Descuento máximo sin autorización (%)<input name="disc" type="number" min={0} max={100} defaultValue={get<number>("finance", "max_discount_percent") ?? 20} className={input} /></label>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="tax" defaultChecked={get<boolean>("finance", "prices_include_tax") ?? true} />Precios con IVA incluido</label>
          <div className="sm:col-span-3">{Save}</div>
        </form>
      </Card>
      <Card title="Inventario">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); save("inventory", { deduct_on: s(f, "on") }); }}>
          <label className="text-sm">Descontar existencias cuando el pedido está<select name="on" defaultValue={get<string>("inventory", "deduct_on") ?? "accepted"} className={input}>
            <option value="accepted">Aceptado</option><option value="ready">Listo</option><option value="delivered">Entregado</option></select></label>{Save}
        </form>
      </Card>
    </div>
  );

  return (
    <div className="space-y-3">{status}
      <p className="text-sm text-muted">Activa solo lo que el negocio realmente ofrece. “Pagos en línea” y “Notificaciones externas” requieren integraciones que aún no están conectadas.</p>
      <Card>
        <ul className="divide-y divide-line">
          {data.flags.map((f) => (
            <li key={f.key} className="flex items-center justify-between gap-3 py-3">
              <span><span className="font-medium">{f.description || f.key}</span><span className="block text-xs text-muted">{f.key}</span></span>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" role="switch" checked={f.enabled} disabled={pending} aria-label={f.description || f.key}
                onChange={(e) => run(() => setFlag({ key: f.key, enabled: e.target.checked }), `${f.description || f.key}: ${e.target.checked ? "activado" : "desactivado"}.`)} />{f.enabled ? "Activo" : "Inactivo"}</label>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

type Run = (fn: () => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>, ok?: string, after?: () => void) => void;
function HoursEditor({ data, today, run, pending, status }: { data: Data; today: string; run: Run; pending: boolean; status: React.ReactNode }) {
  const [rows, setRows] = useState(() => data.hours.filter((h) => !h.resource_id).map((h) => ({ weekday: h.weekday, open: h.open_time, close: h.close_time })));
  const [closed, setClosed] = useState(true);
  return (
    <div className="space-y-6">{status}
      <Card title="Horario de atención">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => saveHours({ rows }), "Horario guardado."); }}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const list = rows.map((r, i) => ({ ...r, i })).filter((r) => r.weekday === d);
            return (
              <div key={d} className="flex flex-wrap items-center gap-3 border-b border-line py-2 text-sm">
                <span className="w-24 font-medium">{WEEKDAYS.es[d]}</span>
                {list.length === 0 && <span className="text-muted">Cerrado</span>}
                {list.map((r) => (
                  <span key={r.i} className="flex items-center gap-1">
                    <input type="time" aria-label={`${WEEKDAYS.es[d]} abre`} value={r.open} onChange={(e) => setRows((x) => x.map((y, j) => (j === r.i ? { ...y, open: e.target.value } : y)))} className="h-9 rounded-lg border border-line bg-warm-white px-2" />
                    –<input type="time" aria-label={`${WEEKDAYS.es[d]} cierra`} value={r.close} onChange={(e) => setRows((x) => x.map((y, j) => (j === r.i ? { ...y, close: e.target.value } : y)))} className="h-9 rounded-lg border border-line bg-warm-white px-2" />
                    <Button type="button" size="sm" variant="ghost" aria-label="Quitar horario" onClick={() => setRows((x) => x.filter((_, j) => j !== r.i))}>×</Button>
                  </span>
                ))}
                <Button type="button" size="sm" variant="ghost" onClick={() => setRows((x) => [...x, { weekday: d, open: "09:00", close: "18:00" }])}>+ Horario</Button>
              </div>
            );
          })}
          <p className="text-xs text-muted">Este horario define la disponibilidad de reservas y lo que muestra el sitio.</p>
          <Button type="submit" size="sm" loading={pending}>Guardar horario</Button>
        </form>
      </Card>
      <Card title="Días especiales y cierres">
        <ul className="mb-4 divide-y divide-line text-sm">
          {data.special.map((x) => (
            <li key={x.id} className="flex items-center gap-3 py-2">
              <span className="flex-1">{fmtDate(`${x.day}T12:00:00-06:00`, "es", { dateStyle: "full" })} · {x.closed ? "Cerrado" : `${x.open_time} – ${x.close_time}`}{x.resource ? ` · ${x.resource}` : ""}{x.note ? ` · ${x.note}` : ""}</span>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => deleteSpecialHours({ id: x.id }), "Día especial eliminado.")}>Quitar</Button>
            </li>
          ))}
          {data.special.length === 0 && <li className="py-2 text-muted">Sin días especiales.</li>}
        </ul>
        <form className="grid gap-3 sm:grid-cols-5" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
          run(() => addSpecialHours({ day: s(f, "day"), closed, open: closed ? null : s(f, "open"), close: closed ? null : s(f, "close"), note: { es: s(f, "note"), en: "" }, resourceId: s(f, "res") || null }), "Día especial agregado.", () => form.reset()); }}>
          <label className="text-sm">Día<input name="day" type="date" required min={today} defaultValue={today} className={input} /></label>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} />Cerrado todo el día</label>
          {!closed && <><label className="text-sm">Abre<input name="open" type="time" defaultValue="09:00" className={input} /></label><label className="text-sm">Cierra<input name="close" type="time" defaultValue="14:00" className={input} /></label></>}
          <label className="text-sm">Aplica a<select name="res" className={input}><option value="">Todo el negocio</option>{data.resources.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="text-sm sm:col-span-4">Nota visible<input name="note" maxLength={200} placeholder="Feriado" className={input} /></label>
          <div className="sm:col-span-5"><Button type="submit" size="sm" loading={pending}>Agregar</Button></div>
        </form>
      </Card>
    </div>
  );
}
