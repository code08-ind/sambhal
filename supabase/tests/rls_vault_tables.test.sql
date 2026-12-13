-- Row-level security on every vault-scoped table, as non-member, viewer, member and owner
-- (docs/02_DB_DESIGN.md section 5; docs/Progress.md Phase 1 "Test").
begin;
create extension if not exists pgtap with schema extensions;

select plan(89);

-- Fixture (as the postgres superuser) --------------------------------------------------------

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.com',    '{"name":"Amit"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'member@example.com',   '{"name":"Priya"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'viewer@example.com',   '{"name":"Dadi"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000d', 'outsider@example.com', '{}', 'authenticated', 'authenticated');

insert into public.vaults (id, kind, name, owner_id) values
  ('10000000-0000-0000-0000-000000000001', 'family', 'Sharma family', '00000000-0000-0000-0000-00000000000a');
insert into public.vault_members (vault_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'owner'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'member'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'viewer');

-- One row in every vault table, in the family vault
insert into public.items (id, vault_id, name, brand) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'LG washing machine', 'LG');
insert into public.renewals (id, vault_id, kind, title, due_on) values
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'puc', 'Car PUC', '2026-12-16');
insert into public.documents (id, vault_id, item_id, file_key, mime_type, bytes, sha256, source) values
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   'v/x/d/y.pdf', 'application/pdf', 1000, repeat('a', 64), 'scan');
insert into public.coverages (id, vault_id, item_id, kind, starts_on, ends_on) values
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   'warranty', '2026-11-28', '2028-11-27');
insert into public.service_events (id, vault_id, item_id, happened_on, summary) values
  ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '2026-12-01', 'Installation');
insert into public.claims (id, vault_id, item_id) values
  ('20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001');
insert into public.claim_events (id, vault_id, claim_id, status) values
  ('20000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000006', 'open');

-- Helpers --------------------------------------------------------------------------------------

create schema tests;
grant usage on schema tests to authenticated, anon;

-- Act as a signed-in user for the rest of the transaction (or until the next call)
create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function tests.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- A valid new row for each table, in the given vault, pointing at the fixture rows
create function tests.insert_sql(t text, vault uuid) returns text language sql immutable as $$
  select format(case t
    when 'items' then 'insert into public.items (vault_id, name) values (%L, ''Test item'')'
    when 'renewals' then 'insert into public.renewals (vault_id, kind, title, due_on) values (%L, ''other'', ''Test'', ''2027-01-01'')'
    when 'documents' then 'insert into public.documents (vault_id, item_id, file_key, mime_type, bytes, sha256, source) values (%L, ''20000000-0000-0000-0000-000000000001'', ''k'', ''image/jpeg'', 10, md5(random()::text) || md5(random()::text), ''upload'')'
    when 'coverages' then 'insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on) values (%L, ''20000000-0000-0000-0000-000000000001'', ''amc'', ''2027-01-01'', ''2028-01-01'')'
    when 'service_events' then 'insert into public.service_events (vault_id, item_id, happened_on, summary) values (%L, ''20000000-0000-0000-0000-000000000001'', ''2027-01-01'', ''Service'')'
    when 'claims' then 'insert into public.claims (vault_id, item_id) values (%L, ''20000000-0000-0000-0000-000000000001'')'
    when 'claim_events' then 'insert into public.claim_events (vault_id, claim_id, status) values (%L, ''20000000-0000-0000-0000-000000000006'', ''resolved'')'
  end, vault)
$$;

-- For each vault table: can this user read, update, insert, and (never) delete?
create function tests.check_vault_tables(who text, can_read boolean, can_write boolean)
returns setof text language plpgsql as $$
declare
  t text;
  n int;
  state text;
  fam constant uuid := '10000000-0000-0000-0000-000000000001';
begin
  foreach t in array array['items','documents','coverages','renewals','service_events','claims','claim_events'] loop
    execute format('select count(*) from public.%I where vault_id = $1', t) using fam into n;
    return next is(n > 0, can_read, format('%s %s read %s', who, case when can_read then 'can' else 'cannot' end, t));

    execute format('update public.%I set updated_at = updated_at where vault_id = $1', t) using fam;
    get diagnostics n = row_count;
    return next is(n > 0, can_write, format('%s %s update %s', who, case when can_write then 'can' else 'cannot' end, t));

    if can_write then
      return next lives_ok(tests.insert_sql(t, fam), format('%s can insert into %s', who, t));
    else
      -- Refused by RLS (42501) or, for rows pointing at rows the caller can't see, by guard_vault_scope (23514)
      begin
        execute tests.insert_sql(t, fam);
        state := 'none';
      exception when others then
        state := sqlstate;
      end;
      return next ok(state in ('42501', '23514'), format('%s cannot insert into %s (got %s)', who, t, state));
    end if;
  end loop;
end $$;
-- Looks up a personal vault without RLS, so a test can aim at a vault the caller can't see
create function tests.personal_vault(uid uuid) returns uuid language sql stable security definer
set search_path = '' as $$
  select id from public.vaults where kind = 'personal' and owner_id = uid and deleted_at is null
$$;
grant execute on all functions in schema tests to authenticated, anon;

-- Owner, member, viewer, non-member: 7 tables x 3 checks each --------------------------------------

select tests.as_user('00000000-0000-0000-0000-00000000000a');
select * from tests.check_vault_tables('owner', true, true);

select tests.as_user('00000000-0000-0000-0000-00000000000b');
select * from tests.check_vault_tables('member', true, true);

select tests.as_user('00000000-0000-0000-0000-00000000000c');
select * from tests.check_vault_tables('viewer', true, false);

select tests.as_user('00000000-0000-0000-0000-00000000000d');
select * from tests.check_vault_tables('non-member', false, false);

-- No hard deletes for anyone (soft delete only) ----------------------------------------------------

select tests.as_user('00000000-0000-0000-0000-00000000000a');
select throws_ok('delete from public.items', '42501', null, 'owner cannot hard-delete items');
select lives_ok($$update public.items set deleted_at = now() where name = 'Test item'$$, 'owner can soft-delete an item');

-- Rows stay in the vault of the rows they point to ----------------------------------------------------

select tests.as_user('00000000-0000-0000-0000-00000000000b');
select throws_ok(
  $$insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on)
    select v.id, '20000000-0000-0000-0000-000000000001', 'warranty', '2027-01-01', '2028-01-01'
    from public.vaults v where v.kind = 'personal' and v.owner_id = '00000000-0000-0000-0000-00000000000b'$$,
  '23514', null, 'member cannot attach a coverage in their own vault to a family item');
select throws_ok(
  $$update public.items set vault_id = (select id from public.vaults where kind = 'personal'
      and owner_id = '00000000-0000-0000-0000-00000000000b')
    where id = '20000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'member cannot move an item to another vault directly');

-- Outsider cannot plant rows in someone else's personal vault --------------------------------------
select tests.as_user('00000000-0000-0000-0000-00000000000d');
select throws_ok(
  format('insert into public.items (vault_id, name) values (%L, ''Planted'')',
         tests.personal_vault('00000000-0000-0000-0000-00000000000a')),
  '42501', null, 'non-member cannot insert into another user''s personal vault');

select * from finish();
rollback;
