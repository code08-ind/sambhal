-- "Near you" on Service centres: each search at Google Maps costs money, so there is a limit for each
-- person and one for everybody together. Where they searched is never kept, only how often.
alter table public.usage_counters drop constraint usage_counters_metric_check;
alter table public.usage_counters add constraint usage_counters_metric_check
  check (metric in ('ai_extract', 'ai_qa', 'inbound', 'storage_bytes', 'places'));
create index usage_counters_places on public.usage_counters(month) where metric = 'places';

-- For service-centres-near (service role). 'ok' counts one search.
create function public.places_start(uid uuid, each int, together int) returns text
language plpgsql security invoker set search_path = '' as $$
declare got int;
begin
  if not exists (select 1 from public.profiles p where p.id = uid and p.deleted_at is null) then return 'forbidden'; end if;
  if (select coalesce(sum(u.value), 0) from public.usage_counters u
      where u.metric = 'places' and u.month = public.usage_month()) >= together then return 'quota'; end if;
  insert into public.usage_counters as u (user_id, month, metric, value) values (uid, public.usage_month(), 'places', 1)
    on conflict (user_id, month, metric) do update set value = u.value + 1 where u.value < each;
  get diagnostics got = row_count;
  return case when got = 1 then 'ok' else 'quota' end;
end $$;
revoke all on function public.places_start(uuid, int, int) from public, anon, authenticated;
grant execute on function public.places_start(uuid, int, int) to service_role;
