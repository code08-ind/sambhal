-- Whether an address has an account, without sending a code: 20261224200000_account_taken.sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);
delete from public.account_checks;
insert into auth.users (id, email, phone, email_confirmed_at, phone_confirmed_at, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'taken@example.com', '919811100031', now(), now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'halfway@example.com', '919811100032', null, null, 'authenticated', 'authenticated');

select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.1"}', true);
set local role anon;
select is(public.account_taken(' Taken@Example.com '), 'yes', 'an email with an account');
select is(public.account_taken('new@example.com'), 'no', 'one without');
select is(public.account_taken('halfway@example.com'), 'no', 'one whose first code was never typed');
select is(public.account_taken('+919811100031'), 'yes', 'a number with an account');
select is(public.account_taken('+919811100032'), 'no', 'one never confirmed');
select is(public.account_taken(''), 'no', 'nothing');
select throws_ok($$select * from public.account_checks$$, '42501', null, 'nobody can read who asked');
reset role;
insert into public.account_checks (who) select who from public.account_checks, generate_series(1, 5);
set local role anon;
select is(public.account_taken('taken@example.com'), 'wait', 'thirty questions, then a rest');
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.2"}', true);
select is(public.account_taken('taken@example.com'), 'yes', 'others aren''t held up');
reset role;
select * from finish();
rollback;
