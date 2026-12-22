-- Metrics and health: right numbers, said only when something is wrong, and closed to everybody else.
begin;
select plan(17);

insert into auth.users (id, email) values ('ab000000-0000-4000-8000-000000000001', 'metrics1@example.com');
create function pg_temp.m(d date, n text) returns bigint language sql as
  $$ select value from public.daily_metrics where day = d and name = n $$;
create function pg_temp.says(word text) returns boolean language sql as
  $$ select exists (select 1 from public.health_problems() p where p like '%' || word || '%') $$;

-- A day long ago, so other rows in this database don't count
update public.profiles set created_at = '2020-01-09 18:30:00+00' where id = 'ab000000-0000-4000-8000-000000000001';
select public.record_metrics('2020-01-09');
select public.record_metrics('2020-01-10');
select is(pg_temp.m('2020-01-10', 'accounts_new'), 1::bigint, 'a day starts at midnight in India');
select is(pg_temp.m('2020-01-09', 'accounts_new'), 0::bigint, 'and the day before does not count it');
select cmp_ok(pg_temp.m('2020-01-10', 'database_bytes'), '>', 0::bigint, 'size is written');
select is((select count(*) from public.daily_metrics where day = '2020-01-10' and value is null), 0::bigint, 'no empty numbers');
select lives_ok($$select public.record_metrics('2020-01-10')$$, 'writing a day again is fine');

delete from public.purge_runs;
delete from public.daily_metrics;
select ok(pg_temp.says('purge has not run'), 'a missed purge is said');
select ok(pg_temp.says('metrics were not written'), 'missed metrics are said');
select public.purge();
select public.record_metrics();
select ok(not pg_temp.says('purge has not run'), 'and not after it ran');
select ok(not pg_temp.says('metrics were not written'), 'the same for metrics');

insert into public.files_to_delete (file_key, created_at) values ('files/monitoring-test', now() - interval '3 days');
select ok(pg_temp.says('waited two days'), 'files nobody deletes are said');

insert into net._http_response (id, status_code, created) values (-1, 200, now());
delete from net._http_response where id <> -1;
select ok(not pg_temp.says('calls from the database'), 'an answer that is fine is not said');
insert into net._http_response (id, status_code, created) values (-2, 500, now());
select ok(pg_temp.says('1 calls from the database'), 'a function that fails is said');

select is((select count(*)::int from cron.job where jobname in ('metrics', 'cron-history')), 2, 'both jobs are scheduled');

select ok(not has_table_privilege('authenticated', 'public.daily_metrics', 'select'), 'people cannot read the metrics');
select ok(not has_table_privilege('anon', 'public.daily_metrics', 'select'), 'nor can visitors');
select ok(not has_function_privilege('authenticated', 'public.health_problems()', 'execute'), 'nor the problems');
select ok(not has_function_privilege('authenticated', 'public.record_metrics(date)', 'execute'), 'nor write them');

select * from finish();
rollback;
