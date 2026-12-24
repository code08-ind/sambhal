-- Paying once, and moving between plans (03_API_DESIGN.md section 10.1). A purchase is a subscription (sub_,
-- renews by itself) or an order (order_, paid once). It starts at once, or when the time already paid for ends.
alter table public.subscriptions
  drop constraint subscriptions_id_check,
  add constraint subscriptions_id_check check (id ~ '^(sub|order)_[A-Za-z0-9]{1,40}$'),
  add column starts_at timestamptz,                                  -- null: at once
  add column credit_paise int not null default 0 check (credit_paise >= 0), -- taken off for time not used
  add column replaces text[] not null default '{}',                  -- whose time that was: they end when this is paid
  add column bought_at timestamptz;                                  -- when it was paid for, or agreed to
update public.subscriptions set bought_at = created_at where paid_until is not null;

create or replace function public.plan_refresh(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare best record;
begin
  perform pg_advisory_xact_lock(hashtextextended('plan:' || uid, 0));
  select s.plan, s.period, x.ends into best
    from public.subscriptions s,
      lateral (select s.paid_until + case when s.status in ('active', 'authenticated', 'pending')
        and not s.cancel_at_end then interval '4 days' else interval '0' end as ends) x
    where s.user_id = uid and x.ends > now() and coalesce(s.starts_at, now()) <= now()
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

-- Ends what a purchase was exchanged for, once it is paid. The function then stops its renewals at Razorpay.
create function public.plan_replace(ids text[], uid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.subscriptions set paid_until = least(paid_until, now()), updated_at = now()
    where id = any(ids) and user_id = uid
$$;

create or replace function public.subscription_apply(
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
  -- Agreed to now, charged when it starts: on from then, with the same few days as a renewal
  if now_status = 'authenticated' and s.starts_at is not null then
    s.paid_until := coalesce(s.paid_until, s.starts_at);
  end if;
  if s.paid_until is not null then s.bought_at := coalesce(s.bought_at, now()); end if;
  -- Stopped at once (a refund), not at the end of the period
  if now_status = 'cancelled' and ended is not null then s.paid_until := least(s.paid_until, ended); end if;
  update public.subscriptions set status = now_status, paid_count = times_paid, paid_until = s.paid_until,
    bought_at = s.bought_at, updated_at = now() where id = sub;
  if s.user_id is not null then perform public.plan_refresh(s.user_id); end if;
  return true;
end $$;

-- Notes what Razorpay says about an order: paid, or paid and given back in full
create function public.order_apply(ord text, refunded boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.subscriptions;
  length interval;
  start timestamptz;
  late boolean;
begin
  select * into s from public.subscriptions x where x.id = ord for update;
  if s.id is null then return false; end if;
  if refunded then
    update public.subscriptions set status = 'refunded', paid_until = least(paid_until, now()), updated_at = now()
      where id = ord and status <> 'refunded';
  elsif s.status = 'created' then
    length := case s.period when 'year' then interval '1 year' else interval '1 month' end;
    -- Paid long after the price was worked out: what was taken off may be used up by now, so it gives the
    -- time that was paid for, and nothing else ends
    late := s.credit_paise > 0 and s.created_at < now() - interval '4 days';
    if late then length := length * ((s.amount_paise - s.credit_paise)::float8 / s.amount_paise); end if;
    -- Whole days in India, as Razorpay counts its periods
    start := greatest(s.starts_at, date_trunc('day', now(), 'Asia/Kolkata'));
    update public.subscriptions set status = 'paid', paid_count = 1, cancel_at_end = true, bought_at = now(),
      starts_at = case when s.starts_at > now() then s.starts_at end,
      paid_until = ((start at time zone 'Asia/Kolkata') + length) at time zone 'Asia/Kolkata', updated_at = now()
      where id = ord;
    if not late then perform public.plan_replace(s.replaces, s.user_id); end if;
  end if;
  if s.user_id is not null then perform public.plan_refresh(s.user_id); end if;
  return true;
end $$;

-- As before, with how it was paid for and what comes after it
create or replace function public.plan_status(uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'plan', public.current_plan(uid),
    'from_family', public.own_plan(uid) = 'free' and public.current_plan(uid) <> 'free',
    'period', s.period, 'paid_until', s.paid_until, 'amount_paise', s.amount_paise,
    'renews', coalesce(s.status in ('active', 'authenticated', 'pending') and not s.cancel_at_end, false),
    'payment_failed', coalesce(s.status in ('pending', 'halted'), false),
    'next', (select jsonb_build_object('plan', n.plan, 'period', n.period, 'starts', n.starts_at,
        'until', case when n.paid_count > 0 then n.paid_until end, 'renews', not n.cancel_at_end)
      from public.subscriptions n where n.user_id = uid and n.starts_at > now()
        and (n.status = 'paid' or (n.status in ('active', 'authenticated') and not n.cancel_at_end))
      order by n.starts_at, n.bought_at desc limit 1))
  from (select 1) one left join lateral (
    select * from public.subscriptions x where x.user_id = uid and x.paid_until is not null
      and coalesce(x.starts_at, now()) <= now() and x.plan = public.own_plan(uid)
      order by x.paid_until desc limit 1) s on true
$$;

-- What was bought ahead starts by itself
create function public.plans_due() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  for uid in select distinct s.user_id from public.subscriptions s
    where s.user_id is not null and s.paid_until > s.starts_at - interval '1 second'
      and s.starts_at between now() - interval '1 day' and now()
      and not exists (select 1 from public.entitlements e
        where e.user_id = s.user_id and e.updated_at >= s.starts_at)
  loop
    perform public.plan_refresh(uid);
  end loop;
end $$;
select cron.schedule('plans-due', '*/5 * * * *', 'select public.plans_due()');

revoke all on function public.plan_replace(text[], uuid), public.order_apply(text, boolean), public.plans_due()
  from public, anon, authenticated;
grant execute on function public.order_apply(text, boolean) to service_role;
