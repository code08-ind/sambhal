-- Paid plans, bought on the website and paid through Razorpay (03_API_DESIGN.md section 10.1).
-- Razorpay is always asked for the subscription itself before anything here changes, so notices that come
-- twice, late or in the wrong order do no harm.

-- Razorpay's id for each price. Made by the function `subscription` the first time a price is sold; `account`
-- is the public key id, so test and live never mix.
create table public.payment_plans (
  account      text             not null,
  plan         public.plan_code not null check (plan <> 'free'),
  period       text             not null check (period in ('month', 'year')),
  amount_paise int              not null check (amount_paise > 0),
  provider_id  text             not null,
  created_at   timestamptz      not null default now(),
  primary key (account, plan, period, amount_paise)
);

-- One row for each checkout that was opened. Kept without the person when an account is erased: a record of
-- a sale, with nothing personal in it.
create table public.subscriptions (
  id            text             primary key check (id ~ '^sub_[A-Za-z0-9]{1,40}$'),
  user_id       uuid             references public.profiles(id) on delete set null,
  plan          public.plan_code not null check (plan <> 'free'),
  period        text             not null check (period in ('month', 'year')),
  amount_paise  int              not null check (amount_paise > 0),
  live          boolean          not null,                    -- false: made with test keys, no real money
  status        text             not null default 'created',
  paid_count    int              not null default 0,          -- times charged
  paid_until    timestamptz,                                  -- end of the last period that was paid for
  cancel_at_end boolean          not null default false,
  created_at    timestamptz      not null default now(),
  updated_at    timestamptz      not null default now()
);
create index subscriptions_user on public.subscriptions (user_id);

alter table public.payment_plans enable row level security;  -- server only, both
alter table public.subscriptions enable row level security;
revoke all on public.payment_plans, public.subscriptions from public, anon, authenticated;
grant select, insert on public.payment_plans to service_role;
grant select, insert, update on public.subscriptions to service_role;
grant select on public.entitlements to service_role;

-- What a person bought themselves
create function public.own_plan(uid uuid) returns public.plan_code
language sql stable security definer set search_path = '' as $$
  select coalesce((select e.plan from public.entitlements e
    where e.user_id = uid and (e.expires_at is null or e.expires_at > now())), 'free'::public.plan_code)
$$;

-- As before, and everyone in a family vault has Plus while its owner pays for Family
create or replace function public.current_plan(uid uuid) returns public.plan_code
language sql stable security definer set search_path = '' as $$
  select case
    when public.own_plan(uid) <> 'free' then public.own_plan(uid)
    when exists (
      select 1 from public.vault_members m
        join public.vaults v on v.id = m.vault_id and v.kind = 'family' and v.deleted_at is null
        where m.user_id = uid and m.deleted_at is null and v.owner_id <> uid
          and public.own_plan(v.owner_id) = 'family') then 'plus'::public.plan_code
    else 'free'::public.plan_code end
$$;

-- Works out the plan from what was paid for. A renewal that fails is tried again for three days
-- (Razorpay), so a subscription still running gets four days more before the plan ends.
create function public.plan_refresh(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare best record;
begin
  perform pg_advisory_xact_lock(hashtextextended('plan:' || uid, 0));
  select s.plan, s.period, x.ends into best
    from public.subscriptions s,
      lateral (select s.paid_until + case when s.status in ('active', 'authenticated', 'pending')
        and not s.cancel_at_end then interval '4 days' else interval '0' end as ends) x
    where s.user_id = uid and x.ends > now()
    order by s.plan desc, x.ends desc limit 1;
  if found then
    insert into public.entitlements as e (user_id, plan, period, source, expires_at)
      values (uid, best.plan, best.period, 'razorpay', best.ends)
      on conflict (user_id) do update set plan = excluded.plan, period = excluded.period,
        source = excluded.source, expires_at = excluded.expires_at, updated_at = now();
  else
    -- A plan given by hand is left alone
    update public.entitlements set plan = 'free', period = null, expires_at = null, updated_at = now()
      where user_id = uid and source = 'razorpay' and plan <> 'free';
  end if;
end $$;

-- Notes what Razorpay says about a subscription now. False when it isn't one of ours.
create function public.subscription_apply(
  sub text, now_status text, times_paid int, period_ends timestamptz, ended timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.subscriptions;
begin
  select * into s from public.subscriptions x where x.id = sub for update;
  if s.id is null then return false; end if;
  -- An answer older than the one we have
  if times_paid < s.paid_count or (s.status in ('cancelled', 'completed', 'expired') and now_status <> s.status) then
    return true;
  end if;
  -- Only a charge that went through moves the date: Razorpay starts the next period even when it fails
  if times_paid > s.paid_count then s.paid_until := period_ends; end if;
  -- Stopped at once (a refund), not at the end of the period
  if now_status = 'cancelled' and ended is not null then s.paid_until := least(s.paid_until, ended); end if;
  update public.subscriptions set status = now_status, paid_count = times_paid, paid_until = s.paid_until,
    updated_at = now() where id = sub;
  if s.user_id is not null then perform public.plan_refresh(s.user_id); end if;
  return true;
end $$;

create function public.subscription_stopped(sub text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  update public.subscriptions set cancel_at_end = true, updated_at = now() where id = sub returning user_id into uid;
  if uid is not null then perform public.plan_refresh(uid); end if;
end $$;

-- What the plan screens show
create function public.plan_status(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'plan', public.current_plan(uid),
    'from_family', public.own_plan(uid) = 'free' and public.current_plan(uid) <> 'free',
    'period', s.period, 'paid_until', s.paid_until, 'amount_paise', s.amount_paise,
    'renews', coalesce(s.status in ('active', 'authenticated', 'pending') and not s.cancel_at_end, false),
    'payment_failed', coalesce(s.status in ('pending', 'halted'), false))
  from (select 1) one left join lateral (
    select * from public.subscriptions x where x.user_id = uid and x.paid_count > 0
      and x.plan = public.own_plan(uid)
      order by x.paid_until desc nulls last limit 1) s on true
$$;

revoke all on function public.own_plan(uuid), public.current_plan(uuid), public.plan_refresh(uuid),
  public.subscription_apply(text, text, int, timestamptz, timestamptz), public.subscription_stopped(text),
  public.plan_status(uuid) from public, anon, authenticated;
grant execute on function public.current_plan(uuid), public.plan_status(uuid), public.subscription_stopped(text),
  public.subscription_apply(text, text, int, timestamptz, timestamptz) to service_role;

-- As before, with the plan calls
create or replace function public.rate_take(what text) returns int
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid constant uuid := auth.uid();
  own constant int := case rate_take.what
    when 'sync-push' then 60 when 'files-upload-url' then 120
    when 'ai-extract' then 10 when 'ai-ask' then 20 when 'ai-complaint-draft' then 20
    when 'service-centres-near' then 20 when 'whatsapp-link' then 10 when 'message-settings' then 10
    when 'sync-pull' then 300 when 'files-download-url' then 300 when 'forwarded-file' then 60 when 'feedback-screenshot' then 20
    when 'subscription' then 20 end;
  c record;
  r record;
begin
  if uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if own is null then raise exception 'Unknown limit' using errcode = '22023'; end if;
  -- Always in this order, so two calls never wait for each other
  for c in select * from (values (1, 'all', 300), (2, rate_take.what, own)) x(nth, kind, most) order by nth loop
    insert into public.rate_counts as k (user_id, what, since, calls) values (uid, c.kind, now(), 1)
      on conflict (user_id, what) do update set
        since = case when k.since > now() - interval '1 minute' then k.since else now() end,
        calls = case when k.since > now() - interval '1 minute' then least(k.calls, c.most) + 1 else 1 end
      returning k.calls, k.since into r;
    if r.calls > c.most then
      return greatest(1, ceil(extract(epoch from r.since + interval '1 minute' - now())))::int;
    end if;
  end loop;
  return 0;
end $$;
