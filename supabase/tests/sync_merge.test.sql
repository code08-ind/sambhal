-- sync_push with `base`: changes to different fields both stay (20261220100000_sync_merge.sql).
begin;
create extension if not exists pgtap with schema extensions;

select plan(27);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.com',  '{"name":"Amit"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'member@example.com', '{"name":"Priya"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'viewer@example.com', '{"name":"Dadi"}', 'authenticated', 'authenticated');
insert into public.vaults (id, kind, name, owner_id) values
  ('10000000-0000-0000-0000-000000000001', 'family', 'Sharma family', '00000000-0000-0000-0000-00000000000a');
insert into public.vault_members (vault_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'owner'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'member'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'viewer');

create schema tests;
grant usage on schema tests to authenticated;
create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
-- One change to a row last seen at an old version, as the API sends it
create function tests.push(t text, r jsonb, base jsonb, op text default 'upsert') returns jsonb language sql as $$
  select public.sync_push(jsonb_build_array(jsonb_build_object('table', t, 'op', op, 'base_seq', 1, 'row', r, 'base', base)))
$$;
grant execute on all functions in schema tests to authenticated;
create temp table out (label text primary key, res jsonb);
grant all on out to authenticated;
create temp table ids as select '20000000-0000-0000-0000-000000000001'::uuid as item,
  '30000000-0000-0000-0000-000000000001'::uuid as cov, '10000000-0000-0000-0000-000000000001'::uuid as vault;
grant select on ids to authenticated;

select tests.as_user('00000000-0000-0000-0000-00000000000a');
select public.sync_push(jsonb_build_array(
  jsonb_build_object('table', 'items', 'op', 'upsert', 'base_seq', 0, 'row', jsonb_build_object(
    'id', item, 'vault_id', vault, 'name', 'Fridge', 'purchase_date', '2026-01-01', 'updated_at', '2026-12-05T09:00:00Z')),
  jsonb_build_object('table', 'coverages', 'op', 'upsert', 'base_seq', 0, 'row', jsonb_build_object(
    'id', cov, 'vault_id', vault, 'item_id', item, 'kind', 'warranty', 'starts_on', '2026-01-01', 'ends_on', '2027-01-01',
    'reminder_offsets', '[30,7]'::jsonb, 'updated_at', '2026-12-05T09:00:00Z')))) from ids;

-- Amit changes the room at 10:00. Priya, offline since 9:00, changed the notes at 9:30 and at 11:00.
select tests.push('items', jsonb_build_object('id', item, 'name', 'Fridge', 'room', 'Kitchen', 'notes', null,
  'updated_at', '2026-12-05T10:00:00Z'), '{"room":null}') from ids;

select tests.as_user('00000000-0000-0000-0000-00000000000b');
insert into out select 'earlier', tests.push('items', jsonb_build_object('id', item, 'name', 'Fridge', 'room', null,
  'notes', 'Makes a noise', 'updated_at', '2026-12-05T09:30:00Z'), '{"notes":null}') from ids;
select is((select room || '/' || notes from public.items, ids where id = item), 'Kitchen/Makes a noise',
          'an earlier edit to another field is kept, and so is the later one');
select is((select res->'applied'->0->'server_row'->>'room' from out where label = 'earlier'), 'Kitchen',
          'the answer carries the other person''s change');
select is((select (res->'applied'->0->>'server_seq')::bigint from out where label = 'earlier'),
          (select server_seq from public.items, ids where id = item), 'with the new server_seq');
select ok((select not (res->'applied'->0 ? 'lost') from out where label = 'earlier'), 'nothing was lost');
select is((select updated_at from public.items, ids where id = item), '2026-12-05T10:00:00Z'::timestamptz,
          'the row''s time does not go back');

select tests.push('items', jsonb_build_object('id', item, 'name', 'Fridge', 'room', null,
  'brand', 'LG', 'updated_at', '2026-12-05T11:00:00Z'), '{"brand":null}') from ids;
select is((select room || '/' || notes || '/' || brand from public.items, ids where id = item), 'Kitchen/Makes a noise/LG',
          'a later edit leaves the other fields alone, though the device still had old ones');

-- The same field: the later edit wins, the other changes stay
insert into out select 'partly', tests.push('items', jsonb_build_object('id', item, 'room', 'Balcony', 'model', 'GL-1',
  'updated_at', '2026-12-05T09:45:00Z'), '{"room":null,"model":null}') from ids;
select is((select room || '/' || model from public.items, ids where id = item), 'Kitchen/GL-1',
          'the same field keeps the later edit; a field only one person changed is saved');
select is((select res->'applied'->0->'lost' from out where label = 'partly'), '["room"]'::jsonb, 'the answer names what lost');

insert into out select 'lost', tests.push('items', jsonb_build_object('id', item, 'room', 'Balcony',
  'updated_at', '2026-12-05T09:45:00Z'), '{"room":null}') from ids;
select is((select res->'conflicts'->0->>'resolution' from out where label = 'lost'), 'server_won', 'if everything lost, it is a conflict as before');

select tests.push('items', jsonb_build_object('id', item, 'room', 'Store room', 'updated_at', '2026-12-05T12:00:00Z'),
  '{"room":null}') from ids;
select is((select room from public.items, ids where id = item), 'Store room', 'a later edit to the same field wins');

-- Sent again because the answer never arrived
insert into out select 'again', tests.push('items', jsonb_build_object('id', item, 'room', 'Store room',
  'updated_at', '2026-12-05T12:00:00Z'), '{"room":null}') from ids;
select is((select jsonb_array_length(res->'applied') from out where label = 'again'), 1, 'the same change again is accepted');
select is((select res->'applied'->0->'server_row'->>'brand' from out where label = 'again'), 'LG', 'and brings the row');

-- Changed and changed back: nothing to say
insert into out select 'back', tests.push('items', jsonb_build_object('id', item, 'room', null,
  'updated_at', '2026-12-05T13:00:00Z'), '{"room":null}') from ids;
select is((select room from public.items, ids where id = item), 'Store room', 'a field changed and changed back is not a change');

-- Values are compared as the table's types
select tests.push('items', jsonb_build_object('id', item, 'archived_at', '2026-12-05T13:00:00Z', 'updated_at', '2026-12-05T13:00:00Z'),
  '{"archived_at":null}') from ids;
insert into out select 'times', tests.push('items', jsonb_build_object('id', item, 'archived_at', null,
  'updated_at', '2026-12-05T12:30:00Z'), '{"archived_at":"2026-12-05T18:30:00+05:30"}') from ids;
select is((select archived_at from public.items, ids where id = item), null, 'the same time written differently is the same value');

-- Fields that belong together
select tests.push('coverages', jsonb_build_object('id', cov, 'starts_on', '2026-06-01', 'ends_on', '2027-01-01',
  'reminder_offsets', '[30,7]'::jsonb, 'updated_at', '2026-12-05T10:00:00Z'), '{"starts_on":"2026-01-01"}') from ids;
insert into out select 'dates', tests.push('coverages', jsonb_build_object('id', cov, 'starts_on', '2026-01-01', 'ends_on', '2026-03-01',
  'reminder_offsets', '[15]'::jsonb, 'updated_at', '2026-12-05T11:00:00Z'), '{"ends_on":"2027-01-01","reminder_offsets":[30,7]}') from ids;
select is((select starts_on || '/' || ends_on from public.coverages, ids where id = cov), '2026-01-01/2026-03-01',
          'a start from one person and an end from another are never mixed: the later pair is kept');
select is((select reminder_offsets::int[] from public.coverages, ids where id = cov), array[15], 'lists merge like other fields');
insert into out select 'dates2', tests.push('coverages', jsonb_build_object('id', cov, 'starts_on', '2025-01-01', 'ends_on', '2027-01-01',
  'provider', 'LG', 'updated_at', '2026-12-05T10:30:00Z'), '{"starts_on":"2026-01-01","provider":null}') from ids;
select is((select starts_on || '/' || ends_on || '/' || provider from public.coverages, ids where id = cov), '2026-01-01/2026-03-01/LG',
          'an earlier pair loses as a whole; the rest is saved');
select is((select res->'applied'->0->'lost' from out where label = 'dates2'), '["starts_on"]'::jsonb, 'only what was changed counts as lost');

-- What `base` can't do
insert into out select 'sneaky', tests.push('items', jsonb_build_object('id', item, 'name', 'Fridge',
  'vault_id', '10000000-0000-0000-0000-000000000009', 'created_by', '00000000-0000-0000-0000-00000000000b',
  'updated_at', '2026-12-05T14:00:00Z'), '{"vault_id":null,"created_by":null,"server_seq":0,"deleted_at":"2026-01-01T00:00:00Z","nope":1}') from ids;
select is((select vault_id from public.items, ids where id = item), '10000000-0000-0000-0000-000000000001'::uuid, 'the vault cannot be changed this way');
select is((select created_by from public.items, ids where id = item), '00000000-0000-0000-0000-00000000000a'::uuid, 'nor who added it');
insert into out select 'badvalue', tests.push('items', jsonb_build_object('id', item, 'purchase_date', 'someday',
  'updated_at', '2026-12-05T14:00:00Z'), '{"purchase_date":"2026-01-01"}') from ids;
select is((select res->'rejected'->0->>'code' from out where label = 'badvalue'), 'invalid_request', 'a wrong value is refused');
insert into out select 'badbase', tests.push('items', jsonb_build_object('id', item, 'store_name', 'Croma',
  'updated_at', '2026-12-05T14:00:00Z'), '[1]') from ids;
select is((select store_name from public.items, ids where id = item), 'Croma', 'a base that is not an object counts as none');

select tests.as_user('00000000-0000-0000-0000-00000000000c');
insert into out select 'viewer', tests.push('items', jsonb_build_object('id', item, 'notes', 'Viewer',
  'updated_at', '2026-12-05T15:00:00Z'), '{"notes":"Makes a noise"}') from ids;
select is((select res->'rejected'->0->>'code' from out where label = 'viewer'), 'forbidden', 'a viewer still can''t edit');

-- A new row, and a deleted one
select tests.as_user('00000000-0000-0000-0000-00000000000b');
insert into out select 'new', tests.push('items', jsonb_build_object('id', '20000000-0000-0000-0000-000000000002', 'vault_id', vault,
  'name', 'TV', 'room', 'Hall', 'updated_at', '2026-12-05T15:00:00Z'), '{"room":null}') from ids;
select is((select name || '/' || room from public.items where id = '20000000-0000-0000-0000-000000000002'), 'TV/Hall',
          'a row the server doesn''t have is added whole');
select tests.push('items', jsonb_build_object('id', item, 'updated_at', '2026-12-05T09:00:00Z'), null, 'delete') from ids;
insert into out select 'deleted', tests.push('items', jsonb_build_object('id', item, 'notes', 'Still here?',
  'updated_at', '2026-12-05T16:00:00Z'), '{"notes":"Makes a noise"}') from ids;
select is((select res->'conflicts'->0->>'resolution' from out where label = 'deleted'), 'server_won', 'an edit does not undo a delete');
select isnt((select deleted_at from public.items, ids where id = item), null, 'the item stays deleted');
select throws_ok('set local role anon; select public.sync_merge(''items'', ''{}'', ''{}'', ''{}'', true)', '42501', null,
  'not for people who are not signed in');

select * from finish();
rollback;
