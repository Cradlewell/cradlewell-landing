-- People can message with a WhatsApp username and no phone number. Meta then sends a
-- user ID instead (e.g. IN.13491208655302741918). Their chat and lead are kept under that
-- ID in the phone columns until the number is known; then the chat moves to the number.
-- Run BEFORE deploying the code that calls it. Additive, safe to run more than once.

create or replace function public.wa_move_chat(p_old text, p_new text)
returns void
language plpgsql
set search_path = public
as $$
begin
  if p_old = p_new or coalesce(p_new, '') = '' then return; end if;
  -- received_at: so every open inbox loads the moved messages again
  update whatsapp_messages set wa_phone = p_new, received_at = now() where wa_phone = p_old;
  if exists (select 1 from whatsapp_sessions where wa_phone = p_new) then
    -- A STOP under either one stays a STOP
    update whatsapp_sessions set step = 'opted_out', updated_at = now()
    where wa_phone = p_new and exists (select 1 from whatsapp_sessions where wa_phone = p_old and step = 'opted_out');
    delete from whatsapp_sessions where wa_phone = p_old;
  else
    update whatsapp_sessions set wa_phone = p_new where wa_phone = p_old;
  end if;
end $$;

-- The team types the number into the lead, or WhatsApp starts sending it: bring the chat along
create or replace function public.leads_wa_number_known()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  perform wa_move_chat(old.phone, case when new.phone ~ '^\d{10}$' then '91' || new.phone else new.phone end);
  return new;
end $$;

create or replace trigger leads_wa_number_known
after update of phone on public.leads
for each row
when (old.phone ~ '^[A-Z]{2}\.' and new.phone is distinct from old.phone)
execute function public.leads_wa_number_known();

revoke all on function public.wa_move_chat(text, text) from public, anon, authenticated;
revoke all on function public.leads_wa_number_known() from public, anon, authenticated;
grant execute on function public.wa_move_chat(text, text) to service_role;
