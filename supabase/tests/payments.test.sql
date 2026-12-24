-- Paid plans: 20261223200000_payments.sql (the rest is in functions/tests/payments_test.ts)
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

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

-- Paid once, and what comes next (20261225100000_plan_moves.sql)
insert into auth.users (id, email, raw_user_meta_data)
values ('fd000000-0000-4000-8000-000000000002', 'pay2@example.com', '{}'::jsonb);
create function pg_temp.st() returns jsonb language sql as
  $$ select public.plan_status('fd000000-0000-4000-8000-000000000002') $$;
insert into public.subscriptions (id, user_id, plan, period, amount_paise, live)
values ('order_a', 'fd000000-0000-4000-8000-000000000002', 'plus', 'month', 12900, true);
select public.order_apply('order_a', false);
select is(pg_temp.st() ->> 'plan', 'plus', 'an order that is paid turns the plan on');
select is((pg_temp.st() ->> 'paid_until')::timestamptz,
  (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '1 month') at time zone 'Asia/Kolkata',
  'for a month, to midnight in India');
insert into public.subscriptions (id, user_id, plan, period, amount_paise, live, credit_paise, replaces)
values ('order_b', 'fd000000-0000-4000-8000-000000000002', 'family', 'month', 24900, true, 12900, '{order_a}');
select public.order_apply('order_b', false);
select is(pg_temp.st() ->> 'plan', 'family', 'exchanged for Family');
select ok((select paid_until <= now() from public.subscriptions where id = 'order_a'), 'and Plus has ended');
insert into public.subscriptions (id, user_id, plan, period, amount_paise, live, starts_at)
values ('order_c', 'fd000000-0000-4000-8000-000000000002', 'plus', 'year', 99900, true, now() + interval '20 days');
select public.order_apply('order_c', false);
select is(pg_temp.st() #>> '{next,plan}', 'plus', 'the next one waits for its day');
select is(pg_temp.st() ->> 'plan', 'family', 'and changes nothing until then');
update public.subscriptions set paid_until = now() - interval '1 minute' where id = 'order_b';
update public.subscriptions set starts_at = now() - interval '1 minute' where id = 'order_c';
update public.entitlements set updated_at = now() - interval '1 hour', expires_at = now() - interval '1 minute'
  where user_id = 'fd000000-0000-4000-8000-000000000002';
select public.plans_due();
select is(pg_temp.st() ->> 'plan', 'plus', 'on its day it starts by itself');
-- The price was worked out long ago, when more was left of the old plan
insert into public.subscriptions (id, user_id, plan, period, amount_paise, live, credit_paise, replaces, created_at)
values ('order_d', 'fd000000-0000-4000-8000-000000000002', 'family', 'year', 200000, true, 100000, '{order_c}',
  now() - interval '9 months');
select public.order_apply('order_d', false);
select ok((select paid_until < now() + interval '7 months' from public.subscriptions where id = 'order_d'),
  'an old price gives only the time that was paid for');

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
