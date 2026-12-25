begin;
select plan(9);
delete from public.feedback;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', 'copy@example.com', now());

set local role anon;
select throws_ok($$select * from public.feedback_to_copy()$$, '42501');
select throws_ok($$select public.feedback_copied(gen_random_uuid())$$, '42501');
reset role;

insert into public.feedback (user_id, kind, message, reply_email, created_at) values
  ('00000000-0000-4000-8000-0000000000c1', 'bug', 'mine', 'Copy@example.com', now() - interval '3 hours'),
  ('00000000-0000-4000-8000-0000000000c1', 'bug', 'other address', 'victim@example.com', now() - interval '2 hours'),
  (null, 'bug', 'no account', 'copy@example.com', now() - interval '1 hour'),
  (null, 'idea', 'no address', null, now());
set local role service_role;
select results_eq($$select message, own from public.feedback_to_copy()$$,
  $$values ('mine', true), ('other address', false), ('no account', false)$$,
  'the words go back only to the writer''s own confirmed address');
select public.feedback_copied((select id from public.feedback_to_copy() where message = 'mine'));
select is((select count(*)::int from public.feedback_to_copy()), 2, 'each once');
reset role;

insert into public.feedback (kind, message, reply_email) values
  ('bug', 'third', 'copy@example.com'), ('bug', 'again 1', 'victim@example.com'), ('bug', 'again 2', 'victim@example.com');
select is((select count(*)::int from public.feedback_to_copy() where lower(reply_email) = 'copy@example.com'), 1,
  'two a day to one address, counting the one sent');
select is((select count(*)::int from public.feedback_to_copy() where reply_email = 'victim@example.com'), 2);
update public.feedback_copy set sent_at = now() - interval '25 hours';
select is((select count(*)::int from public.feedback_to_copy() where reply_email = 'copy@example.com'), 2,
  'the rest the next day');

delete from public.feedback;
insert into public.feedback (kind, message, reply_email) select 'bug', 'n' || n, 'p' || n || '@example.com' from generate_series(1, 45) n;
select is((select count(*)::int from public.feedback_to_copy()), 10, 'ten at a time');
insert into public.feedback_copy (feedback_id) select id from public.feedback order by message limit 30;
select is((select count(*)::int from public.feedback_to_copy()), 0, 'no more than 30 a day');
select * from finish();
rollback;
