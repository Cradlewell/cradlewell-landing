-- Changes a lead's meta in one step inside the database: sets the given keys and
-- removes the listed ones. The CRM and the WhatsApp webhook used to read meta, change
-- it in code and write all of it back, so when both saved at the same moment one
-- overwrote the other (e.g. a customer's "needs reply" flag vanished).
-- Run BEFORE deploying the code that calls it. Safe to run more than once.

create or replace function public.merge_lead_meta(p_id text, p_set jsonb, p_unset text[])
returns void
language sql
set search_path = public
as $$
  update public.leads
  set meta = (coalesce(meta, '{}'::jsonb) || coalesce(p_set, '{}'::jsonb)) - coalesce(p_unset, '{}'::text[])
  where id = p_id;
$$;

revoke all on function public.merge_lead_meta(text, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.merge_lead_meta(text, jsonb, text[]) to service_role;
