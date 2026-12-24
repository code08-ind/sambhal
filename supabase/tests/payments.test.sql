-- Paid plans: 20261223200000_payments.sql (the rest is in functions/tests/payments_test.ts)
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data)
values ('fd000000-0000-4000-8000-000000000001', 'pay1@example.com', '{}'::jsonb);
insert into public.subscriptions (id, user_id, plan, period, amount_paise, live)
values ('sub_a', 'fd000000-0000-4000-8000-000000000001', 'plus', 'month', 12900, true),
       ('sub_b', 'fd000000-0000-4000-8000-000000000001', 'family', 'year', 199900, true);
create function pg_temp.now_on() returns text language sql as
  $$ select public.current_plan('fd000000-0000-4000-8000-000000000001')::text $$;

select is(pg_temp.now_on(), 'free', 'an unpaid checkout gives nothing');
select public.subscription_apply('sub_a', 'active', 1, now() + interval '1 month', null);
select is(pg_temp.now_on(), 'plus', 'a charge turns the plan on');
select public.subscription_apply('sub_b', 'active', 1, now() + interval '1 year', null);
select is(pg_temp.now_on(), 'family', 'the bigger of two plans counts');
select public.subscription_apply('sub_b', 'cancelled', 1, now() + interval '1 year', now());
select is(pg_temp.now_on(), 'plus', 'stopped at once (a refund): it ends now, and the other one counts');
select is(public.subscription_apply('sub_none', 'active', 1, now(), null), false, 'not ours');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fd000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok($$select * from public.subscriptions$$, '42501', null, 'people can''t read the payments table');
select throws_ok($$select public.subscription_apply('sub_a', 'active', 9, now(), null)$$, '42501', null, 'or say that they paid');
select throws_ok($$select public.plan_status('fd000000-0000-4000-8000-000000000001')$$, '42501', null, 'or ask about a person');
reset role;

select public.erase_account('fd000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.subscriptions where user_id is null and id in ('sub_a', 'sub_b')), 2,
  'the record of a sale stays, without the person');
select * from finish();
rollback;
