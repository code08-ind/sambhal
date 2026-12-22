-- Reminders in batches. The API gives at most 1,000 rows (config.jsonc), so on a busy morning whatever came
-- after them was marked as taken and never sent. Each of these now takes a part of what is waiting, at most
-- about 400 phones or 50 messages, and cron-reminders asks again until nothing is left. The rules for what
-- is due are the same (reminders_firing).

create or replace function public.claim_due_reminders(at timestamptz default now()) returns table (
  reminder uuid, token text, lang text, source text, source_id uuid, kind text, name text, part text,
  item_id uuid, due_on date, offset_days int, amount_paise bigint, provider text)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with waiting as (  -- not sent, and not with another run
    select f.*, (select count(*) from public.devices x where x.user_id = f.user_id and x.push_token is not null
        and (x.last_pull_seq < f.known_from or x.last_seen_at < at - interval '30 days')) phones
    from public.reminders_firing(at, 'push') f
    where not exists (select 1 from public.reminders r where r.user_id = f.user_id
        and coalesce(r.coverage_id, r.renewal_id) = f.source_id and r.fire_at = f.fire_at and r.channel = 'push'
        and (r.state <> 'scheduled' or r.attempts >= 3 or r.sent_at >= at - interval '10 minutes'))
  ), now_due as (
    select * from (
      select w.*, sum(w.phones) over (order by w.fire_at, w.user_id, w.source_id, w.offset_days) - w.phones before
      from waiting w where w.phones > 0) q
    where q.before < 400
  ), taken as (
    insert into public.reminders as r (vault_id, user_id, coverage_id, renewal_id, fire_at, offset_days, attempts, sent_at)
      select n.vault_id, n.user_id, case when n.source = 'coverages' then n.source_id end,
        case when n.source = 'renewals' then n.source_id end, n.fire_at, n.offset_days, 1, at from now_due n
      on conflict (user_id, coalesce(coverage_id, renewal_id), fire_at, channel) do update
        set attempts = r.attempts + 1, sent_at = at
        where r.state = 'scheduled' and r.attempts < 3 and r.sent_at < at - interval '10 minutes'
      returning r.id, r.user_id uid, coalesce(r.coverage_id, r.renewal_id) target, r.fire_at fires
  )
  select t.id, x.push_token, n.lang, n.source, n.source_id, n.kind, n.name, n.part, n.item_id, n.due_on,
         n.offset_days, n.amount_paise, n.provider
  from taken t
  join now_due n on n.user_id = t.uid and n.source_id = t.target and n.fire_at = t.fires
  join public.devices x on x.user_id = t.uid and x.push_token is not null
    and (x.last_pull_seq < n.known_from or x.last_seen_at < at - interval '30 days');
end $$;

-- The same for WhatsApp, ten a day for one person at most
create or replace function public.claim_due_whatsapp(at timestamptz default now()) returns table (
  reminder uuid, phone text, wa_user_id text, lang text, source text, source_id uuid, kind text, name text, part text,
  item_id uuid, due_on date, offset_days int, amount_paise bigint, provider text)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with waiting as (
    select f.*, exists (select 1 from public.reminders o where o.user_id = f.user_id
        and coalesce(o.coverage_id, o.renewal_id) = f.source_id and o.fire_at = f.fire_at and o.channel = 'whatsapp') again
    from public.reminders_firing(at, 'whatsapp') f join public.message_prefs w on w.user_id = f.user_id
    where (case when f.source = 'renewals' then 'renewal' when f.grp = 'return_window' then 'return_window'
                else 'warranty' end) = any(w.wa_kinds)
      and not exists (select 1 from public.reminders r where r.user_id = f.user_id
        and coalesce(r.coverage_id, r.renewal_id) = f.source_id and r.fire_at = f.fire_at and r.channel = 'whatsapp'
        and (r.state <> 'scheduled' or r.attempts >= 3 or r.sent_at >= at - interval '10 minutes'))
  ), today as (
    select r.user_id, count(*) n from public.reminders r
    where r.channel = 'whatsapp' and r.sent_at > at - interval '20 hours' group by r.user_id
  ), now_due as (  -- the ten are what went today and then the soonest; one tried before is counted already
    select q.* from (
      select w.*, row_number() over (partition by w.user_id, w.again order by w.due_on, w.source_id, w.fire_at) nth
      from waiting w) q left join today d on d.user_id = q.user_id
    where q.again or q.nth + coalesce(d.n, 0) <= 10
    order by q.fire_at, q.user_id, q.due_on, q.source_id limit 50
  ), taken as (
    insert into public.reminders as r (vault_id, user_id, coverage_id, renewal_id, fire_at, offset_days, attempts, sent_at, channel)
      select n.vault_id, n.user_id, case when n.source = 'coverages' then n.source_id end,
        case when n.source = 'renewals' then n.source_id end, n.fire_at, n.offset_days, 1, at, 'whatsapp'
      from now_due n
      on conflict (user_id, coalesce(coverage_id, renewal_id), fire_at, channel) do update
        set attempts = r.attempts + 1, sent_at = at
        where r.state = 'scheduled' and r.attempts < 3 and r.sent_at < at - interval '10 minutes'
      returning r.id, r.user_id uid, coalesce(r.coverage_id, r.renewal_id) target, r.fire_at fires
  )
  select t.id, l.phone, l.wa_user_id, n.lang, n.source, n.source_id, n.kind, n.name, n.part, n.item_id, n.due_on,
         n.offset_days, n.amount_paise, n.provider
  from taken t
  join now_due n on n.user_id = t.uid and n.source_id = t.target and n.fire_at = t.fires
  join public.whatsapp_links l on l.user_id = t.uid;
end $$;

-- New forwarded bills, once per person however many came. Not in their quiet hours: they wait.
create or replace function public.claim_new_bills(at timestamptz default now()) returns table (
  token text, lang text, channel text, title text, bills int)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with waiting as (
    select p.id, p.language, (select count(*) from public.devices d where d.user_id = p.id and d.push_token is not null) phones
    from public.profiles p
    where p.deleted_at is null
      and exists (select 1 from public.forwarded_bills b where b.user_id = p.id and b.state = 'new'
        and b.notified_at is null and b.received_at > at - interval '1 day')
      and public.reminder_time(to_char(at at time zone p.time_zone, 'HH24:MI'), p.quiet_start, p.quiet_end)
        = date_trunc('minute', at at time zone p.time_zone)::time
  ), people as (
    select * from (select w.*, sum(w.phones) over (order by w.id) - w.phones before from waiting w where w.phones > 0) q
    where q.before < 400
  ), taken as (
    update public.forwarded_bills b set notified_at = at
    from people p
    where p.id = b.user_id and b.state = 'new' and b.notified_at is null and b.received_at > at - interval '1 day'
    returning b.user_id, b.channel ch, b.title ttl, b.received_at, p.language
  ), each as (
    select t.user_id, max(t.language) language, count(*)::int n,
      (array_agg(t.ch order by t.received_at desc))[1] ch, (array_agg(t.ttl order by t.received_at desc))[1] ttl
    from taken t group by t.user_id
  )
  select d.push_token, e.language, e.ch, e.ttl, e.n from each e
  join public.devices d on d.user_id = e.user_id and d.push_token is not null;
end $$;
