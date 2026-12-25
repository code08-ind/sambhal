-- A smaller free plan, and five tries of what is paid for (the owner's decisions of 25 December 2026;
-- 01_PRD.md section 6). The app's copies of the numbers: packages/shared/src/plans.ts. Counted there, from
-- the synced things themselves: renewals, voice, claim kits and extra-private things.

-- 5 items (it was 10). Nothing that is backed up already is taken away.
create or replace function public.item_cloud_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 5 else null end
$$;
-- 3 forwarded bills a month (it was 10)
create or replace function public.inbound_monthly_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 3 else null end
$$;

-- Tries -----------------------------------------------------------------------------------------------------

-- The "month" that tries are counted in: there is only one, so they don't come back
create function public.once() returns date
language sql immutable set search_path = '' as $$ select date '2000-01-01' $$;

alter table public.usage_counters drop constraint usage_counters_metric_check;
alter table public.usage_counters add constraint usage_counters_metric_check
  check (metric in ('ai_extract', 'ai_qa', 'ai_letter', 'inbound', 'storage_bytes', 'places', 'whatsapp'));
alter table public.ai_jobs add column free_try boolean not null default false;

-- Free: five bills read and five letters, once. Questions ("Is this covered?") stay with the paid plans.
create function public.ai_limit(what text, p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case
    when p <> 'free' then case what when 'extract' then public.ai_monthly_limit(p) else public.ai_qa_limit(p) end
    when what in ('extract', 'complaint_draft') then 5 else 0 end
$$;
-- Paid plans count questions and letters together; tries of letters have a count of their own
create function public.ai_metric(what text, free boolean) returns text
language sql immutable set search_path = '' as $$
  select case when what = 'extract' then 'ai_extract' when free and what = 'complaint_draft' then 'ai_letter'
    else 'ai_qa' end
$$;

-- As before, but for the tries
CREATE OR REPLACE FUNCTION public.ai_start(uid uuid, ai_model text, what text DEFAULT 'extract'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare
  free constant boolean := public.current_plan(uid) = 'free';
  counted constant text := public.ai_metric(what, free);
  -- Tries are counted once and for all, not by month
  period constant date := case when free then public.once() else public.usage_month() end;
  lim int;
  got int;
  job uuid;
begin
  perform 1 from public.profiles p where p.id = uid and p.deleted_at is null for update;  -- one at a time
  if not found or not coalesce((select c.granted from public.consents c
      where c.user_id = uid and c.purpose = 'ai_processing' order by c.created_at desc limit 1), false) then
    return jsonb_build_object('outcome', 'consent_off');
  end if;
  if (select count(*) from public.ai_jobs j where j.user_id = uid and j.created_at > now() - interval '1 minute') >= 10 then
    return jsonb_build_object('outcome', 'too_fast');
  end if;
  lim := public.ai_limit(what, public.current_plan(uid));
  if lim <= 0 then return jsonb_build_object('outcome', 'quota'); end if;
  insert into public.usage_counters as u (user_id, month, metric, value)
    values (uid, period, counted, 1)
    on conflict (user_id, month, metric) do update set value = u.value + 1 where u.value < lim;
  get diagnostics got = row_count;
  if got = 0 then return jsonb_build_object('outcome', 'quota'); end if;
  insert into public.ai_jobs (user_id, kind, model, state, free_try) values (uid, what, ai_model, 'running', free) returning id into job;
  return jsonb_build_object('outcome', 'ok', 'job', job);
end $$;

-- One that failed isn't counted, whichever count it was in
CREATE OR REPLACE FUNCTION public.ai_finish(job uuid, problem text, tokens_in integer, tokens_out integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare j public.ai_jobs;
begin
  update public.ai_jobs a set state = case when problem is null then 'done' else 'failed' end::public.job_state,
      error = problem, input_tokens = tokens_in, output_tokens = tokens_out, finished_at = now()
    where a.id = job and a.state = 'running' returning * into j;
  if j.id is not null and problem is not null then
    update public.usage_counters u set value = greatest(u.value - 1, 0)
      where u.user_id = j.user_id and u.metric = public.ai_metric(j.kind, j.free_try)
        and u.month = case when j.free_try then public.once()
          else date_trunc('month', j.created_at at time zone 'Asia/Kolkata')::date end;
  end if;
end $$;

-- `once`: these are tries, which don't come back next month
create or replace function public.ai_usage(what text default 'extract') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'used', coalesce((select c.value from public.usage_counters c
      where c.user_id = auth.uid() and c.month = case when p.free then public.once() else public.usage_month() end
        and c.metric = public.ai_metric(what, p.free)), 0),
    'limit', public.ai_limit(what, p.plan), 'once', p.free)
  from (select x plan, x = 'free' free from public.current_plan(auth.uid()) x) p
$$;

-- WhatsApp reminders: five on the free plan. Null: no limit of this kind.
create function public.whatsapp_tries_left(uid uuid) returns int
language sql stable set search_path = '' as $$
  select case when public.current_plan(uid) = 'free' then greatest(0, 5 - coalesce((select c.value::int
    from public.usage_counters c where c.user_id = uid and c.month = public.once() and c.metric = 'whatsapp'), 0)) end
$$;
create function public.whatsapp_allowed(uid uuid) returns boolean
language sql stable set search_path = '' as $$ select coalesce(public.whatsapp_tries_left(uid), 1) > 0 $$;

create function public.count_whatsapp_try() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.current_plan(new.user_id) = 'free' then
    insert into public.usage_counters as u (user_id, month, metric, value)
      values (new.user_id, public.once(), 'whatsapp', 1)
      on conflict (user_id, month, metric) do update set value = u.value + 1;
  end if;
  return null;
end $$;
create trigger reminders_whatsapp_try after insert on public.reminders
  for each row when (new.channel = 'whatsapp') execute function public.count_whatsapp_try();

-- As before, and how it stands with WhatsApp, which no longer goes with the summary email
CREATE OR REPLACE FUNCTION public.message_prefs_get()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select jsonb_build_object(
    'allowed', public.messages_allowed(p.id),
    'wa_allowed', public.whatsapp_allowed(p.id), 'wa_left', public.whatsapp_tries_left(p.id), 'email', p.email,
    'digest_on', coalesce(w.digest_on, false), 'digest_language', coalesce(w.digest_language, p.language),
    'wa_on', coalesce(w.wa_on, false) and l.user_id is not null,
    'wa_kinds', coalesce(w.wa_kinds, '{warranty,return_window,renewal}'),
    'linked', l.user_id is not null, 'phone', l.phone)
  from public.profiles p
  left join public.message_prefs w on w.user_id = p.id
  left join public.whatsapp_links l on l.user_id = p.id
  where p.id = auth.uid() and p.deleted_at is null
$$;

-- As before, but for who gets WhatsApp
CREATE OR REPLACE FUNCTION public.reminders_firing(at timestamp with time zone, how text)
 RETURNS TABLE(user_id uuid, vault_id uuid, source text, source_id uuid, kind text, grp text, name text, part text, item_id uuid, due_on date, offset_days integer, amount_paise bigint, provider text, fire_at timestamp with time zone, known_from bigint, lang text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  with people as (  -- who is told about each vault's things; only people this way reaches
    select m.vault_id, m.user_id, m.gets_reminders, m.server_seq, v.kind = 'family' shared,
      p.language, p.reminder_defaults, p.quiet_start, p.quiet_end, p.time_zone
    from public.vault_members m
    join public.vaults v on v.id = m.vault_id and v.deleted_at is null
    join public.profiles p on p.id = m.user_id and p.deleted_at is null
    where m.deleted_at is null
      and case how
        when 'push' then exists (select 1 from public.devices d where d.user_id = m.user_id and d.push_token is not null)
        when 'whatsapp' then public.whatsapp_allowed(m.user_id)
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

CREATE OR REPLACE FUNCTION public.claim_due_whatsapp(at timestamp with time zone DEFAULT now())
 RETURNS TABLE(reminder uuid, phone text, wa_user_id text, lang text, source text, source_id uuid, kind text, name text, part text, item_id uuid, due_on date, offset_days integer, amount_paise bigint, provider text)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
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
    where q.again or (q.nth + coalesce(d.n, 0) <= 10
      and q.nth <= coalesce(public.whatsapp_tries_left(q.user_id), 10))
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

revoke all on function public.once(), public.ai_limit(text, public.plan_code), public.ai_metric(text, boolean),
  public.whatsapp_tries_left(uuid), public.whatsapp_allowed(uuid), public.count_whatsapp_try()
  from public, anon, authenticated;
grant execute on function public.once(), public.ai_limit(text, public.plan_code), public.ai_metric(text, boolean),
  public.whatsapp_tries_left(uuid), public.whatsapp_allowed(uuid) to service_role;
