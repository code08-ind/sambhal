-- The account of Google Play's reviewers: 20261226200000_review_account.sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);
delete from public.review_tries;

select is((select count(*) from generate_series(1, 20) where public.review_take()), 20::bigint, '20 tries an hour');
select is(public.review_take(), false, 'and no more');
update public.review_tries set at = now() - interval '61 minutes';
select is(public.review_take(), true, 'until an hour later');
select is((select count(*) from public.review_tries), 1::bigint, 'old ones are not kept');

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000e1', 'reviewer@example.com'),
  ('00000000-0000-4000-8000-0000000000e2', 'somebody@example.com');
select is(public.review_deleted('reviewer@example.com'), null, 'an account in use is not a deleted one');
update public.profiles set deleted_at = now() where id = '00000000-0000-4000-8000-0000000000e1';
select is(public.review_deleted('reviewer@example.com'), '00000000-0000-4000-8000-0000000000e1', 'a deleted one is found');

select public.review_plan('00000000-0000-4000-8000-0000000000e1');
select is(public.current_plan('00000000-0000-4000-8000-0000000000e1')::text, 'family', 'the reviewer has every feature');
select is(public.current_plan('00000000-0000-4000-8000-0000000000e2')::text, 'free', 'and nobody else');

set local role authenticated;
select throws_ok($$select public.review_plan('00000000-0000-4000-8000-0000000000e2')$$, '42501', null, 'people can''t give themselves a plan');
select throws_ok($$select public.review_deleted('somebody@example.com')$$, '42501', null, 'or ask about an address');
set local role anon;
select throws_ok($$select public.review_take()$$, '42501', null, 'or use up the tries');
select throws_ok($$select * from public.review_tries$$, '42501', null, 'or see them');
reset role;
select * from finish();
rollback;
