-- The free plan backs up 10 items (it was 100; the owner's decision, 23 Dec 2026). Items over the limit
-- stay on the phone. The app's copy of the number: FREE_ITEM_LIMIT in packages/shared/src/plans.ts.
create or replace function public.item_cloud_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 10 else null end
$$;
