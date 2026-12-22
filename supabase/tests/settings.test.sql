begin;
select plan(23);

insert into auth.users (id, email) values
  ('a0000000-0000-4000-8000-000000000001', 'fb-a@example.com'),
  ('a0000000-0000-4000-8000-000000000002', 'fb-b@example.com');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$insert into public.feedback (user_id, kind, message, platform, language)
    values ('a0000000-0000-4000-8000-000000000001', 'bug', 'Toast covers the tab bar', 'android', 'en')$$,
  'a user can send feedback');
select throws_ok(
  $$insert into public.feedback (user_id, kind, message)
    values ('a0000000-0000-4000-8000-000000000002', 'bug', 'not mine')$$,
  '42501', null, 'but not as someone else');
select throws_ok(
  $$insert into public.feedback (user_id, kind, message) values ('a0000000-0000-4000-8000-000000000001', 'bug', '')$$,
  '23514', null, 'an empty message is refused');
select is((select count(*)::int from public.feedback), 1, 'a user reads their own feedback');
select throws_ok(
  $$update public.feedback set message = 'changed'$$, '42501', null, 'feedback cannot be changed');

select lives_ok(
  $$insert into public.consents (user_id, purpose, granted, notice_version)
    values ('a0000000-0000-4000-8000-000000000001', 'analytics', true, 'v1')$$,
  'a user records a consent');
select throws_ok(
  $$insert into public.consents (user_id, purpose, granted, notice_version)
    values ('a0000000-0000-4000-8000-000000000002', 'analytics', true, 'v1')$$,
  '42501', null, 'but not for someone else');

reset role;
insert into public.app_releases (platform, latest_version, min_supported_version) values ('android', '1.1.0', '1.0.0');
set local role anon;
select is((select latest_version from public.app_releases where platform = 'android'), '1.1.0',
  'anyone can read the latest release');

-- Limits (20261222122000_limits.sql)
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}';
insert into public.feedback (user_id, kind, message, created_at) values ('a0000000-0000-4000-8000-000000000001', 'idea', 'old', '2020-01-01');
select is((select count(*)::int from public.feedback where created_at < now() - interval '1 hour'), 0, 'the time of feedback is the server''s');
insert into public.feedback (user_id, kind, message)
  select 'a0000000-0000-4000-8000-000000000001', 'idea', 'n' || n from generate_series(1, 48) n;
select throws_ok(
  $$insert into public.feedback (user_id, kind, message) values ('a0000000-0000-4000-8000-000000000001', 'idea', 'one more')$$,
  '54000', 'too_many', 'fifty messages a day');
select throws_ok(
  $$insert into public.consents (user_id, purpose, granted, notice_version)
    select 'a0000000-0000-4000-8000-000000000001', 'analytics', true, 'v' from generate_series(1, 101)$$,
  '54000', 'too_many', 'a hundred choices a day');
select lives_ok(
  $$insert into public.consents (user_id, purpose, granted, notice_version, created_at)
    select 'a0000000-0000-4000-8000-000000000001', 'analytics', true, 'v', '2030-01-01' from generate_series(1, 90)$$, 'up to then all is well');
select is((select count(*)::int from public.consents where created_at > now()), 0, 'nobody agrees in the future');
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$insert into public.feedback (user_id, kind, message) values ('a0000000-0000-4000-8000-000000000002', 'idea', 'hello')$$, 'others can still write');

-- Calls a minute
select is((select max(public.rate_take('ai-extract')) from generate_series(1, 10)), 0, 'ten readings a minute');
select cmp_ok(public.rate_take('ai-extract'), '>', 0, 'then wait');
select is(public.rate_take('sync-push'), 0, 'other calls go on');
select throws_ok($$select public.rate_take('anything')$$, '22023', null, 'only known calls are counted');
select throws_ok($$select * from public.rate_counts$$, '42501', null, 'the counts are the server''s');
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.rate_take('ai-extract'), 0, 'and other people');
reset role;
update public.rate_counts set since = now() - interval '61 seconds' where user_id = 'a0000000-0000-4000-8000-000000000002';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(public.rate_take('ai-extract'), 0, 'after a minute it starts again');
select is((select count(*)::int from generate_series(1, 320) n where public.rate_take(case when n % 2 = 0 then 'sync-pull' else 'files-download-url' end) > 0),
  21, 'three hundred calls of all kinds');
set local role anon;
select throws_ok($$select public.rate_take('sync-pull')$$, '42501', null, 'signed out: not at all');
reset role;

select * from finish();
rollback;
