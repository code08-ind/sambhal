-- AI bill reading (FR-CAP-7): quota and job log. 02_DB_DESIGN.md section 12.9. The bill itself and
-- what was read are never kept here.

-- 01_PRD.md: ai.extract.monthly (paid plans: fair use)
create or replace function public.ai_monthly_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 5 else 300 end
$$;

-- For the app: how many are left this month
create or replace function public.ai_usage() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'used', coalesce((select c.value from public.usage_counters c
                      where c.user_id = auth.uid() and c.metric = 'ai_extract' and c.month = public.usage_month()), 0),
    'limit', public.ai_monthly_limit(public.current_plan(auth.uid())))
$$;

-- For ai-extract (service role): checks the consent, the pace and the quota, and counts one reading.
-- Returns { outcome: 'ok', job } or { outcome: 'consent_off' | 'too_fast' | 'quota' }.
create or replace function public.ai_start(uid uuid, ai_model text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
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
  lim := public.ai_monthly_limit(public.current_plan(uid));
  insert into public.usage_counters as u (user_id, month, metric, value)
    values (uid, public.usage_month(), 'ai_extract', 1)
    on conflict (user_id, month, metric) do update set value = u.value + 1 where u.value < lim;
  get diagnostics got = row_count;
  if got = 0 then return jsonb_build_object('outcome', 'quota'); end if;
  insert into public.ai_jobs (user_id, kind, model, state) values (uid, 'extract', ai_model, 'running') returning id into job;
  return jsonb_build_object('outcome', 'ok', 'job', job);
end $$;

-- A reading that failed isn't counted against the user
create or replace function public.ai_finish(job uuid, problem text, tokens_in int, tokens_out int) returns void
language plpgsql security invoker set search_path = '' as $$
declare j public.ai_jobs;
begin
  update public.ai_jobs a set state = case when problem is null then 'done' else 'failed' end::public.job_state,
      error = problem, input_tokens = tokens_in, output_tokens = tokens_out, finished_at = now()
    where a.id = job and a.state = 'running' returning * into j;
  if j.id is not null and problem is not null then
    update public.usage_counters u set value = greatest(u.value - 1, 0)
      where u.user_id = j.user_id and u.metric = 'ai_extract'
        and u.month = date_trunc('month', j.created_at at time zone 'Asia/Kolkata')::date;
  end if;
end $$;

revoke all on function public.ai_usage(), public.ai_start(uuid, text), public.ai_finish(uuid, text, int, int)
  from public, anon, authenticated;
grant execute on function public.ai_usage() to authenticated;
grant execute on function public.ai_start(uuid, text), public.ai_finish(uuid, text, int, int) to service_role;
grant select, insert, update on public.ai_jobs, public.usage_counters to service_role;
