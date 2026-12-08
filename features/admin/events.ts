import "server-only";
import { query, rpc, type DbContext } from "@/lib/db";

export interface InquiryRow {
  id: string; code: string; status: string; event_date: string; start_time: string; starts_at: string; guests: number; children: number; adults: number;
  contact_name: string; contact_phone: string; package_name: string | null; estimate_cents: number | null; quoted_total_cents: number | null;
  deposit_required_cents: number | null; paid_cents: number; is_demo: boolean; created_at: string;
}

export async function listInquiries(ctx: DbContext, b: string, f: { status?: string; when?: string; q?: string; page?: number }) {
  const page = Math.max(1, f.page ?? 1);
  const rows = await query<InquiryRow & { total: number }>(ctx, `
    select i.id, i.code, i.status, to_char(i.event_date, 'YYYY-MM-DD') as event_date, to_char(i.start_time, 'HH24:MI') as start_time, i.starts_at,
      i.guests, i.children, i.adults, i.contact_name, i.contact_phone, p.name->>'es' as package_name, i.estimate_cents, i.quoted_total_cents,
      i.deposit_required_cents, i.paid_cents, i.is_demo, i.created_at, count(*) over()::int as total
    from public.event_inquiries i left join public.event_packages p on p.id = i.package_id
    where i.business_id = $1 and ($2::text is null or i.status = $2)
      and (case $3::text when 'past' then i.ends_at < now() when 'all' then true else i.ends_at >= now() end)
      and ($4::text is null or i.code ilike '%' || $4 || '%' or i.contact_name ilike '%' || $4 || '%')
    order by case when $3::text = 'past' then extract(epoch from i.starts_at) * -1 else extract(epoch from i.starts_at) end
    limit 50 offset $5`, [b, f.status || null, f.when || null, f.q?.trim() || null, (page - 1) * 50]);
  return { rows, total: rows[0]?.total ?? 0, page };
}

export async function inquiryCounts(ctx: DbContext, b: string) {
  return query<{ status: string; n: number }>(ctx, `select status, count(*)::int as n from public.event_inquiries
    where business_id = $1 and ends_at >= now() group by status`, [b]);
}

export interface InquiryDetail extends InquiryRow {
  ends_at: string; duration_minutes: number; decoration_notes: string | null; notes: string | null; contact_email: string | null; internal_notes: string | null;
  cancel_reason: string | null; blocks_resource_keys: string[]; blocks_names: string | null; assigned_staff_id: string | null;
  items: { kind: string; label: Record<string, string>; quantity: number; unit_cents: number; total_cents: number }[];
  payments: { id: string; kind: string; amount_cents: number; method: string; reference: string | null; note: string | null; created_at: string; actor: string | null }[];
  tasks: { id: string; title: string; due_at: string | null; done: boolean }[];
  history: { from_status: string | null; to_status: string; reason: string | null; created_at: string; actor: string | null }[];
}

export async function getInquiry(ctx: DbContext, b: string, id: string) {
  const [rows, staff] = await Promise.all([
    query<InquiryDetail>(ctx, `
      select i.id, i.code, i.status, to_char(i.event_date, 'YYYY-MM-DD') as event_date, to_char(i.start_time, 'HH24:MI') as start_time, i.starts_at, i.ends_at,
        i.duration_minutes, i.guests, i.children, i.adults, i.contact_name, i.contact_phone, i.contact_email, p.name->>'es' as package_name,
        i.estimate_cents, i.quoted_total_cents, i.deposit_required_cents, i.paid_cents, i.is_demo, i.created_at, i.decoration_notes, i.notes,
        i.internal_notes, i.cancel_reason, i.blocks_resource_keys, i.assigned_staff_id,
        (select string_agg(br.name->>'es', ', ') from public.bookable_resources br where br.business_id = i.business_id and br.key = any(i.blocks_resource_keys)) as blocks_names,
        coalesce((select jsonb_agg(jsonb_build_object('kind', q.kind, 'label', q.label, 'quantity', q.quantity, 'unit_cents', q.unit_cents, 'total_cents', q.total_cents))
          from public.event_quote_items q where q.inquiry_id = i.id), '[]') as items,
        coalesce((select jsonb_agg(jsonb_build_object('id', ep.id, 'kind', ep.kind, 'amount_cents', ep.amount_cents, 'method', ep.method, 'reference', ep.reference,
          'note', ep.note, 'created_at', ep.created_at, 'actor', pr.full_name) order by ep.created_at)
          from public.event_payments ep left join public.profiles pr on pr.id = ep.created_by where ep.inquiry_id = i.id), '[]') as payments,
        coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'due_at', t.due_at, 'done', t.done) order by t.done, t.due_at nulls last, t.created_at)
          from public.event_tasks t where t.inquiry_id = i.id), '[]') as tasks,
        coalesce((select jsonb_agg(jsonb_build_object('from_status', h.from_status, 'to_status', h.to_status, 'reason', h.reason, 'created_at', h.created_at,
          'actor', pr.full_name) order by h.created_at desc) from public.event_inquiry_history h left join public.profiles pr on pr.id = h.actor_user_id
          where h.inquiry_id = i.id), '[]') as history
      from public.event_inquiries i left join public.event_packages p on p.id = i.package_id
      where i.id = $1 and i.business_id = $2`, [id, b]),
    query<{ id: string; name: string }>(ctx, `select s.id, coalesce(nullif(p.full_name, ''), s.display_name) as name from public.staff_members s
      left join public.profiles p on p.id = s.user_id where s.business_id = $1 and s.active order by 2`, [b]),
  ]);
  const inquiry = rows[0] ?? null;
  const conflicts = inquiry && !["cancelled", "done"].includes(inquiry.status)
    ? await rpc<{ reservations: { id: string; code: string; status: string; start_at: string; contact_name: string }[]; events: { id: string; code: string; status: string }[] }>(ctx, "public.event_conflicts", [id])
    : null;
  return { inquiry, staff, conflicts };
}

export interface PackageRow {
  id: string; slug: string; name_es: string; name_en: string; desc_es: string; desc_en: string; base_price_cents: number | null; deposit_bps: number | null;
  duration_minutes: number; children_included: number | null; adults_included: number | null; extra_child_cents: number | null; extra_adult_cents: number | null;
  includes: { es: string; en?: string }[]; restrictions_es: string; restrictions_en: string; blocks_resource_keys: string[]; sort_order: number; status: string; is_demo: boolean;
}
export interface ExtraRow { id: string; name_es: string; name_en: string; desc_es: string; desc_en: string; price_cents: number | null; pricing: string; active: boolean; sort_order: number; is_demo: boolean }

export async function listPackages(ctx: DbContext, b: string) {
  const [packages, extras, resources] = await Promise.all([
    query<PackageRow>(ctx, `select id, slug, name->>'es' as name_es, coalesce(name->>'en', '') as name_en, coalesce(description->>'es', '') as desc_es,
        coalesce(description->>'en', '') as desc_en, base_price_cents, deposit_bps, duration_minutes, children_included, adults_included, extra_child_cents,
        extra_adult_cents, includes, coalesce(restrictions->>'es', '') as restrictions_es, coalesce(restrictions->>'en', '') as restrictions_en,
        blocks_resource_keys, sort_order, status, is_demo
      from public.event_packages where business_id = $1 order by status = 'archived', sort_order`, [b]),
    query<ExtraRow>(ctx, `select id, name->>'es' as name_es, coalesce(name->>'en', '') as name_en, coalesce(description->>'es', '') as desc_es,
        coalesce(description->>'en', '') as desc_en, price_cents, pricing, active, sort_order, is_demo
      from public.event_extras where business_id = $1 order by active desc, sort_order`, [b]),
    query<{ key: string; name: string }>(ctx, "select key, name->>'es' as name from public.bookable_resources where business_id = $1 and active order by key", [b]),
  ]);
  return { packages, extras, resources };
}

export interface WorkshopRow {
  id: string; slug: string; title_es: string; title_en: string; desc_es: string; desc_en: string; starts_at: string; ends_at: string; price_cents: number | null;
  capacity: number | null; status: string; blocks_playroom: boolean; is_demo: boolean; taken: number;
  registrations: { id: string; code: string; contact_name: string; contact_phone: string; spots: number; status: string; notes: string | null; created_at: string }[];
}

export async function listWorkshops(ctx: DbContext, b: string, past: boolean) {
  return query<WorkshopRow>(ctx, `select e.id, e.slug, e.title->>'es' as title_es, coalesce(e.title->>'en', '') as title_en, coalesce(e.description->>'es', '') as desc_es,
      coalesce(e.description->>'en', '') as desc_en, e.starts_at, e.ends_at, e.price_cents, e.capacity, e.status, e.blocks_playroom, e.is_demo,
      coalesce((select sum(r.spots)::int from public.event_registrations r where r.public_event_id = e.id and r.status in ('pending','confirmed','attended')), 0) as taken,
      coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'code', r.code, 'contact_name', r.contact_name, 'contact_phone', r.contact_phone, 'spots', r.spots,
        'status', r.status, 'notes', r.notes, 'created_at', r.created_at) order by r.created_at) from public.event_registrations r where r.public_event_id = e.id), '[]') as registrations
    from public.public_events e where e.business_id = $1 and (case when $2 then e.ends_at < now() else e.ends_at >= now() end)
    order by e.starts_at ${past ? "desc" : "asc"} limit 50`, [b, past]);
}
