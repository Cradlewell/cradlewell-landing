-- Merge button: one family with two phone numbers becomes one lead.
-- Moves every record of the removed lead to the kept one and keeps a copy of the removed
-- lead in crm_merged_leads. One transaction: if any step fails, nothing changes.
-- Additive: nothing existing is changed by running this file. Run BEFORE deploying the code
-- that calls it. Safe to run more than once.

create table if not exists public.crm_merged_leads (
  id text primary key,                        -- the removed lead's id
  kept_id text not null,
  lead jsonb not null,                        -- the removed lead, as it was
  kept_before jsonb not null,                 -- the kept lead, as it was before the merge
  events jsonb not null default '[]'::jsonb,  -- the removed lead's history
  moved jsonb not null default '{}'::jsonb,   -- ids of the records that moved, by table
  merged_by text,
  merged_at timestamptz not null default now()
);
alter table public.crm_merged_leads enable row level security;
revoke all on public.crm_merged_leads from public, anon, authenticated;
grant all on public.crm_merged_leads to service_role;

-- p_row / p_set / p_unset: what changes on the kept lead (worked out in src/components/crm-v2/merge-leads.js)
-- p_gone_meta, p_keep_phone, p_gone_phone: what that was worked out from
-- p_keep_events / p_gone_events: the history to use for a lead with none saved yet
create or replace function public.crm_merge_leads(
  p_keep text, p_gone text, p_keep_phone text, p_gone_phone text, p_gone_meta jsonb,
  p_row jsonb, p_set jsonb, p_unset text[],
  p_keep_events jsonb, p_gone_events jsonb, p_note jsonb, p_by text
) returns void
language plpgsql
set search_path = public
as $$
declare
  k leads; g leads; r leads;
  t text; ids jsonb; v_moved jsonb := '{}'::jsonb;
  v_keep_events jsonb; v_gone_events jsonb;
begin
  if p_keep = p_gone then raise exception 'cx:Pick two different leads.'; end if;
  perform 1 from leads where id in (p_keep, p_gone) order by id for update;
  select * into k from leads where id = p_keep;
  select * into g from leads where id = p_gone;
  if k.id is null or g.id is null then raise exception 'cx:One of these leads was just removed. Nothing was changed.'; end if;
  if k.phone <> p_keep_phone or g.phone <> p_gone_phone or g.meta is distinct from p_gone_meta then
    raise exception 'cx:One of these leads was just updated. Nothing was changed; try again.';
  end if;
  -- The operations CRM keeps one caregiver plan per customer
  if (select count(*) from ops_customer_state where lead_id in (p_keep, p_gone)) > 1 then
    raise exception 'cx:Both have a caregiver plan in the operations CRM, so they can''t be merged.';
  end if;

  select events into v_keep_events from crm_timelines where lead_id = p_keep for update;
  select events into v_gone_events from crm_timelines where lead_id = p_gone for update;
  v_keep_events := coalesce(v_keep_events, p_keep_events, '[]'::jsonb);
  v_gone_events := coalesce(v_gone_events, p_gone_events, '[]'::jsonb);

  -- A paid customer has no sales follow-ups left to do: the other lead's are closed, as when a lead is won
  if k.stage = 'Won' and g.stage <> 'Won' then
    update followups
    set completed = true, completed_at = now(),
        meta = meta || jsonb_build_object('status', 'cancelled', 'closedBy', 'Won')
    where lead_id = p_gone and completed is not true and coalesce(meta->>'type', type) <> 'Payment';
  end if;

  foreach t in array array['followups', 'quotations', 'closures', 'activity_logs', 'crm_consults', 'crm_services', 'crm_bookings', 'crm_payments'] loop
    execute format('with m as (update %I set lead_id = $1 where lead_id = $2 returning id) select jsonb_agg(id) from m', t)
      into ids using p_keep, p_gone;
    if ids is not null then v_moved := v_moved || jsonb_build_object(t, ids); end if;
  end loop;
  update ops_customer_state set lead_id = p_keep where lead_id = p_gone;
  if found then v_moved := v_moved || jsonb_build_object('ops_customer_state', jsonb_build_array(p_gone)); end if;

  insert into crm_merged_leads (id, kept_id, lead, kept_before, events, moved, merged_by)
  values (p_gone, p_keep, to_jsonb(g), to_jsonb(k), v_gone_events, v_moved, p_by);

  insert into crm_timelines (lead_id, events, updated_at)
  select p_keep, jsonb_agg(e order by e->'at'->>'$d' desc nulls last), now()
  from jsonb_array_elements(jsonb_build_array(p_note) || v_keep_events || v_gone_events) e
  on conflict (lead_id) do update set events = excluded.events, updated_at = excluded.updated_at;

  delete from leads where id = p_gone; -- first, so the kept lead can take its number

  r := jsonb_populate_record(k, coalesce(p_row, '{}'::jsonb));
  update leads set
    name = r.name, phone = r.phone, whatsapp = r.whatsapp, source = r.source, lead_date = r.lead_date,
    service_required = r.service_required, baby_status = r.baby_status, hospital_name = r.hospital_name,
    zone = r.zone, address = r.address, preferred_shift = r.preferred_shift, shift_hours_count = r.shift_hours_count,
    care_start_date = r.care_start_date, service_days = r.service_days, notes = r.notes, owner = r.owner,
    last_activity_at = r.last_activity_at, created_at = r.created_at,
    home_lat = case when k.home_lat is null or k.home_lng is null then g.home_lat else k.home_lat end,
    home_lng = case when k.home_lat is null or k.home_lng is null then g.home_lng else k.home_lng end,
    meta = (k.meta || coalesce(p_set, '{}'::jsonb)) - coalesce(p_unset, '{}'::text[])
  where id = p_keep;
end $$;

revoke all on function public.crm_merge_leads(text, text, text, text, jsonb, jsonb, jsonb, text[], jsonb, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.crm_merge_leads(text, text, text, text, jsonb, jsonb, jsonb, text[], jsonb, jsonb, jsonb, text) to service_role;
