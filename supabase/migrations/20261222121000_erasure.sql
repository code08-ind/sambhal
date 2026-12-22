-- What an erased account left behind, and a purge where one problem can't undo the rest.

-- Supabase writes every log-in to auth.audit_log_entries, with the person's email or phone number, and
-- deleting the user leaves them there. (A hosted project can be set to keep that log elsewhere: the table is
-- then empty and this does nothing.) Never stops an erasure: purge() has a step on the same table, so a
-- refusal shows up there.
create function public.erase_login_history(uid uuid) returns void
language plpgsql set search_path = '' as $$
begin
  delete from auth.audit_log_entries e
    where e.payload->>'actor_id' = uid::text or e.payload->'traits'->>'user_id' = uid::text;
exception when others then
  raise warning 'erase_login_history: %', sqlstate;
end $$;
revoke all on function public.erase_login_history(uuid) from public, anon, authenticated;

-- After the login itself is gone, whichever way that happens
create function public.after_user_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.erase_login_history(old.id);
  return null;
end $$;
revoke all on function public.after_user_deleted() from public, anon, authenticated;
create trigger erase_login_history after delete on auth.users
  for each row execute function public.after_user_deleted();

-- Steps of the last run that failed, by name
alter table public.purge_runs add column problems text[] not null default '{}';

-- As before, but each step stands alone. An error in one used to undo the whole run, erased accounts too.
create or replace function public.purge() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
  step record;
  done int := 0;
  failed int := 0;
  blanked int := 0;
  problems text[] := '{}'::text[];
begin
  -- A day early: "within 30 days" holds whatever the hour, and sign-in is still blocked (account-delete)
  for uid in select p.id from public.profiles p where p.deleted_at < now() - interval '29 days' loop
    begin
      perform public.erase_account(uid);
      done := done + 1;
    exception when others then  -- one problem account must not stop the rest; tried again tomorrow
      failed := failed + 1;
      raise warning 'purge: an account could not be erased (%)', sqlstate;
    end;
  end loop;

  for step in select * from (values
    ('emails', $q$delete from public.inbound_emails where received_at < now() - interval '30 days'$q$),
    ('whatsapp', $q$delete from public.whatsapp_messages where received_at < now() - interval '30 days'$q$),
    ('link codes', $q$delete from public.whatsapp_link_codes where expires_at < now()$q$),
    -- Bills dealt with; and ones never reviewed, whose files are gone by then
    ('forwarded bills', $q$
      with old as (
        delete from public.forwarded_bills b
          where b.received_at < now() - case when b.state = 'new' then interval '90 days' else interval '30 days' end
          returning b.file_key)
      insert into public.files_to_delete (file_key) select file_key from old where file_key is not null
        on conflict do nothing$q$),
    ('invites', $q$delete from public.vault_invites where expires_at < now() - interval '30 days'$q$),
    ('reminders', $q$delete from public.reminders where fire_at < now() - interval '30 days'$q$),
    ('audit log', $q$delete from public.audit_log where created_at < now() - interval '1 year'$q$),
    -- Long enough to look into a break-in (docs/Breach plan.md)
    ('login history', $q$delete from auth.audit_log_entries where created_at < now() - interval '90 days'$q$),
    ('ai log', $q$delete from public.ai_jobs where created_at < now() - interval '1 year'$q$),
    ('purge runs', $q$delete from public.purge_runs where ran_at < now() - interval '1 year'$q$)
  ) s (name, work) loop
    begin
      execute step.work;
    exception when others then
      problems := problems || step.name;
      raise warning 'purge: % failed (%)', step.name, sqlstate;
    end;
  end loop;
  begin
    blanked := public.blank_deleted_rows(now() - interval '30 days');
  exception when others then
    problems := problems || 'deleted things'::text;
    raise warning 'purge: deleted things failed (%)', sqlstate;
  end;

  insert into public.purge_runs (accounts, failed, blanked, problems) values (done, failed, blanked, problems);
end $$;

-- As in 20261222100000_monitoring.sql, plus the steps of the purge that failed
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
  select 'The last purge could not clear: ' || array_to_string(r.problems, ', ') from
    (select p.problems from public.purge_runs p order by p.id desc limit 1) r where r.problems <> '{}'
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

-- What is there already: the log-ins of people who were erased before this
do $$ begin
  delete from auth.audit_log_entries e
    where e.created_at < now() - interval '90 days'
      or (coalesce(e.payload->'traits'->>'user_id', nullif(e.payload->>'actor_id', '00000000-0000-0000-0000-000000000000')) is not null
        and not exists (select 1 from auth.users u where u.id::text =
          coalesce(e.payload->'traits'->>'user_id', e.payload->>'actor_id')));
exception when others then
  raise warning 'old login history: %', sqlstate;
end $$;
