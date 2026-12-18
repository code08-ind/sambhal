begin;
select plan(13);
insert into auth.users (id, email) values ('a1000000-0000-4000-8000-000000000001', 'ai@example.com');
create function pg_temp.start() returns jsonb language sql as $$ select public.ai_start('a1000000-0000-4000-8000-000000000001', 'test') $$;
create function pg_temp.used() returns int language sql as $$
  select value::int from public.usage_counters where user_id = 'a1000000-0000-4000-8000-000000000001' and metric = 'ai_extract' $$;

select is(pg_temp.start()->>'outcome', 'consent_off', 'nothing without the consent');
insert into public.consents (user_id, purpose, granted, notice_version) values ('a1000000-0000-4000-8000-000000000001', 'ai_processing', true, 'v1');
create temp table j as select pg_temp.start() r;
select is((select r->>'outcome' from j), 'ok', 'with it, a reading starts');
select is(pg_temp.used(), 1, 'and counts');
select lives_ok($$select public.ai_finish((select (r->>'job')::uuid from j), 'timeout', null, null)$$, 'it fails');
select is(pg_temp.used(), 0, 'so it does not count');
select public.ai_finish((select (r->>'job')::uuid from j), 'timeout', null, null);
select is(pg_temp.used(), 0, 'ending twice changes nothing');
select is((select count(*)::int from generate_series(1, 5) n where pg_temp.start()->>'outcome' = 'ok'), 5, 'five a month on the free plan');
select is(pg_temp.start()->>'outcome', 'quota', 'the sixth is refused');
update public.entitlements set plan = 'plus' where user_id = 'a1000000-0000-4000-8000-000000000001';
select is((select count(*)::int from generate_series(1, 6) n where pg_temp.start()->>'outcome' = 'ok'), 4, 'ten a minute at most');
select is(pg_temp.start()->>'outcome', 'too_fast', 'and says so');
set local request.jwt.claims = '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select is(public.ai_usage(), '{"used": 9, "limit": 300}'::jsonb, 'the app sees what is left');
select throws_ok($$select public.ai_start(auth.uid(), 'x')$$, '42501', null, 'but cannot start one itself');
select throws_ok($$select * from public.ai_jobs$$, '42501', null, 'or read the log');
select * from finish();
rollback;
