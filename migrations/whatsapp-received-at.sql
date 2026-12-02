-- When the server stored each WhatsApp message. The CRM inbox asks for "what's new"
-- by this time. created_at is when the customer sent it, which can be minutes or hours
-- earlier (phone offline, Meta retrying), so polling by created_at skipped messages.
-- Additive: older code ignores the column. Safe to run more than once.

alter table public.whatsapp_messages add column if not exists received_at timestamptz;
update public.whatsapp_messages set received_at = coalesce(created_at, now()) where received_at is null;
alter table public.whatsapp_messages
  alter column received_at set default now(),
  alter column received_at set not null;
create index if not exists whatsapp_messages_received_at_idx on public.whatsapp_messages (received_at);
