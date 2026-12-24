-- The number a helper shows the person they help: 20261223120000_helper_phones.sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email, raw_user_meta_data)
select ('fc000000-0000-4000-8000-00000000000' || n)::uuid, 'call' || n || '@example.com', '{}'::jsonb
from generate_series(1, 3) n;
update public.profiles set ui_mode = 'simple' where email = 'call2@example.com';

create function pg_temp.who(n int) returns uuid language sql immutable as
  $$ select ('fc000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.as_user(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.who(n), 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create temp table got (v uuid);
insert into public.entitlements (user_id, plan, source) select pg_temp.who(1), 'family', 'manual' on conflict (user_id) do update set plan = excluded.plan, source = excluded.source;
grant all on got to authenticated;

-- Amit (1) owns the vault, Sunita (2) is in Simple Mode, Rohan (3) is an admin
select pg_temp.as_user(1);
insert into got select public.vault_create('Garg family');
reset role;
insert into public.vault_members (vault_id, user_id, role) select v, pg_temp.who(2), 'member' from got;
insert into public.vault_members (vault_id, user_id, role) select v, pg_temp.who(3), 'admin' from got;

select pg_temp.as_user(1);
select throws_ok($$select public.helper_phone_set((select v from got), pg_temp.who(2), '+919876543210')$$,
  'P0001', 'forbidden', 'no number before the help is on');
select public.vault_member_update((select v from got), pg_temp.who(2), null, null, true);
select throws_ok($$select public.helper_phone_set((select v from got), pg_temp.who(2), '98765')$$,
  'P0001', 'bad_phone', 'a real Indian mobile number');
select lives_ok($$select public.helper_phone_set((select v from got), pg_temp.who(2), '+919876543210')$$, 'the helper adds a number');
select is((select phone from public.helper_phones), '+919876543210', 'and sees it');
select lives_ok($$select public.helper_phone_set((select v from got), pg_temp.who(2), '+919876500000')$$, 'and changes it');
select throws_ok($$insert into public.helper_phones select v, pg_temp.who(3), pg_temp.who(1), '+919876543210' from got$$,
  '42501', null, 'the table itself is closed');

select pg_temp.as_user(2);
select is((select phone from public.helper_phones), '+919876500000', 'the person helped sees it');
select throws_ok($$select public.helper_phone_set((select v from got), pg_temp.who(2), '+919999999999')$$,
  'P0001', 'forbidden', 'but cannot change it');
select ok(public.sync_pull(0)::text not like '%9876500000%', 'it is not in what phones sync');

select pg_temp.as_user(3);
select is((select count(*)::int from public.helper_phones), 0, 'another member, even an admin, does not see it');
select public.helper_phone_set((select v from got), pg_temp.who(2), null);
select throws_ok($$select public.helper_phone_set((select v from got), pg_temp.who(2), '+919999999999')$$,
  'P0001', 'forbidden', 'or replace it');
reset role;
select is((select phone from public.helper_phones where vault_id = (select v from got)), '+919876500000', 'or remove it');
set local role anon;
select throws_ok($$select phone from public.helper_phones$$, '42501', null, 'nobody sees it signed out');
reset role;

select pg_temp.as_user(1);
select public.helper_phone_set((select v from got), pg_temp.who(2), null);
select is((select count(*)::int from public.helper_phones where vault_id = (select v from got)), 0, 'the helper removes it');

-- It goes when the help does
select public.helper_phone_set((select v from got), pg_temp.who(2), '+919876543210');
select pg_temp.as_user(2);
select public.vault_member_update((select v from got), pg_temp.who(2), null, null, false);
reset role;
select is((select count(*)::int from public.helper_phones where vault_id = (select v from got)), 0, 'when the person helped ends it');
select pg_temp.as_user(1);
select public.vault_member_update((select v from got), pg_temp.who(2), null, null, true);
select public.helper_phone_set((select v from got), pg_temp.who(2), '+919876543210');
select pg_temp.as_user(3);
select public.vault_member_update((select v from got), pg_temp.who(2), null, null, true);
select is((select count(*)::int from public.helper_phones where vault_id = (select v from got)), 0, 'when someone else takes over: their number is not known');
select public.helper_phone_set((select v from got), pg_temp.who(2), '+919876511111');
reset role;
select public.family_on_account_delete(pg_temp.who(3));
select is((select count(*)::int from public.helper_phones where vault_id = (select v from got)), 0, 'when the helper deletes their account');
select pg_temp.as_user(1);
select public.vault_member_update((select v from got), pg_temp.who(2), null, null, true);
select public.helper_phone_set((select v from got), pg_temp.who(2), '+919876543210');
select public.vault_member_remove((select v from got), pg_temp.who(2));
reset role;
select is((select count(*)::int from public.helper_phones where vault_id = (select v from got)), 0, 'and when the person helped leaves the family');

select * from finish();
rollback;
