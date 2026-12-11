-- EXAMPLE ONLY. Schedules the shopping push job (cart reminders, back-in-stock alerts) every 15 minutes with pg_cron
-- and pg_net (vercel.json only runs the daily job), so the database calls the API.
--
-- Before running it in the Supabase SQL editor:
--   1. Replace <CRON_SECRET> below BY HAND with the CRON_SECRET set in Vercel. Do it in the SQL editor only.
--   2. Do NOT save the real secret in this file and NEVER commit this file with it. This copy must keep the placeholder.
--   3. Run supabase/migrations/20261212090000_push_notifications.sql first.
-- Running it again replaces the schedule (same job name). To stop it: select cron.unschedule('clara-notifications');

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'clara-notifications',
  '*/15 * * * *',
  $$
  select net.http_get(
    url := 'https://www.claraskin.ai/api/v1/cron/notifications',
    headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>'),
    timeout_milliseconds := 55000
  );
  $$
);
