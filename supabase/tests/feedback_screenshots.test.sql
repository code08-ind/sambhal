begin;
select plan(4);
delete from public.files_to_delete;  -- what other tests left in a local database

insert into auth.users (id, email) values ('a0000000-0000-4000-8000-000000000001', 'shot@example.com');
insert into public.feedback (id, user_id, kind, message) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'bug', 'with a picture'),
  ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'bug', 'without');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$update public.feedback set screenshot_key = 'v/x'$$, '42501', null,
  'the app cannot say where a picture is');
set local role service_role;
select lives_ok(
  $$update public.feedback set screenshot_key = 'feedback/a/b.jpg' where message = 'with a picture'$$,
  'the function can');
reset role;
set local request.jwt.claims = '';

select lives_ok($$select public.erase_account('a0000000-0000-4000-8000-000000000001')$$, 'the account is erased');
select is((select array_agg(file_key) from public.files_to_delete where file_key like 'feedback/%'),
  array['feedback/a/b.jpg'], 'and the picture goes with it');

select * from finish();
rollback;
