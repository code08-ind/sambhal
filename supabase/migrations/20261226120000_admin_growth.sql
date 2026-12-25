-- "Users" and "Sales" in the admin panel (04_SYSTEM_DESIGN.md section 7a): how many people joined, use the app
-- and pay. Totals only, never a row for a person: the privacy policy promises that nobody is profiled.
-- The team's own accounts are left out, so that tests don't count.

create function public.admin_since(period text) returns timestamptz
language sql stable set search_path = '' as $$
  -- Whole days in India. Null: from the start
  select case period when 'all' then null else
    ((now() at time zone 'Asia/Kolkata')::date
      - case period when 'today' then 0 when '7d' then 6 when '90d' then 89 else 29 end)::timestamp
    at time zone 'Asia/Kolkata' end
$$;

create function public.admin_users(period text default '30d') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  a constant timestamptz := public.admin_since($1);
  -- The same number of days just before, to compare with
  p constant timestamptz := a - (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '1 day'
    - (a at time zone 'Asia/Kolkata'));
  out jsonb;
begin
  perform public.admin_check();
  with people as materialized (
    select f.id, f.created_at, f.language, f.ui_mode, public.current_plan(f.id)::text as plan,
      d.seen, d.app_version, d.platform,
      a is null or d.seen >= a as active
    from public.profiles f
    left join lateral (select x.last_seen_at seen, x.app_version, x.platform from public.devices x
      where x.user_id = f.id order by x.last_seen_at desc limit 1) d on true
    where f.deleted_at is null and not exists (select 1 from public.admins m where m.user_id = f.id)
  ),
  using_it as (select * from people where active and seen is not null),
  did as (  -- bills, renewals and claims know who saved them last, not who made them
    select
      u.id in (select i.created_by from public.items i where i.deleted_at is null) thing,
      u.id in (select c.updated_by from public.documents c where c.deleted_at is null and c.updated_by is not null) bill,
      u.id in (select r.updated_by from public.renewals r where r.deleted_at is null and r.updated_by is not null) renewal,
      u.id in (select c.updated_by from public.claims c where c.deleted_at is null and c.updated_by is not null) claim,
      u.id in (select m.user_id from public.vault_members m join public.vaults v on v.id = m.vault_id
        where m.deleted_at is null and v.kind = 'family' and v.deleted_at is null) family,
      u.id in (select j.user_id from public.ai_jobs j where j.state = 'done') ai
    from people u where a is null or u.created_at >= a
  )
  select jsonb_build_object(
    'people', (select count(*) from people),
    'joined', (select count(*) from people where a is null or created_at >= a),
    'joined_before', case when a is not null then (select count(*) from people where created_at >= p and created_at < a) end,
    'active', (select count(*) from using_it),
    'paying', (select count(*) from people where plan <> 'free'),
    'things', (select count(*) from public.items i join people u on u.id = i.created_by where i.deleted_at is null and (a is null or i.created_at >= a)),
    'things_before', case when a is not null then (select count(*) from public.items i join people u on u.id = i.created_by
      where i.deleted_at is null and i.created_at >= p and i.created_at < a) end,
    -- Of those who joined 7 to 37 days ago: how many were seen a week or more after joining
    'came', (select count(*) from people where created_at < now() - interval '7 days' and created_at >= now() - interval '37 days'),
    'stayed', (select count(*) from people where created_at < now() - interval '7 days' and created_at >= now() - interval '37 days'
      and seen >= created_at + interval '7 days'),
    -- One row a day, days without anybody too
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date, 'joined',
        (select count(*) from people u where (u.created_at at time zone 'Asia/Kolkata')::date = g.day::date)) order by g.day), '[]')
      from generate_series(
        greatest(coalesce((a at time zone 'Asia/Kolkata')::date, (select min(created_at at time zone 'Asia/Kolkata')::date from people)),
          (now() at time zone 'Asia/Kolkata')::date - 364)::timestamp,
        (now() at time zone 'Asia/Kolkata')::date::timestamp, interval '1 day') g (day)),
    'did', (select jsonb_build_object('all', count(*), 'thing', count(*) filter (where thing), 'bill', count(*) filter (where bill),
      'renewal', count(*) filter (where renewal), 'claim', count(*) filter (where claim),
      'family', count(*) filter (where family), 'ai', count(*) filter (where ai)) from did),
    'plans', (select coalesce(jsonb_object_agg(x.k, x.n), '{}') from (select plan k, count(*) n from people group by 1) x),
    'versions', (select coalesce(jsonb_object_agg(x.k, x.n), '{}') from (select coalesce(app_version, '?') k, count(*) n from using_it
      group by 1 order by 2 desc limit 8) x),
    'platforms', (select coalesce(jsonb_object_agg(x.k, x.n), '{}') from (select platform k, count(*) n from using_it group by 1) x),
    'languages', (select coalesce(jsonb_object_agg(x.k, x.n), '{}') from (select language k, count(*) n from people group by 1) x),
    'modes', (select coalesce(jsonb_object_agg(x.k, x.n), '{}') from (select ui_mode k, count(*) n from people group by 1) x)
  ) into out;
  return out;
end $$;

-- Real payments only. What came in is before Razorpay's fee; a purchase that was refunded is counted apart.
create function public.admin_sales(period text default '30d') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  a constant timestamptz := public.admin_since($1);
  out jsonb;
begin
  perform public.admin_check();
  with sold as materialized (
    select s.*, coalesce(s.bought_at, s.created_at) as at,
      s.paid_until > now() and coalesce(s.starts_at, now()) <= now() and s.status <> 'refunded' as running
    from public.subscriptions s where s.live and s.paid_count > 0
  )
  select jsonb_build_object(
    'customers', (select count(distinct coalesce(user_id::text, id)) from sold where running),
    -- A year's price counts as a twelfth of it each month
    'monthly_paise', (select coalesce(sum(case period when 'year' then amount_paise / 12 else amount_paise end), 0)
      from sold where running and not cancel_at_end and id like 'sub\_%'),
    'bought', (select count(*) from sold where a is null or at >= a),
    'bought_paise', (select coalesce(sum(amount_paise - credit_paise), 0) from sold where (a is null or at >= a) and status <> 'refunded'),
    'refunded', (select count(*) from sold where status = 'refunded' and (a is null or updated_at >= a)),
    'ending', (select count(*) from sold where running and cancel_at_end),
    'plans', (select coalesce(jsonb_agg(x order by x->>'plan', x->>'period'), '[]') from (
      select jsonb_build_object('plan', plan, 'period', sold.period, 'count', count(*)) x from sold where running group by plan, sold.period) y),
    -- No name, email or number: Razorpay has those
    'latest', (select coalesce(jsonb_agg(x), '[]') from (
      select jsonb_build_object('at', at, 'plan', plan, 'period', sold.period, 'paise', amount_paise - credit_paise,
        'renews', id like 'sub\_%', 'status', case when status = 'refunded' then 'refunded'
          when not running then 'ended' when cancel_at_end then 'ending' else 'active' end) x
      from sold order by at desc limit 20) y),
    'ai', (select jsonb_build_object('calls', count(*), 'failed', count(*) filter (where j.state = 'failed'),
      'tokens_in', coalesce(sum(j.input_tokens), 0), 'tokens_out', coalesce(sum(j.output_tokens), 0)) from public.ai_jobs j where a is null or j.created_at >= a)
  ) into out;
  return out;
end $$;

revoke all on function public.admin_since(text), public.admin_users(text), public.admin_sales(text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_users(text), public.admin_sales(text) to authenticated;
