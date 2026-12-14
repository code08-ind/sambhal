begin;
select plan(8);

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

select * from finish();
rollback;
