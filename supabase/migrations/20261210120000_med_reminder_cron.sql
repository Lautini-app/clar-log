-- Medikamenten-Push: ruft send-med-reminders alle 5 Minuten auf.
-- Voraussetzung (einmalig, NICHT im Repo):
--   select vault.create_secret('<zufälliger String>', 'med_reminder_cron_secret');
--   Gleichen String als Edge-Function-Secret CRON_SECRET setzen.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('send-med-reminders')
where exists (select 1 from cron.job where jobname = 'send-med-reminders');

select cron.schedule(
  'send-med-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://cgwpzpnklxphqxlixtva.supabase.co/functions/v1/send-med-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'med_reminder_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
