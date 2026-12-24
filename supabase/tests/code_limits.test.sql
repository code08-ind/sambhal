-- Limits on log-in codes: 20261223210000_code_limits.sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
delete from public.code_sends;

select is(public.code_take('919811100021'), 'ok', 'the first code goes');
select is(public.code_take('919811100021'), 'wait', 'not another at once');
select is(public.code_take('919811100022'), 'ok', 'another number isn''t held up');
update public.code_sends set sent_at = now() - interval '2 minutes';
insert into public.code_sends (phone, sent_at)
  select '919811100021', now() - interval '1 hour' from generate_series(1, 4);
select is(public.code_take('919811100021'), 'number', 'five a day for one number');
update public.code_sends set sent_at = now() - interval '25 hours' where phone = '919811100021';
select is(public.code_take('919811100021'), 'ok', 'and again a day later');
insert into public.code_sends (phone, sent_at)
  select 'x' || n, now() - interval '1 hour' from generate_series(1, 198) n;
select is(public.code_take('919811100023'), 'all', 'and a limit for everybody together');

set local role anon;
select throws_ok($$select public.code_take('919811100024')$$, '42501', null, 'people can''t use it up directly');
select throws_ok($$select * from public.code_sends$$, '42501', null, 'or read the numbers');
reset role;
select * from finish();
rollback;
