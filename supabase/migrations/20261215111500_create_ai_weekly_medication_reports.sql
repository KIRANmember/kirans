create table if not exists public.weekly_report_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  recipient_email text not null,
  enabled boolean not null default false,
  day_of_week smallint not null default 1 check (day_of_week between 0 and 6),
  send_hour smallint not null default 9 check (send_hour between 0 and 23),
  timezone text not null default 'Asia/Kolkata',
  consent_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint weekly_report_recipient_email_check check (recipient_email ~* '^[A-Z0-9.!#$%&''*+/=?^_\x60{|}~-]+@[A-Z0-9-]+(\.[A-Z0-9-]+)+$')
);
alter table public.weekly_report_preferences enable row level security;
drop policy if exists "Users manage their own weekly report preferences" on public.weekly_report_preferences;
create policy "Users manage their own weekly report preferences" on public.weekly_report_preferences for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.weekly_report_preferences to authenticated;
grant all on public.weekly_report_preferences to service_role;
create table if not exists public.weekly_report_deliveries (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, week_start date not null, recipient_email text not null,
 status text not null default 'processing' check (status in ('processing','sent','failed')), report_subject text, provider_message_id text, error_message text,
 sent_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(user_id,week_start)
);
alter table public.weekly_report_deliveries enable row level security;
drop policy if exists "Users view their own weekly report deliveries" on public.weekly_report_deliveries;
create policy "Users view their own weekly report deliveries" on public.weekly_report_deliveries for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.weekly_report_deliveries to authenticated;
grant all on public.weekly_report_deliveries to service_role;
create table if not exists public.weekly_report_cron_auth (id boolean primary key default true check(id), token text not null);
alter table public.weekly_report_cron_auth enable row level security;
revoke all on public.weekly_report_cron_auth from anon, authenticated;
grant all on public.weekly_report_cron_auth to service_role;
do $$
declare v_token text;
begin
 insert into public.weekly_report_cron_auth(id,token) values(true,encode(gen_random_bytes(32),'hex')) on conflict(id) do update set token=excluded.token returning token into v_token;
 perform cron.schedule('memorymate-weekly-ai-reports','0 * * * *',
  format($job$select net.http_post(url := 'https://qydzagiriwfqnamyysvz.supabase.co/functions/v1/weekly-ai-report', headers := jsonb_build_object('Content-Type','application/json','apikey','sb_publishable_w2Tx3HGBdB8pl4EUmhmpWg_MpQLrZA8','x-cron-token',%L), body := '{}'::jsonb, timeout_milliseconds := 120000);$job$,v_token));
end $$;
