-- AI (reading bills, "Is this covered?", complaint letters) is only on paid plans (01_PRD.md section 6).
-- ai_start refuses at 0, and ai_usage tells the app the limit, so it shows plans instead.
create or replace function public.ai_monthly_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 0 else 300 end
$$;
create or replace function public.ai_qa_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 0 else 100 end
$$;
