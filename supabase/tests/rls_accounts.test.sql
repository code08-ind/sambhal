-- Profiles, vaults, membership, plan, server-only tables and anonymous access.
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.com',    '{"name":"Amit"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'member@example.com',   '{"name":"Priya"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000d', 'outsider@example.com', '{}', 'authenticated', 'authenticated');
insert into public.vaults (id, kind, name, owner_id) values
  ('10000000-0000-0000-0000-000000000001', 'family', 'Sharma family', '00000000-0000-0000-0000-00000000000a');
insert into public.vault_members (vault_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'owner'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'member');

create schema tests;
grant usage on schema tests to authenticated, anon;
create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
grant execute on all functions in schema tests to authenticated, anon;

-- New user setup (handle_new_user) -----------------------------------------------------------------

select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
          'Amit', 'new user gets a profile named from sign-up data');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000d'),
          'outsider', 'without a name, the profile uses the email''s local part');
select is((select count(*)::int from public.vaults v join public.vault_members m on m.vault_id = v.id
           where v.kind = 'personal' and m.user_id = '00000000-0000-0000-0000-00000000000a' and m.role = 'owner'),
          1, 'new user owns one personal vault');
select is((select plan::text from public.entitlements where user_id = '00000000-0000-0000-0000-00000000000a'),
          'free', 'new user starts on the free plan');
select throws_ok(
  $$insert into public.vaults (kind, name, owner_id) values ('personal', 'Second', '00000000-0000-0000-0000-00000000000a')$$,
  '23505', null, 'a user cannot have two personal vaults');

-- Profiles -----------------------------------------------------------------------------------------

select tests.as_user('00000000-0000-0000-0000-00000000000b');
select results_eq(
  $$select display_name from public.profiles order by display_name$$,
  array['Amit', 'Priya'],
  'member sees themselves and co-members, not other users');
select lives_ok($$update public.profiles set language = 'hi' where id = auth.uid()$$, 'user can edit their own profile');
select is((select language from public.profiles where id = '00000000-0000-0000-0000-00000000000b'), 'hi', 'the edit is saved');
update public.profiles set display_name = 'Hacked' where id = '00000000-0000-0000-0000-00000000000a';
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
          'Amit', 'user cannot edit a co-member''s profile');
select throws_ok($$delete from public.profiles where id = auth.uid()$$, '42501', null, 'user cannot delete their profile row');

-- Vaults and membership ----------------------------------------------------------------------------

select is((select count(*)::int from public.vaults), 2, 'member sees their personal vault and the family vault');
select throws_ok(
  $$insert into public.vault_members (vault_id, user_id, role)
    values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000d', 'viewer')$$,
  '42501', null, 'member cannot add people to a vault directly');
select throws_ok(
  $$update public.vault_members set role = 'owner' where user_id = auth.uid()$$,
  '42501', null, 'member cannot change their own role');
select throws_ok(
  $$insert into public.vaults (kind, name, owner_id) values ('family', 'Mine', auth.uid())$$,
  '42501', null, 'vaults are created through functions, not directly');
select is((select count(*)::int from public.entitlements), 1, 'user sees only their own plan');
select throws_ok($$update public.entitlements set plan = 'family'$$, '42501', null, 'user cannot change their plan');

select tests.as_user('00000000-0000-0000-0000-00000000000d');
select is((select count(*)::int from public.vault_members where vault_id = '10000000-0000-0000-0000-000000000001'),
          0, 'non-member cannot see a vault''s members');

-- Server-only tables -----------------------------------------------------------------------------------

select throws_ok($$select * from public.reminders$$, '42501', null, 'reminders are server-only');
select throws_ok($$select * from public.vault_invites$$, '42501', null, 'invites are server-only');
select throws_ok($$select * from public.audit_log$$, '42501', null, 'the audit log is server-only');

-- Anonymous (signed-out) callers -------------------------------------------------------------------------

select tests.as_anon();
select throws_ok($$select * from public.items$$, '42501', null, 'signed-out callers cannot read items');
select throws_ok($$select * from public.warranty_defaults$$, '42501', null, 'signed-out callers cannot read reference data');

select * from finish();
rollback;
