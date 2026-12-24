-- What needs a paid plan: 20261224220000_paid_rules.sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
insert into auth.users (id, email, aud, role)
  select ('fb000000-0000-4000-8000-00000000000' || n)::uuid, 'paid' || n || '@example.com', 'authenticated', 'authenticated'
  from generate_series(1, 4) n;
create function pg_temp.u(n int) returns uuid language sql immutable as
  $$ select ('fb000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.act(n int) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true) $$;
create function pg_temp.plan(n int, p text) returns void language sql as $$
  insert into public.entitlements (user_id, plan, source) values (pg_temp.u(n), p::public.plan_code, 'manual')
  on conflict (user_id) do update set plan = excluded.plan, source = 'manual' $$;

select pg_temp.act(1);
select throws_ok($$select public.vault_create('Garg family')$$, 'P0001', 'family_plan', 'not on the Free plan');
select pg_temp.plan(1, 'plus');
select throws_ok($$select public.vault_create('Garg family')$$, 'P0001', 'family_plan', 'nor on Plus');
select pg_temp.plan(1, 'family');
create temp table f as select public.vault_create('Garg family') v;
select isnt((select v from f), null, 'on Family it is made');
insert into public.vault_members (vault_id, user_id, role) select v, pg_temp.u(n), 'member' from f, generate_series(2, 3) n;

select is(public.messages_allowed(pg_temp.u(1)), true, 'who pays gets the summary and WhatsApp');
select is(public.messages_allowed(pg_temp.u(2)), true, 'and so does the family');
select is(public.messages_allowed(pg_temp.u(4)), false, 'nobody else');

select throws_ok($$select public.vault_member_update((select v from f), pg_temp.u(2), 'owner')$$, 'P0001', 'family_plan_owner',
  'a paid family goes only to somebody with the Family plan');
select pg_temp.plan(1, 'free');
select is(public.family_of(pg_temp.u(1)), (select v from f), 'without the plan the family stays');
select lives_ok($$select public.vault_rename((select v from f), 'Garg home')$$, 'and can be changed');
select is(public.messages_allowed(pg_temp.u(2)), false, 'but the paid messages stop for all');
select is((select public.message_prefs_get()->>'allowed'), 'false', 'and the app is told');
select lives_ok($$select public.vault_member_update((select v from f), pg_temp.u(2), 'owner')$$, 'it can be handed to anybody then');
select is((select owner_id from public.vaults where id = (select v from f)), pg_temp.u(2), 'and is');
select * from finish();
rollback;
