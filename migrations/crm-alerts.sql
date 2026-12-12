-- WhatsApp alerts to the owner: every 15 minutes the database asks the site to check
-- for new leads nobody contacted and customers waiting for a reply
-- (src/app/api/alerts/route.ts). Done here because a Vercel cron on this plan runs once a day.
-- Quiet hours and "send each alert once" are the site's job; this only knocks.
-- Undo: select cron.unschedule('crm-alerts');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'crm-alerts',
  '*/15 * * * *',
  $$select net.http_get('https://www.cradlewell.com/api/alerts', timeout_milliseconds := 60000)$$
);
