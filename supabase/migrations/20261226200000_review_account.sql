-- The account Google Play's reviewers use (03_API_DESIGN.md section 3; functions/review-sign-in). They
-- can't read an emailed code, so theirs is always the same, and guessing it has to be slow.
create table public.review_tries (
  id bigint      generated always as identity primary key,
  at timestamptz not null default now()
);
alter table public.review_tries enable row level security;  -- server only
revoke all on public.review_tries from public, anon, authenticated;

-- Counts one try. False after 20 in an hour, right or wrong: all million codes would take years.
create function public.review_take() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  -- One at a time, so many at once can't all see room for one more
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('review_take'));
  delete from public.review_tries t where t.at < now() - interval '1 hour';
  if (select count(*) from public.review_tries) >= 20 then return false; end if;
  insert into public.review_tries default values;
  return true;
end $$;

-- The account at this address when a reviewer has deleted it (it is erased 30 days later), else null
create function public.review_deleted(address text) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u join public.profiles p on p.id = u.id
    where u.email = address and p.deleted_at is not null
$$;

-- Google looks at everything, so the account has the biggest plan. Nothing is paid, and nothing shows in sales.
create function public.review_plan(uid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.entitlements set plan = 'family', period = null, source = 'review', expires_at = null,
    updated_at = now()
    where user_id = uid and (plan <> 'family' or expires_at is not null)
$$;

revoke execute on function public.review_take(), public.review_deleted(text), public.review_plan(uuid)
  from public, anon, authenticated;
grant execute on function public.review_take(), public.review_deleted(text), public.review_plan(uuid)
  to service_role;

-- As before (20261226120000_admin_growth.sql), without this account: nobody paid for its plan
create or replace function public.admin_users(period text default '30d') returns jsonb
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
      and not exists (select 1 from public.entitlements e where e.user_id = f.id and e.source = 'review')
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
