-- Reminders from the server (FR-REM-4): a backup for phones that haven't heard of a deadline, and
-- "new bill to review". 02_DB_DESIGN.md section 12.10. Every phone makes its own reminders after a
-- sync, so a push goes only to phones whose last sync is older than the deadline's last change, or
-- that haven't been opened for 30 days.
create extension if not exists pg_net;

alter table public.forwarded_bills add column notified_at timestamptz;
alter table public.reminders add column offset_days smallint;  -- days before the deadline, for the words

-- Phones --------------------------------------------------------------------------------------------

-- Called by the app after a sync. `seen_seq`: how far it has pulled. A token belongs to one phone.
create or replace function public.register_device(
  device uuid, os text, token text, version text, seen_seq bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles p where p.id = auth.uid() and p.deleted_at is null) then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if token is not null and token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,100}\]$' then
    raise exception 'bad_token';
  end if;
  update public.devices d set push_token = null where d.push_token = token and d.id <> device;
  insert into public.devices as d (id, user_id, platform, push_token, app_version, last_pull_seq, last_seen_at)
    values (device, auth.uid(), os, token, left(version, 40), greatest(coalesce(seen_seq, 0), 0), now())
    on conflict (id) do update set user_id = excluded.user_id, platform = excluded.platform,
      push_token = excluded.push_token, app_version = excluded.app_version,
      last_pull_seq = excluded.last_pull_seq, last_seen_at = now();
end $$;

-- On sign-out: no more pushes to this phone. The device id is a random one only that phone knows, so it
-- is enough: a phone that was offline when its user signed out can still do this later, signed out or
-- signed in as someone else.
create or replace function public.forget_device(device uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.devices d where d.id = device
$$;

-- A time zone nobody knows would make every reminder run fail, for everyone
create or replace function public.clean_time_zone() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform now() at time zone new.time_zone;
  return new;
exception when others then
  new.time_zone := 'Asia/Kolkata';
  return new;
end $$;
update public.profiles set time_zone = 'Asia/Kolkata'
  where time_zone not in (select z.name from pg_catalog.pg_timezone_names z);
create trigger profiles_time_zone before insert or update of time_zone on public.profiles
  for each row execute function public.clean_time_zone();

-- When --------------------------------------------------------------------------------------------------
-- The same rules as the phone's (packages/shared/src/reminders.ts): change both together.

create or replace function public.reminder_group(kind text) returns text
language sql immutable set search_path = '' as $$
  select case
    when kind = 'return_window' then 'return_window'
    when kind in ('insurance', 'vehicle_insurance', 'health_insurance', 'puc') then 'insurance'
    when kind in ('servicing', 'subscription', 'id_document', 'other', 'renewal_amc') then 'other_renewal'
    else 'warranty' end
$$;

-- Days before: the row's own, else the person's for the group, else ours. Phones write these lists, so
-- repeats and impossible days are dropped: one bad list must not stop everyone's reminders.
create or replace function public.reminder_offsets(own int[], defaults jsonb, grp text) returns int[]
language sql immutable set search_path = '' as $$
  select case
    when own is not null then
      array(select distinct o from unnest(own) o where o between 0 and 365 order by o desc)
    when jsonb_typeof(defaults->'offsets'->grp) = 'array' then
      array(select distinct (x.v #>> '{}')::int o from jsonb_array_elements(defaults->'offsets'->grp) x(v)
            where x.v #>> '{}' ~ '^\d{1,3}$' and (x.v #>> '{}')::int <= 365 order by o desc)
    when grp = 'warranty' then array[30, 7, 1]
    when grp = 'return_window' then array[2, 0]
    when grp = 'insurance' then array[15, 3, 0]
    else array[7, 1] end
$$;

-- The time of day, moved out of quiet hours without changing the day
create or replace function public.reminder_time(wanted text, quiet_start time, quiet_end time) returns time
language plpgsql stable set search_path = '' as $$
declare t time := case when wanted ~ '^([01]\d|2[0-3]):[0-5]\d' then left(wanted, 5)::time else '09:00'::time end;
begin
  if quiet_start = quiet_end then return t; end if;
  if quiet_start < quiet_end then
    return case when t >= quiet_start and t < quiet_end then quiet_end else t end;
  end if;
  if t >= quiet_start then  -- late evening: an hour before quiet hours
    return case when quiet_start < '01:00' then '00:00'::time else quiet_start - interval '1 hour' end;
  end if;
  return case when t < quiet_end then quiet_end else t end;
end $$;

-- What is due (for cron-reminders, service role) ----------------------------------------------------------

-- Takes what came due in the last two hours and isn't sent: marks it, so two runs never send the same
-- thing, and returns one row per phone. A run that died half way is taken up again after 10 minutes,
-- three times at most.
create or replace function public.claim_due_reminders(at timestamptz default now()) returns table (
  reminder uuid, token text, lang text, source text, source_id uuid, kind text, name text, part text,
  item_id uuid, due_on date, offset_days int, amount_paise bigint, provider text)
language plpgsql security invoker set search_path = '' as $$
begin
  return query
  with people as (  -- who is told about each vault's things; only people with a phone to send to
    select m.vault_id, m.user_id, m.gets_reminders, m.server_seq, v.kind = 'family' shared,
      p.language, p.reminder_defaults, p.quiet_start, p.quiet_end, p.time_zone
    from public.vault_members m
    join public.vaults v on v.id = m.vault_id and v.deleted_at is null
    join public.profiles p on p.id = m.user_id and p.deleted_at is null
    where m.deleted_at is null
      and exists (select 1 from public.devices d where d.user_id = m.user_id and d.push_token is not null)
  ), deadlines as (
    select 'coverages'::text src, c.id, c.vault_id, c.item_id, c.kind::text knd, public.reminder_group(c.kind::text) grp,
      i.name nm, c.part_name prt, c.ends_on due, c.reminder_offsets own, c.remind_user_ids who, c.server_seq seq,
      null::bigint amount, null::text prov
    from public.coverages c join public.items i on i.id = c.item_id
    where c.deleted_at is null and i.deleted_at is null and i.archived_at is null and i.status = 'active'
      and c.ends_on between (at - interval '2 days')::date and (at + interval '367 days')::date
    union all
    select 'renewals', r.id, r.vault_id, r.item_id, r.kind::text,
      public.reminder_group(case when r.kind = 'amc' then 'renewal_amc' else r.kind::text end),
      r.title, i.name, r.due_on, r.reminder_offsets, r.remind_user_ids, r.server_seq, r.amount_paise::bigint, r.provider
    from public.renewals r left join public.items i on i.id = r.item_id
    where r.deleted_at is null and not (r.repeat_unit is null and r.last_done_on is not null)
      and (i.id is null or (i.deleted_at is null and i.archived_at is null and i.status = 'active'))
      and r.due_on between (at - interval '2 days')::date and (at + interval '367 days')::date
  ), due as (
    select d.*, p.user_id, p.language, o.days, greatest(d.seq, p.server_seq) known_from,
      ((d.due - o.days) + public.reminder_time(p.reminder_defaults->>'time', p.quiet_start, p.quiet_end))
        at time zone p.time_zone fires
    from deadlines d
    join people p on p.vault_id = d.vault_id
      -- Left members don't count: someone else must still be told (drop_member cleans the list too)
      and (not p.shared or case when d.who is null then p.gets_reminders else p.user_id = any(d.who) end)
    cross join lateral unnest(public.reminder_offsets(d.own::int[], p.reminder_defaults, d.grp)) o(days)
  ), now_due as (
    select * from due where fires > at - interval '2 hours' and fires <= at
      and exists (select 1 from public.devices x where x.user_id = due.user_id and x.push_token is not null
        and (x.last_pull_seq < due.known_from or x.last_seen_at < at - interval '30 days'))
  ), taken as (
    insert into public.reminders as r (vault_id, user_id, coverage_id, renewal_id, fire_at, offset_days, attempts, sent_at)
      select n.vault_id, n.user_id, case when n.src = 'coverages' then n.id end,
        case when n.src = 'renewals' then n.id end, n.fires, n.days, 1, at from now_due n
      on conflict (user_id, coalesce(coverage_id, renewal_id), fire_at, channel) do update
        set attempts = r.attempts + 1, sent_at = at
        where r.state = 'scheduled' and r.attempts < 3 and r.sent_at < at - interval '10 minutes'
      returning r.id, r.user_id, coalesce(r.coverage_id, r.renewal_id) target, r.fire_at
  )
  select t.id, x.push_token, n.language, n.src, n.id, n.knd, n.nm, n.prt, n.item_id, n.due, n.days, n.amount, n.prov
  from taken t
  join now_due n on n.user_id = t.user_id and n.id = t.target and n.fires = t.fire_at
  join public.devices x on x.user_id = t.user_id and x.push_token is not null
    and (x.last_pull_seq < n.known_from or x.last_seen_at < at - interval '30 days');
end $$;

-- New forwarded bills, once per person however many came. Not in their quiet hours: they wait.
create or replace function public.claim_new_bills(at timestamptz default now()) returns table (
  token text, lang text, channel text, title text, bills int)
language plpgsql security invoker set search_path = '' as $$
begin
  return query
  with taken as (
    update public.forwarded_bills b set notified_at = at
    from public.profiles p
    where p.id = b.user_id and p.deleted_at is null and b.state = 'new' and b.notified_at is null
      and b.received_at > at - interval '1 day'
      and exists (select 1 from public.devices d where d.user_id = b.user_id and d.push_token is not null)
      and public.reminder_time(to_char(at at time zone p.time_zone, 'HH24:MI'), p.quiet_start, p.quiet_end)
        = date_trunc('minute', at at time zone p.time_zone)::time
    returning b.user_id, b.channel ch, b.title ttl, b.received_at, p.language
  ), each as (
    select t.user_id, max(t.language) language, count(*)::int n,
      (array_agg(t.ch order by t.received_at desc))[1] ch, (array_agg(t.ttl order by t.received_at desc))[1] ttl
    from taken t group by t.user_id
  )
  select d.push_token, e.language, e.ch, e.ttl, e.n from each e
  join public.devices d on d.user_id = e.user_id and d.push_token is not null;
end $$;

-- Pushes handed to Expo, until their receipts say how it went
create table public.push_tickets (
  id         text primary key,
  token      text not null,
  created_at timestamptz not null default now()
);
alter table public.push_tickets enable row level security;  -- server only

-- What became of them: `tickets` is [{ id, token }]. Reminders not in `sent` are tried again by the
-- next runs. Tokens Expo no longer knows go; so do tickets whose receipts were read, or are too old.
create or replace function public.reminders_sent(
  sent uuid[], dead_tokens text[], tickets jsonb default '[]', read_tickets text[] default '{}') returns void
language sql security invoker set search_path = '' as $$
  update public.reminders set state = 'sent', sent_at = now() where id = any(sent);
  update public.devices set push_token = null where push_token = any(dead_tokens);
  insert into public.push_tickets (id, token) select t->>'id', t->>'token' from jsonb_array_elements(tickets) t
    on conflict do nothing;
  delete from public.push_tickets where id = any(read_tickets) or created_at < now() - interval '1 day';
$$;

-- Runs every 15 minutes ----------------------------------------------------------------------------------

-- Calls an Edge Function. Does nothing until both secrets are in Supabase's vault:
--   select vault.create_secret('https://<project>.supabase.co/functions/v1', 'functions_url');
--   select vault.create_secret('<the functions'' CRON_SECRET>', 'cron_secret');
create or replace function public.call_cron(fn text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  base text;
  secret text;
begin
  select s.decrypted_secret into base from vault.decrypted_secrets s where s.name = 'functions_url';
  select s.decrypted_secret into secret from vault.decrypted_secrets s where s.name = 'cron_secret';
  if base is null or secret is null then return; end if;
  perform net.http_post(url := base || '/' || fn, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Cron-Secret', secret),
    timeout_milliseconds := 60000);
end $$;

revoke all on function public.clean_time_zone(), public.register_device(uuid, text, text, text, bigint), public.forget_device(uuid),
  public.reminder_group(text), public.reminder_offsets(int[], jsonb, text), public.reminder_time(text, time, time),
  public.claim_due_reminders(timestamptz), public.claim_new_bills(timestamptz),
  public.reminders_sent(uuid[], text[], jsonb, text[]), public.call_cron(text) from public, anon, authenticated;
grant execute on function public.register_device(uuid, text, text, text, bigint), public.forget_device(uuid) to authenticated;
grant execute on function public.forget_device(uuid) to anon;
grant execute on function public.claim_due_reminders(timestamptz), public.claim_new_bills(timestamptz),
  public.reminders_sent(uuid[], text[], jsonb, text[]), public.reminder_group(text), public.reminder_offsets(int[], jsonb, text),
  public.reminder_time(text, time, time) to service_role;
grant select, insert, update, delete on public.reminders, public.devices, public.push_tickets to service_role;

select cron.schedule('reminders', '*/15 * * * *', $$select public.call_cron('cron-reminders')$$);
