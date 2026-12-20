-- "Is this covered?" (FR-CLM-6; 03_API_DESIGN.md section 6.2). The question, the papers and the answer
-- are never kept here; the job log has the cost, and whether the answer helped if the user says so.
alter table public.ai_jobs add column helpful boolean;

-- ai.qa and ai.complaint_draft in 01_PRD.md, counted together. During the beta everyone has some;
-- at launch the free plan's number becomes 0.
create function public.ai_qa_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 20 else 100 end
$$;

-- As before, for any kind of AI work: 'extract' (reading a bill), 'qa' or 'complaint_draft'
drop function public.ai_usage();
create function public.ai_usage(what text default 'extract') returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'used', coalesce((select c.value from public.usage_counters c
                      where c.user_id = auth.uid() and c.month = public.usage_month()
                        and c.metric = case what when 'extract' then 'ai_extract' else 'ai_qa' end), 0),
    'limit', case what when 'extract' then public.ai_monthly_limit(public.current_plan(auth.uid()))
                       else public.ai_qa_limit(public.current_plan(auth.uid())) end)
$$;

drop function public.ai_start(uuid, text);
create function public.ai_start(uid uuid, ai_model text, what text default 'extract') returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  counted constant text := case what when 'extract' then 'ai_extract' else 'ai_qa' end;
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
  lim := case what when 'extract' then public.ai_monthly_limit(public.current_plan(uid))
                   else public.ai_qa_limit(public.current_plan(uid)) end;
  if lim <= 0 then return jsonb_build_object('outcome', 'quota'); end if;
  insert into public.usage_counters as u (user_id, month, metric, value)
    values (uid, public.usage_month(), counted, 1)
    on conflict (user_id, month, metric) do update set value = u.value + 1 where u.value < lim;
  get diagnostics got = row_count;
  if got = 0 then return jsonb_build_object('outcome', 'quota'); end if;
  insert into public.ai_jobs (user_id, kind, model, state) values (uid, what, ai_model, 'running') returning id into job;
  return jsonb_build_object('outcome', 'ok', 'job', job);
end $$;

-- One that failed isn't counted against the user
create or replace function public.ai_finish(job uuid, problem text, tokens_in int, tokens_out int) returns void
language plpgsql security invoker set search_path = '' as $$
declare j public.ai_jobs;
begin
  update public.ai_jobs a set state = case when problem is null then 'done' else 'failed' end::public.job_state,
      error = problem, input_tokens = tokens_in, output_tokens = tokens_out, finished_at = now()
    where a.id = job and a.state = 'running' returning * into j;
  if j.id is not null and problem is not null then
    update public.usage_counters u set value = greatest(u.value - 1, 0)
      where u.user_id = j.user_id and u.metric = case j.kind when 'extract' then 'ai_extract' else 'ai_qa' end
        and u.month = date_trunc('month', j.created_at at time zone 'Asia/Kolkata')::date;
  end if;
end $$;

-- The thumbs under an answer
create function public.ai_rate(job uuid, good boolean) returns void
language sql security definer set search_path = '' as $$
  update public.ai_jobs a set helpful = good where a.id = job and a.user_id = auth.uid() and a.state = 'done'
$$;

revoke all on function public.ai_qa_limit(public.plan_code), public.ai_usage(text), public.ai_start(uuid, text, text),
  public.ai_finish(uuid, text, int, int), public.ai_rate(uuid, boolean) from public, anon, authenticated;
grant execute on function public.ai_usage(text), public.ai_rate(uuid, boolean) to authenticated;
grant execute on function public.ai_start(uuid, text, text), public.ai_finish(uuid, text, int, int) to service_role;
