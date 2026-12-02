-- Lock the WhatsApp tables. Without row level security, anyone holding the public
-- (anon) key could read every customer chat and change opt-outs. This app reads and
-- writes them with the service role key, which RLS does not apply to, so nothing
-- here changes for the website, the webhook or the CRM.
-- Before running: make sure no other app reads these tables from a browser.
-- Safe to run more than once.

alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_sessions enable row level security;
alter table public.whatsapp_events enable row level security;
