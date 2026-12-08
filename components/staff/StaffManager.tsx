"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, Table, td } from "@/components/staff/ui";
import { staffError } from "@/components/staff/errors";
import { inviteMember, saveRole, setMemberRoles, updateMember } from "@/features/admin/staff-actions";
import { fmtDate } from "@/lib/dates";

type Member = { id: string; display_name: string; email: string | null; active: boolean; mfa_required: boolean; created_at: string; roles: string[] };
type Role = { id: string; key: string; name: string; is_owner: boolean; is_system: boolean; perms: string[] };
type Perm = { key: string; module: string; description: string };
const input = "mt-1 block h-10 w-full rounded-xl border border-line bg-warm-white px-3";

export function StaffManager({ members, roles, perms, me, isOwner, canInvite }: { members: Member[]; roles: Role[]; perms: Perm[]; me: string; isOwner: boolean; canInvite: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; fields?: Record<string, string> }>, ok: string) => start(async () => {
    const r = await fn(); setMsg(r.ok ? { ok: true, text: ok } : { ok: false, text: staffError(r.fields ? Object.values(r.fields)[0] : r.error) }); if (r.ok) setEdit(null);
  });
  const roleName = (k: string) => roles.find((r) => r.key === k)?.name ?? k;
  const assignable = roles.filter((r) => isOwner || !r.is_owner);
  const modules = Array.from(new Set(perms.map((p) => p.module)));

  const roleForm = (r: Role | null) => (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
      run(() => saveRole({ id: r?.id ?? null, key: r?.key ?? String(f.get("key")), name: String(f.get("name")), perms: f.getAll("perm").map(String) }), "Rol guardado."); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Nombre<input name="name" required maxLength={60} defaultValue={r?.name} className={input} /></label>
        {!r && <label className="text-sm">Clave (minúsculas)<input name="key" required pattern="[a-z_]{2,40}" placeholder="anfitriona" className={input} /></label>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map((m) => (
          <fieldset key={m} className="text-sm"><legend className="mb-1 font-medium capitalize">{m}</legend>
            {perms.filter((p) => p.module === m).map((p) => <label key={p.key} className="flex items-start gap-2 py-0.5"><input type="checkbox" name="perm" value={p.key} defaultChecked={r?.perms.includes(p.key)} className="mt-1" />{p.description}</label>)}
          </fieldset>
        ))}
      </div>
      <div className="flex gap-2"><Button type="submit" size="sm" loading={pending}>Guardar rol</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
    </form>
  );

  return (
    <div className="space-y-8">
      <p role="status" aria-live="polite" className={msg ? `rounded-xl p-3 text-sm ${msg.ok ? "bg-[#e5efe3] text-success" : "bg-[#f6e1de] text-danger"}` : "sr-only"}>{msg?.text}</p>
      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="font-display text-2xl">Equipo</h2>{edit !== "invite" && <Button size="sm" variant="secondary" onClick={() => setEdit("invite")}>Invitar persona</Button>}</div>
        {edit === "invite" && (
          <Card title="Invitar al equipo">
            {!canInvite && <p className="mb-3 rounded-xl bg-[#f8ecd2] p-3 text-sm text-warning">Las invitaciones por correo se activan al conectar Supabase (clave secreta solo en el servidor). En modo demostración se usan las cuentas de prueba.</p>}
            <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget);
              run(() => inviteMember({ email: String(f.get("email")), displayName: String(f.get("name")), roles: f.getAll("role").map(String) }), "Invitación enviada."); }}>
              <label className="text-sm">Correo<input name="email" type="email" required className={input} /></label>
              <label className="text-sm">Nombre visible<input name="name" required maxLength={80} className={input} /></label>
              <fieldset className="text-sm"><legend>Roles</legend><div className="mt-1 flex flex-wrap gap-3">{assignable.map((r) => <label key={r.key} className="flex items-center gap-1.5"><input type="checkbox" name="role" value={r.key} />{r.name}</label>)}</div></fieldset>
              <div className="flex gap-2 sm:col-span-3"><Button type="submit" size="sm" loading={pending} disabled={!canInvite}>Enviar invitación</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
            </form>
          </Card>
        )}
        <Table head={["Persona", "Roles", "Desde", "Estado", ""]}>
          {members.map((m) => edit === m.id ? (
            <tr key={m.id}><td colSpan={5} className="p-4">
              <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const rs = f.getAll("role").map(String);
                start(async () => {
                  const a = await updateMember({ id: m.id, displayName: String(f.get("name")), active: f.get("active") === "on", mfaRequired: f.get("mfa") === "on" });
                  const b = a.ok && isOwner ? await setMemberRoles({ id: m.id, roles: rs }) : a;
                  setMsg(b.ok ? { ok: true, text: "Persona actualizada." } : { ok: false, text: staffError(b.error) }); if (b.ok) setEdit(null);
                }); }}>
                <label className="text-sm">Nombre visible<input name="name" required maxLength={80} defaultValue={m.display_name} className={input} /></label>
                <fieldset className="text-sm sm:col-span-2" disabled={!isOwner}><legend>Roles {!isOwner && "(solo el propietario los cambia)"}</legend>
                  <div className="mt-1 flex flex-wrap gap-3">{assignable.map((r) => <label key={r.key} className="flex items-center gap-1.5"><input type="checkbox" name="role" value={r.key} defaultChecked={m.roles.includes(r.key)} />{r.name}</label>)}</div></fieldset>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={m.active} />Activo</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="mfa" defaultChecked={m.mfa_required} />Exigir verificación en dos pasos <span className="text-xs text-muted">(se aplicará al conectar Supabase; aún no se exige)</span></label>
                <div className="flex gap-2 sm:col-span-3"><Button type="submit" size="sm" loading={pending}>Guardar</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button></div>
              </form>
            </td></tr>
          ) : (
            <tr key={m.id} className={m.active ? "" : "text-muted"}>
              <td className={td}>{m.display_name}{m.id === me && <span className="ml-2"><Badge tone="sage">Tú</Badge></span>}{m.email && <span className="block text-xs text-muted">{m.email}</span>}</td>
              <td className={td}>{m.roles.map(roleName).join(", ") || "—"}</td>
              <td className={td}>{fmtDate(m.created_at, "es", { dateStyle: "medium" })}</td>
              <td className={td}>{m.active ? <Badge tone="success">Activo</Badge> : <Badge>Inactivo</Badge>}{m.mfa_required && <span className="ml-1"><Badge tone="info">2 pasos</Badge></span>}</td>
              <td className={`${td} text-right`}>{m.id !== me && <Button size="sm" variant="ghost" onClick={() => setEdit(m.id)}>Editar</Button>}</td>
            </tr>
          ))}
        </Table>
      </section>
      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="font-display text-2xl">Roles y permisos</h2>{isOwner && edit !== "role:new" && <Button size="sm" variant="secondary" onClick={() => setEdit("role:new")}>Nuevo rol</Button>}</div>
        {edit === "role:new" && <Card>{roleForm(null)}</Card>}
        {roles.map((r) => (
          <Card key={r.id}>
            {edit === `role:${r.id}` ? roleForm(r) : (
              <div className="flex flex-wrap items-start gap-3">
                <div className="flex-1"><h3 className="flex items-center gap-2 font-medium">{r.name}{r.is_owner && <Badge tone="honey">Acceso total</Badge>}{!r.is_system && <Badge>Personalizado</Badge>}</h3>
                  <p className="text-xs text-muted">{r.is_owner ? "Todos los permisos." : r.perms.map((k) => perms.find((p) => p.key === k)?.description ?? k).join(" · ") || "Sin permisos"}</p></div>
                {isOwner && !r.is_owner && <Button size="sm" variant="ghost" onClick={() => setEdit(`role:${r.id}`)}>Editar</Button>}
              </div>
            )}
          </Card>
        ))}
      </section>
    </div>
  );
}
