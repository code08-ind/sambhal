-- A family shares one count of AI: 300 bills read, and 100 questions and letters, a month between everybody on
-- the Family plan (the owner's decision of 25 December 2026). Each person had their own before, so six people
-- could cost more than the plan brings in. The count is kept under the one who pays.

-- Who pays for this person's AI: themselves, or the owner of the family whose plan they are on
create function public.ai_payer(uid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when public.own_plan(uid) <> 'free' then uid else coalesce((
    select v.owner_id from public.vault_members m
      join public.vaults v on v.id = m.vault_id and v.kind = 'family' and v.deleted_at is null
      where m.user_id = uid and m.deleted_at is null and v.owner_id <> uid
        and public.own_plan(v.owner_id) = 'family'
      order by m.joined_at, v.id limit 1), uid) end
$$;
revoke all on function public.ai_payer(uuid) from public, anon, authenticated;
grant execute on function public.ai_payer(uuid) to service_role;

-- So that one that failed is given back to the count it was in, also when somebody has left since
alter table public.ai_jobs add column counted_for uuid references public.profiles (id) on delete set null;

-- As before, but for whose count it is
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
  -- Whose count it is in: a family has one together
  payer constant uuid := public.ai_payer(uid);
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
    values (payer, period, counted, 1)
    on conflict (user_id, month, metric) do update set value = u.value + 1 where u.value < lim;
  get diagnostics got = row_count;
  if got = 0 then return jsonb_build_object('outcome', 'quota'); end if;
  insert into public.ai_jobs (user_id, kind, model, state, free_try, counted_for)
    values (uid, what, ai_model, 'running', free, payer) returning id into job;
  return jsonb_build_object('outcome', 'ok', 'job', job);
end $$;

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
      where u.user_id = coalesce(j.counted_for, j.user_id) and u.metric = public.ai_metric(j.kind, j.free_try)
        and u.month = case when j.free_try then public.once()
          else date_trunc('month', j.created_at at time zone 'Asia/Kolkata')::date end;
  end if;
end $$;

create or replace function public.ai_usage(what text default 'extract') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'used', coalesce((select c.value from public.usage_counters c
      where c.user_id = public.ai_payer(auth.uid()) and c.month = case when p.free then public.once() else public.usage_month() end
        and c.metric = public.ai_metric(what, p.free)), 0),
    'limit', public.ai_limit(what, p.plan), 'once', p.free)
  from (select x plan, x = 'free' free from public.current_plan(auth.uid()) x) p
$$;
