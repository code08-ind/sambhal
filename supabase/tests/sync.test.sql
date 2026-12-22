-- sync_push and sync_pull: docs/02_DB_DESIGN.md section 7, docs/03_API_DESIGN.md section 4.
begin;
create extension if not exists pgtap with schema extensions;

select plan(35);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.com',  '{"name":"Amit"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'member@example.com', '{"name":"Priya"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'viewer@example.com', '{"name":"Dadi"}', 'authenticated', 'authenticated');
insert into public.vaults (id, kind, name, owner_id) values
  ('10000000-0000-0000-0000-000000000001', 'family', 'Sharma family', '00000000-0000-0000-0000-00000000000a');
insert into public.vault_members (vault_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'owner'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'viewer');

create schema tests;
grant usage on schema tests to authenticated;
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
-- One change, as the API sends it
create function tests.change(t text, op text, base bigint, r jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('table', t, 'op', op, 'base_seq', base, 'row', r))
$$;
create function tests.seq_of(item uuid) returns bigint language sql security definer set search_path = '' as $$
  select server_seq from public.items where id = item
$$;
grant execute on all functions in schema tests to authenticated;

create temp table out (label text primary key, res jsonb);
grant all on out to authenticated;

-- Push: new row --------------------------------------------------------------------------------------

select tests.as_user('00000000-0000-0000-0000-00000000000a');
insert into out values ('new', public.sync_push(tests.change('items', 'upsert', 0, jsonb_build_object(
  'id', '20000000-0000-0000-0000-000000000001', 'vault_id', '10000000-0000-0000-0000-000000000001',
  'name', 'LG washing machine', 'brand', 'LG', 'price_paise', 3299000, 'source', 'scan',
  'updated_at', '2026-12-05T09:30:00Z', 'server_seq', 1, 'updated_by', '00000000-0000-0000-0000-00000000000c'))));

select is(jsonb_array_length((select res->'applied' from out where label = 'new')), 1, 'a new item is applied');
select is((select name from public.items where id = '20000000-0000-0000-0000-000000000001'), 'LG washing machine', 'the item is saved');
select is((select (res->'applied'->0->>'server_seq')::bigint from out where label = 'new'),
          tests.seq_of('20000000-0000-0000-0000-000000000001'), 'the response carries the new server_seq');
select is((select updated_by from public.items where id = '20000000-0000-0000-0000-000000000001'),
          '00000000-0000-0000-0000-00000000000a'::uuid, 'updated_by is the caller, not what the device sent');
select is((select updated_at from public.items where id = '20000000-0000-0000-0000-000000000001'),
          '2026-12-05T09:30:00Z'::timestamptz, 'the device edit time is kept');

-- Push: update from the latest version ----------------------------------------------------------------

insert into out values ('update', public.sync_push(tests.change('items', 'upsert',
  tests.seq_of('20000000-0000-0000-0000-000000000001'),
  '{"id":"20000000-0000-0000-0000-000000000001","room":"Utility area","updated_at":"2026-12-05T10:00:00Z"}')));
select is(jsonb_array_length((select res->'applied' from out where label = 'update')), 1, 'an update based on the latest version is applied');
select is((select room || '/' || name from public.items where id = '20000000-0000-0000-0000-000000000001'),
          'Utility area/LG washing machine', 'only the sent columns change');

-- Push: conflicts ----------------------------------------------------------------------------------------

-- A device that last saw an older version sends an edit made earlier than the server's: server wins
insert into out values ('stale', public.sync_push(tests.change('items', 'upsert', 1,
  '{"id":"20000000-0000-0000-0000-000000000001","room":"Kitchen","updated_at":"2026-12-05T09:45:00Z"}')));
select is((select res->'conflicts'->0->>'resolution' from out where label = 'stale'), 'server_won', 'an older edit loses');
select is((select res->'conflicts'->0->'server_row'->>'room' from out where label = 'stale'), 'Utility area',
          'the losing device gets the server row back');
select is((select room from public.items where id = '20000000-0000-0000-0000-000000000001'), 'Utility area', 'the server row is unchanged');

-- Same stale base, but edited later than the server's version: the later edit wins
insert into out values ('later', public.sync_push(tests.change('items', 'upsert', 1,
  '{"id":"20000000-0000-0000-0000-000000000001","room":"Kitchen","updated_at":"2026-12-05T11:00:00Z"}')));
select is(jsonb_array_length((select res->'applied' from out where label = 'later')), 1, 'a later edit wins even from an older base');
select is((select room from public.items where id = '20000000-0000-0000-0000-000000000001'), 'Kitchen', 'the later edit is saved');

-- Delete always wins, and an edit never brings a deleted row back
insert into out values ('delete', public.sync_push(tests.change('items', 'delete', 1,
  '{"id":"20000000-0000-0000-0000-000000000001","updated_at":"2026-12-05T08:00:00Z"}')));
select is(jsonb_array_length((select res->'applied' from out where label = 'delete')), 1, 'a delete wins even when older');
select isnt((select deleted_at from public.items where id = '20000000-0000-0000-0000-000000000001'), null, 'the row is soft-deleted');
select is((select count(*)::int from public.items where id = '20000000-0000-0000-0000-000000000001'), 1, 'the row is kept for sync');
insert into out values ('resurrect', public.sync_push(tests.change('items', 'upsert', 999999999999,
  '{"id":"20000000-0000-0000-0000-000000000001","name":"Back again","updated_at":"2026-12-05T12:00:00Z"}')));
select is((select res->'conflicts'->0->>'resolution' from out where label = 'resurrect'), 'server_won', 'an edit cannot undo a delete');
insert into out values ('delete2', public.sync_push(tests.change('items', 'delete', 0,
  '{"id":"20000000-0000-0000-0000-000000000001","updated_at":"2026-12-05T12:00:00Z"}')));
select is(jsonb_array_length((select res->'applied' from out where label = 'delete2')), 1, 'deleting twice is fine');

-- Push: rejections, one per change, batch continues ---------------------------------------------------------

insert into out values ('batch', public.sync_push(jsonb_build_array(
  jsonb_build_object('table', 'vault_members', 'op', 'upsert', 'base_seq', 0, 'row', '{"id":"20000000-0000-0000-0000-000000000009"}'),
  jsonb_build_object('table', 'coverages', 'op', 'upsert', 'base_seq', 0, 'row', jsonb_build_object(
    'id', '20000000-0000-0000-0000-000000000002', 'vault_id', '10000000-0000-0000-0000-000000000001',
    'item_id', '20000000-0000-0000-0000-000000000001', 'kind', 'warranty', 'starts_on', '2028-01-01', 'ends_on', '2027-01-01')),
  jsonb_build_object('table', 'items', 'op', 'upsert', 'base_seq', 0, 'row', jsonb_build_object(
    'id', '20000000-0000-0000-0000-000000000003', 'vault_id', '10000000-0000-0000-0000-000000000001', 'name', 'Samsung fridge')))));
select is((select res->'rejected'->0->>'code' from out where label = 'batch'), 'invalid_request', 'membership is not pushable');
select is((select res->'rejected'->1->>'code' from out where label = 'batch'), 'invalid_request', 'a coverage ending before it starts is rejected');
select is((select res->'applied'->0->>'id' from out where label = 'batch'), '20000000-0000-0000-0000-000000000003', 'the valid change in the batch is still applied');

-- Viewer can't edit; nobody can push to a vault they aren't in
select tests.as_user('00000000-0000-0000-0000-00000000000c');
insert into out values ('viewer', public.sync_push(tests.change('items', 'upsert', 999999999999,
  '{"id":"20000000-0000-0000-0000-000000000003","name":"Viewer edit","updated_at":"2026-12-05T13:00:00Z"}')));
select is((select res->'rejected'->0->>'code' from out where label = 'viewer'), 'forbidden', 'a viewer''s edit is rejected');
select tests.as_user('00000000-0000-0000-0000-00000000000b');
insert into out values ('outsider', public.sync_push(tests.change('items', 'upsert', 0, jsonb_build_object(
  'id', '20000000-0000-0000-0000-000000000003', 'vault_id', '10000000-0000-0000-0000-000000000001', 'name', 'Hijack'))));
select is((select res->'rejected'->0->>'code' from out where label = 'outsider'), 'forbidden', 'a non-member cannot write to a vault, even with a known id');
insert into out values ('profile', public.sync_push(tests.change('profiles', 'upsert', 0,
  '{"id":"00000000-0000-0000-0000-00000000000a","display_name":"Hacked"}')));
select is((select res->'rejected'->0->>'code' from out where label = 'profile'), 'forbidden', 'only your own profile can be pushed');

-- Pull --------------------------------------------------------------------------------------------------------

select tests.as_user('00000000-0000-0000-0000-00000000000c');
insert into out values ('pull', public.sync_pull(0, 500));
select ok((select res->'rows' ? 'items' from out where label = 'pull'), 'a viewer pulls the family vault''s items');
select is((select jsonb_array_length(res->'rows'->'items') from out where label = 'pull'), 2, 'including the deleted one, so devices remove it');
select is((select res->>'has_more' from out where label = 'pull'), 'false', 'everything fits in one page');

insert into out values ('page', public.sync_pull(0, 2));
select is((select res->>'has_more' from out where label = 'page'), 'true', 'a small page says there is more');
insert into out values ('page2', public.sync_pull((select (res->>'next_since')::bigint from out where label = 'page'), 500));
select is(
  (select count(*)::int from (select jsonb_object_keys(res->'rows') from out where label = 'page') k) >= 1
   and (select (res->>'next_since')::bigint from out where label = 'page2') >= (select (res->>'next_since')::bigint from out where label = 'page'),
  true, 'the next page continues from next_since');

-- Removal and joining
select tests.as_postgres();
update public.vault_members set deleted_at = now()
  where vault_id = '10000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000c';
select tests.as_user('00000000-0000-0000-0000-00000000000c');
insert into out values ('removed', public.sync_pull((select (res->>'next_since')::bigint from out where label = 'pull'), 500));
select is((select res->'removed_vaults'->>0 from out where label = 'removed'), '10000000-0000-0000-0000-000000000001',
          'a removed member is told to drop the vault');
select throws_ok($$select public.sync_pull(0, 10, '10000000-0000-0000-0000-000000000001')$$, '42501', null,
                 'a removed member cannot pull the vault');

-- Rejoining: the next pull lists the vault so the device fetches it in full
select tests.as_postgres();
update public.vault_members set deleted_at = null
  where vault_id = '10000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000c';
select tests.as_user('00000000-0000-0000-0000-00000000000c');
select is((public.sync_pull((select (res->>'next_since')::bigint from out where label = 'removed'), 500))->'joined_vaults'->>0,
          '10000000-0000-0000-0000-000000000001', 'a member who joins is told to fetch the whole vault');

-- Free plan: 100 items backed up
select tests.as_postgres();
insert into public.items (vault_id, name)
  select v.id, 'Item ' || g from public.vaults v, generate_series(1, 100) g
  where v.kind = 'personal' and v.owner_id = '00000000-0000-0000-0000-00000000000b';
select tests.as_user('00000000-0000-0000-0000-00000000000b');
insert into out values ('limit', public.sync_push(tests.change('items', 'upsert', 0, jsonb_build_object(
  'id', '20000000-0000-0000-0000-000000000101',
  'vault_id', (select id from public.vaults where kind = 'personal' and owner_id = auth.uid()), 'name', 'Item 101'))));
select is((select res->'rejected'->0->>'code' from out where label = 'limit'), 'plan_required', 'the 101st item on the free plan is not backed up');
select is((select res->'rejected'->0->'details'->>'limit' from out where label = 'limit'), '100', 'the rejection says the limit');

-- Push: a change without a time (the web dashboard) happens now, so an older offline edit can't replace it
select tests.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.items (id, vault_id, name, updated_at) values
  ('20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-000000000001', 'Iron', now() - interval '1 day');
insert into out values ('untimed', public.sync_push(tests.change('items', 'upsert', 0,
  '{"id":"20000000-0000-0000-0000-0000000000f1","store_name":"Croma"}')));
select is((select updated_at from public.items where id = '20000000-0000-0000-0000-0000000000f1'), now(), 'it gets the server''s time');
insert into out values ('offline', public.sync_push(tests.change('items', 'upsert', 1, jsonb_build_object(
  'id', '20000000-0000-0000-0000-0000000000f1', 'store_name', null, 'updated_at', now() - interval '1 minute'))));
select is((select store_name from public.items where id = '20000000-0000-0000-0000-0000000000f1'), 'Croma', 'and an older edit does not undo it');

select tests.as_postgres();
select * from finish();
rollback;
