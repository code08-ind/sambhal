-- Metrics and health (docs/04_SYSTEM_DESIGN.md section 7). Counts only: nothing here is about a person.

-- One number a day for each name, kept for good, to see how Sambhal grows and what fails
create table public.daily_metrics (
  day   date   not null,
  name  text   not null,
  value bigint not null,
  primary key (day, name)
);
alter table public.daily_metrics enable row level security;  -- server only
revoke all on public.daily_metrics from public, anon, authenticated;

-- Writes one day's numbers (a day in India). Running it again for the same day replaces them.
create or replace function public.record_metrics(d date default (now() at time zone 'Asia/Kolkata')::date - 1)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a timestamptz := d::timestamp at time zone 'Asia/Kolkata';
  b timestamptz := (d + 1)::timestamp at time zone 'Asia/Kolkata';
begin
  insert into public.daily_metrics (day, name, value)
  select d, m.name, m.value from (values
    -- People
    ('accounts',            (select count(*) from public.profiles where deleted_at is null)),
    ('accounts_new',        (select count(*) from public.profiles where created_at >= a and created_at < b)),
    ('accounts_leaving',    (select count(*) from public.profiles where deleted_at is not null)),
    -- Seen since: a phone says so each time it syncs, so this is right only for the last days
    ('active_1_day',        (select count(distinct user_id) from public.devices where last_seen_at >= b - interval '1 day')),
    ('active_30_days',      (select count(distinct user_id) from public.devices where last_seen_at >= b - interval '30 days')),
    ('waitlist',            (select count(*) from public.waitlist)),
    ('family_vaults',       (select count(*) from public.vaults where kind = 'family' and deleted_at is null)),
    -- What they do
    ('items',               (select count(*) from public.items where deleted_at is null)),
    ('documents',           (select count(*) from public.documents where deleted_at is null)),
    ('items_new',           (select count(*) from public.items where created_at >= a and created_at < b)),
    ('items_from_bills_new',(select count(*) from public.items where created_at >= a and created_at < b and source <> 'manual')),
    ('documents_new',       (select count(*) from public.documents where created_at >= a and created_at < b)),
    ('renewals_new',        (select count(*) from public.renewals where created_at >= a and created_at < b)),
    ('claims_new',          (select count(*) from public.claims where created_at >= a and created_at < b)),
    ('bills_forwarded_new', (select count(*) from public.forwarded_bills where received_at >= a and received_at < b)),
    ('feedback_new',        (select count(*) from public.feedback where created_at >= a and created_at < b)),
    -- Whether the machinery works
    ('reminders_sent',      (select count(*) from public.reminders where state = 'sent' and sent_at >= a and sent_at < b)),
    ('reminders_not_sent',  (select count(*) from public.reminders where state = 'scheduled' and fire_at >= a and fire_at < b)),
    ('files_failed',        (select count(*) from public.documents where upload_state = 'failed' and deleted_at is null)),
    ('files_to_delete',     (select count(*) from public.files_to_delete)),
    -- Room and cost
    ('ai_calls_month',      (select coalesce(sum(value), 0) from public.usage_counters
                               where metric in ('ai_extract', 'ai_qa') and month = date_trunc('month', d)::date)),
    ('places_calls_month',  (select coalesce(sum(value), 0) from public.usage_counters
                               where metric = 'places' and month = date_trunc('month', d)::date)),
    ('file_bytes',          (select coalesce(sum(bytes), 0) from public.documents
                               where upload_state = 'uploaded' and deleted_at is null)),
    ('database_bytes',      pg_catalog.pg_database_size(pg_catalog.current_database()))
  ) m (name, value)
  on conflict (day, name) do update set value = excluded.value;
end $$;

-- What somebody should look at now, one line each; nothing when all is well (health.yml, every hour).
-- cron and net keep their own records: a job that fails, or a function that answers an error, shows here.
create or replace function public.health_problems() returns setof text
language plpgsql security definer set search_path = '' as $$
begin
  return query
  select 'The nightly purge has not run for a day' where not exists
    (select 1 from public.purge_runs where ran_at > now() - interval '26 hours')
  union all
  select 'The last purge could not erase ' || r.failed || ' account(s)' from
    (select p.failed from public.purge_runs p order by p.id desc limit 1) r where r.failed > 0
  union all
  select 'The daily metrics were not written' where not exists
    (select 1 from public.daily_metrics where day >= (now() at time zone 'Asia/Kolkata')::date - 2)
  union all
  select count(*) || ' reminders were not sent today' from public.reminders
    where state = 'scheduled' and fire_at between now() - interval '1 day' and now() - interval '3 hours'
    having count(*) > 0
  union all
  select count(*) || ' files have waited two days to be deleted' from public.files_to_delete
    where created_at < now() - interval '2 days' having count(*) > 0
  union all
  select 'The job "' || j.jobname || '" failed ' || count(*) || ' time(s) in the last 2 hours'
    from cron.job_run_details d join cron.job j on j.jobid = d.jobid
    where d.status = 'failed' and d.start_time > now() - interval '2 hours' group by j.jobname
  union all
  select count(*) || ' calls from the database to the functions failed in the last 2 hours'
    from net._http_response r
    where r.created > now() - interval '2 hours' and (r.timed_out or r.error_msg is not null or r.status_code >= 400)
    having count(*) > 0
  union all
  select 'The database is ' || pg_catalog.pg_size_pretty(s.size) || ' of the free plan''s 500 MB'
    from (select pg_catalog.pg_database_size(pg_catalog.current_database()) size) s where s.size > 400 * 1024 * 1024
  union all
  select m.value || ' people used the app in 30 days: the free plan ends at 50,000' from
    (select value from public.daily_metrics where name = 'active_30_days' order by day desc limit 1) m
    where m.value > 40000;
end $$;

revoke all on function public.record_metrics(date), public.health_problems() from public, anon, authenticated;

-- 03:45 in India, after the purge
select cron.schedule('metrics', '15 22 * * *', 'select public.record_metrics()');
-- Cron writes down every run and never clears it
select cron.schedule('cron-history', '45 22 * * *',
  $$delete from cron.job_run_details where start_time < now() - interval '14 days'$$);
