-- Messages outside the app: the monthly summary by email (FR-REM-6) and reminders on WhatsApp (FR-REM-7).
-- 02_DB_DESIGN.md section 12.15. Both are off until the person turns them on, and each message has a way
-- to stop it.

create table public.message_prefs (
  user_id         uuid primary key references public.profiles(id) on delete cascade,
  digest_on       boolean not null default false,
  digest_language text not null default 'en' check (digest_language in ('en', 'hi')),
  -- In the "Stop these emails" link, so stopping needs no log-in. Says nothing about whose it is.
  stop_token      text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  -- The month last sent (its first day), and a try under way
  digest_month    date,
  digest_tried_at timestamptz,
  digest_tries    smallint not null default 0,
  sample_at       timestamptz,
  wa_on           boolean not null default false,
  wa_kinds        text[] not null default '{warranty,return_window,renewal}'
                  check (wa_kinds <@ '{warranty,return_window,renewal}'::text[] and cardinality(wa_kinds) between 1 and 3),
  updated_at      timestamptz not null default now()
);
alter table public.message_prefs enable row level security;  -- read and changed through the functions below
revoke all on public.message_prefs from anon, authenticated;

-- email.digest and WhatsApp reminders are for paid plans (01_PRD.md section 6). Everyone during the
-- beta: there is no plan to buy yet. At launch, replace the body with:
--   select public.current_plan(uid) <> 'free'
create function public.messages_allowed(uid uuid) returns boolean
language sql immutable set search_path = '' as $$ select uid is not null $$;

create function public.message_prefs_get() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'allowed', public.messages_allowed(p.id), 'email', p.email,
    'digest_on', coalesce(w.digest_on, false), 'digest_language', coalesce(w.digest_language, p.language),
    'wa_on', coalesce(w.wa_on, false) and l.user_id is not null,
    'wa_kinds', coalesce(w.wa_kinds, '{warranty,return_window,renewal}'),
    'linked', l.user_id is not null, 'phone', l.phone)
  from public.profiles p
  left join public.message_prefs w on w.user_id = p.id
  left join public.whatsapp_links l on l.user_id = p.id
  where p.id = auth.uid() and p.deleted_at is null
$$;

-- Only what is sent changes: { digest_on?, digest_language?, wa_on?, wa_kinds? }
create function public.message_prefs_set(change jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid constant uuid := public.family_caller();
begin
  if coalesce((change->>'wa_on')::boolean, false)
     and not exists (select 1 from public.whatsapp_links l where l.user_id = uid) then
    raise exception 'not_linked';
  end if;
  insert into public.message_prefs as w (user_id, digest_language)
    select uid, p.language from public.profiles p where p.id = uid on conflict do nothing;
  update public.message_prefs w set
      digest_on = coalesce((change->>'digest_on')::boolean, w.digest_on),
      digest_language = coalesce(change->>'digest_language', w.digest_language),
      wa_on = coalesce((change->>'wa_on')::boolean, w.wa_on),
      wa_kinds = case when jsonb_typeof(change->'wa_kinds') = 'array'
        then array(select distinct jsonb_array_elements_text(change->'wa_kinds')) else w.wa_kinds end,
      updated_at = now()
    where w.user_id = uid;
  return public.message_prefs_get();
end $$;

-- From the link in the email, by anyone who has it. True also when it was off already.
create function public.digest_stop(token text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.message_prefs w set digest_on = false, updated_at = now() where w.stop_token = token;
  return found;
end $$;

-- The monthly summary -------------------------------------------------------------------------------------

-- What is in it, for one person on one day of theirs
create function public.digest_of(uid uuid, today date) returns jsonb
language sql stable set search_path = '' as $$
  with mine as (
    select i.id, i.name, i.created_at from public.vault_members m
    join public.vaults v on v.id = m.vault_id and v.deleted_at is null
    join public.items i on i.vault_id = v.id
    where m.user_id = uid and m.deleted_at is null and i.deleted_at is null and i.archived_at is null and i.status = 'active'
  ), covers as (
    select c.item_id, i.name, c.kind::text kind, c.part_name part, c.ends_on
    from public.coverages c join mine i on i.id = c.item_id
    where c.deleted_at is null and c.ends_on >= today
  ), dues as (
    select r.title, r.due_on, r.kind::text kind from public.vault_members m
    join public.vaults v on v.id = m.vault_id and v.deleted_at is null
    join public.renewals r on r.vault_id = v.id
    left join public.items i on i.id = r.item_id
    where m.user_id = uid and m.deleted_at is null and r.deleted_at is null
      and not (r.repeat_unit is null and r.last_done_on is not null)
      and (i.id is null or (i.deleted_at is null and i.archived_at is null and i.status = 'active'))
      and r.due_on between today - 30 and today + 60
  ), ending as (select * from covers where ends_on <= today + 60),
  added as (
    select i.name, i.created_at, (select max(c.ends_on) from covers c
        where c.item_id = i.id and c.kind not in ('return_window', 'part_warranty')) covered_until
    from mine i where i.created_at >= (date_trunc('month', today) - interval '1 month')
      and i.created_at < date_trunc('month', today)
  )
  select jsonb_build_object(
    'things', (select count(*) from mine),
    'covered', (select count(distinct item_id) from covers where kind <> 'return_window'),
    'ending', (select count(*) from ending), 'due', (select count(*) from dues), 'added', (select count(*) from added),
    'ending_list', coalesce((select jsonb_agg(to_jsonb(e) - 'item_id' order by e.ends_on, e.name)
        from (select * from ending order by ends_on, name limit 10) e), '[]'),
    'due_list', coalesce((select jsonb_agg(to_jsonb(d) order by d.due_on, d.title)
        from (select * from dues order by due_on, title limit 10) d), '[]'),
    'added_list', coalesce((select jsonb_agg(to_jsonb(a) - 'created_at' order by a.created_at desc)
        from (select * from added order by created_at desc limit 10) a), '[]'))
$$;

-- Takes people whose summary is due: the 1st (or 2nd, if the 1st was missed) from 9 in the morning, their
-- time. A try that died is taken up again after 20 minutes, three times at most.
create function public.claim_digests(at timestamptz default now(), most int default 50) returns table (
  user_id uuid, email text, name text, lang text, stop_token text, today date, contents jsonb)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with due as (
    select w.user_id uid, (at at time zone p.time_zone)::date as local_day
    from public.message_prefs w join public.profiles p on p.id = w.user_id
    where w.digest_on and p.deleted_at is null and p.email is not null and public.messages_allowed(w.user_id)
      and extract(day from at at time zone p.time_zone) <= 2 and extract(hour from at at time zone p.time_zone) >= 9
      and w.digest_month is distinct from date_trunc('month', at at time zone p.time_zone)::date
      and (w.digest_tried_at is null or w.digest_tried_at < at - interval '5 days'
           or (w.digest_tried_at < at - interval '20 minutes' and w.digest_tries < 3))
    order by w.user_id limit most for update of w skip locked
  ), taken as (
    update public.message_prefs w set digest_tried_at = at,
        digest_tries = case when w.digest_tried_at > at - interval '5 days' then w.digest_tries + 1 else 1 end
      from due where w.user_id = due.uid returning w.user_id uid, w.digest_language, w.stop_token tok, due.local_day
  )
  select t.uid, p.email, p.display_name, t.digest_language, t.tok, t.local_day, public.digest_of(t.uid, t.local_day)
  from taken t join public.profiles p on p.id = t.uid;
end $$;

-- Sent, or nothing to say this month
create function public.digests_done(people uuid[]) returns void
language sql security invoker set search_path = '' as $$
  update public.message_prefs w set digest_month = date_trunc('month', w.digest_tried_at at time zone p.time_zone)::date
    from public.profiles p where p.id = w.user_id and w.user_id = any(people)
$$;

-- "See a sample": the caller's own summary, as of today. Once in ten minutes.
create function public.digest_sample(uid uuid) returns table (
  user_id uuid, email text, name text, lang text, stop_token text, today date, contents jsonb)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  insert into public.message_prefs (user_id, digest_language)
    select p.id, p.language from public.profiles p where p.id = uid on conflict do nothing;
  return query
  with taken as (
    update public.message_prefs w set sample_at = now()
      where w.user_id = uid and (w.sample_at is null or w.sample_at < now() - interval '10 minutes')
      returning w.*
  )
  select p.id, p.email, p.display_name, t.digest_language, t.stop_token, (now() at time zone p.time_zone)::date,
         public.digest_of(p.id, (now() at time zone p.time_zone)::date)
  from taken t join public.profiles p on p.id = t.user_id
  where p.deleted_at is null and p.email is not null and public.messages_allowed(p.id);
end $$;

-- Reminders ------------------------------------------------------------------------------------------------

-- What came due in the last two hours, for everyone reached this way ('push' or 'whatsapp'): the rules of
-- claim_due_reminders, now shared by both. The phone has the same ones (packages/shared/src/reminders.ts).
create function public.reminders_firing(at timestamptz, how text) returns table (
  user_id uuid, vault_id uuid, source text, source_id uuid, kind text, grp text, name text, part text, item_id uuid,
  due_on date, offset_days int, amount_paise bigint, provider text, fire_at timestamptz, known_from bigint, lang text)
language sql stable set search_path = '' as $$
  with people as (  -- who is told about each vault's things; only people this way reaches
    select m.vault_id, m.user_id, m.gets_reminders, m.server_seq, v.kind = 'family' shared,
      p.language, p.reminder_defaults, p.quiet_start, p.quiet_end, p.time_zone
    from public.vault_members m
    join public.vaults v on v.id = m.vault_id and v.deleted_at is null
    join public.profiles p on p.id = m.user_id and p.deleted_at is null
    where m.deleted_at is null
      and case how
        when 'push' then exists (select 1 from public.devices d where d.user_id = m.user_id and d.push_token is not null)
        when 'whatsapp' then public.messages_allowed(m.user_id)
          and exists (select 1 from public.message_prefs w join public.whatsapp_links l on l.user_id = w.user_id
                      where w.user_id = m.user_id and w.wa_on) end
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
    select d.*, p.user_id uid, p.language lng, o.days, greatest(d.seq, p.server_seq) known_from,
      ((d.due - o.days) + public.reminder_time(p.reminder_defaults->>'time', p.quiet_start, p.quiet_end))
        at time zone p.time_zone fires
    from deadlines d
    join people p on p.vault_id = d.vault_id
      -- Left members don't count: someone else must still be told (drop_member cleans the list too)
      and (not p.shared or case when d.who is null then p.gets_reminders else p.user_id = any(d.who) end)
    cross join lateral unnest(public.reminder_offsets(d.own::int[], p.reminder_defaults, d.grp)) o(days)
  )
  select uid, vault_id, src, id, knd, grp, nm, prt, item_id, due, days, amount, prov, fires, known_from, lng
  from due where fires > at - interval '2 hours' and fires <= at
$$;

-- As before
create or replace function public.claim_due_reminders(at timestamptz default now()) returns table (
  reminder uuid, token text, lang text, source text, source_id uuid, kind text, name text, part text,
  item_id uuid, due_on date, offset_days int, amount_paise bigint, provider text)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with now_due as (
    select f.* from public.reminders_firing(at, 'push') f
      where exists (select 1 from public.devices x where x.user_id = f.user_id and x.push_token is not null
        and (x.last_pull_seq < f.known_from or x.last_seen_at < at - interval '30 days'))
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

-- The same for WhatsApp, as well as the phone's own. Ten a day for one person at most: each costs money,
-- and a hundred things ending together is better seen in the app.
create function public.claim_due_whatsapp(at timestamptz default now()) returns table (
  reminder uuid, phone text, wa_user_id text, lang text, source text, source_id uuid, kind text, name text, part text,
  item_id uuid, due_on date, offset_days int, amount_paise bigint, provider text)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with now_due as (
    select f.*, row_number() over (partition by f.user_id order by f.due_on, f.source_id) nth
    from public.reminders_firing(at, 'whatsapp') f join public.message_prefs w on w.user_id = f.user_id
    where (case when f.source = 'renewals' then 'renewal' when f.grp = 'return_window' then 'return_window'
                else 'warranty' end) = any(w.wa_kinds)
  ), today as (
    select r.user_id, count(*) n from public.reminders r
    where r.channel = 'whatsapp' and r.sent_at > at - interval '20 hours' group by r.user_id
  ), taken as (
    insert into public.reminders as r (vault_id, user_id, coverage_id, renewal_id, fire_at, offset_days, attempts, sent_at, channel)
      select n.vault_id, n.user_id, case when n.source = 'coverages' then n.source_id end,
        case when n.source = 'renewals' then n.source_id end, n.fire_at, n.offset_days, 1, at, 'whatsapp'
      from now_due n left join today d on d.user_id = n.user_id
      where n.nth + coalesce(d.n, 0) <= 10 or exists (select 1 from public.reminders o where o.user_id = n.user_id
        and coalesce(o.coverage_id, o.renewal_id) = n.source_id and o.fire_at = n.fire_at and o.channel = 'whatsapp')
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

-- As before, plus 'stop': the "Stop reminders" button under a reminder, or the word STOP
create or replace function public.whatsapp_receive(msg jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  sender constant text := msg->>'wa_user_id';
  kind constant text := msg->>'kind';
  uid uuid;
  lim int;
  result text;
  got int;
begin
  insert into public.whatsapp_messages (wamid, outcome) values (msg->>'wamid', 'received')
    on conflict (wamid) do nothing;
  if not found then
    return jsonb_build_object('outcome', 'repeat');
  end if;

  if kind = 'link' then
    delete from public.whatsapp_link_codes c
      using public.profiles p
      where c.code = msg->>'code' and c.expires_at > now() and p.id = c.user_id and p.deleted_at is null
      returning c.user_id into uid;
    if uid is null then
      result := 'bad_code';
    elsif exists (select 1 from public.whatsapp_links l where l.wa_user_id = sender and l.user_id <> uid) then
      result := 'linked_elsewhere';
      uid := null;  -- the reply goes to the sender, who isn't this user
    else
      insert into public.whatsapp_links as l (user_id, wa_user_id, phone) values (uid, sender, msg->>'phone')
        on conflict (user_id) do update
          set wa_user_id = excluded.wa_user_id, phone = excluded.phone, linked_at = now();
      result := 'linked';
    end if;
  else
    select l.user_id into uid from public.whatsapp_links l
      join public.profiles p on p.id = l.user_id and p.deleted_at is null
      where l.wa_user_id = sender;
    if uid is null then
      result := 'not_linked';
    elsif kind = 'unlink' then
      delete from public.whatsapp_links l where l.user_id = uid;
      result := 'unlinked';
    elsif kind = 'stop' then
      update public.message_prefs w set wa_on = false, updated_at = now() where w.user_id = uid;
      result := 'reminders_off';
    elsif kind in ('chat', 'unsupported') then
      result := kind;
    elsif not coalesce((select c.granted from public.consents c
                        where c.user_id = uid and c.purpose = 'email_ingest'
                        order by c.created_at desc limit 1), false) then
      result := 'consent_off';
    else
      lim := public.inbound_monthly_limit(public.current_plan(uid));
      insert into public.usage_counters as u (user_id, month, metric, value)
        values (uid, public.usage_month(), 'inbound', 1)
        on conflict (user_id, month, metric) do update set value = u.value + 1
          where lim is null or u.value < lim;
      get diagnostics got = row_count;
      if got = 0 then
        result := 'quota';
      else
        insert into public.forwarded_bills
            (user_id, channel, title, body, file_name, mime_type, media_id, received_at)
          values (uid, 'whatsapp', msg->>'title', msg->>'body', msg->>'file_name', msg->>'mime_type',
                  msg->>'media_id', coalesce((msg->>'received_at')::timestamptz, now()));
        result := 'saved';
      end if;
    end if;
  end if;

  update public.whatsapp_messages m set outcome = result, user_id = uid where m.wamid = msg->>'wamid';
  return jsonb_build_object('outcome', result,
    'language', (select p.language from public.profiles p where p.id = uid),
    'email', case when result = 'linked' then (select p.email from public.profiles p where p.id = uid) end);
end $$;

revoke all on function public.messages_allowed(uuid), public.message_prefs_get(), public.message_prefs_set(jsonb),
  public.digest_stop(text), public.digest_of(uuid, date), public.claim_digests(timestamptz, int),
  public.digests_done(uuid[]), public.digest_sample(uuid), public.reminders_firing(timestamptz, text),
  public.claim_due_reminders(timestamptz), public.claim_due_whatsapp(timestamptz), public.whatsapp_receive(jsonb)
  from public, anon, authenticated;
grant execute on function public.message_prefs_get(), public.message_prefs_set(jsonb) to authenticated;
grant execute on function public.digest_stop(text) to anon, authenticated;
grant execute on function public.messages_allowed(uuid), public.digest_of(uuid, date), public.claim_digests(timestamptz, int),
  public.digests_done(uuid[]), public.digest_sample(uuid), public.reminders_firing(timestamptz, text),
  public.claim_due_reminders(timestamptz), public.claim_due_whatsapp(timestamptz), public.whatsapp_receive(jsonb) to service_role;
grant select, insert, update on public.message_prefs to service_role;
grant select on public.whatsapp_links to service_role;

-- 9:00 in India is 3:30 UTC; every hour of the two days, for other time zones and for tries
select cron.schedule('digest', '30 * 1,2 * *', $$select public.call_cron('cron-digest')$$);
