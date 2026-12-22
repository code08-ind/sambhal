-- File backup: who may upload, the space each plan has, and what gets deleted (20261220120000_file_backup.sql).
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);
-- What other tests left in this database is not counted (undone at the end)
delete from public.files_to_delete;
delete from public.files_retiring;
delete from public.file_uploads;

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
insert into public.items (id, vault_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Fridge');

create schema tests;
grant usage on schema tests to authenticated, service_role;
create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.as_role(r text) returns void language plpgsql as $$
begin
  perform set_config('role', r, true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function tests.doc(n int) returns uuid language sql immutable as $$
  select ('30000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;
create function tests.add(n int, size int, state text default 'pending') returns void language sql as $$
  insert into public.documents (id, vault_id, item_id, file_key, mime_type, bytes, sha256, source, upload_state)
  values (tests.doc(n), '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
          'v/10000000-0000-0000-0000-000000000001/d/' || tests.doc(n) || '.pdf', 'application/pdf', size,
          lpad(n::text, 64, '0'), 'upload', state)
$$;
grant execute on all functions in schema tests to authenticated, service_role;

select tests.add(1, 1000);

-- Who may ------------------------------------------------------------------------------------------------

select tests.as_user('00000000-0000-0000-0000-00000000000c');
select is(public.file_upload_start(tests.doc(1))->>'outcome', 'not_found', 'a viewer can''t upload');
select tests.as_user('00000000-0000-0000-0000-00000000000b');
select is(public.file_upload_start(tests.doc(1)) - 'sha256',
  jsonb_build_object('outcome', 'ok', 'mime_type', 'application/pdf', 'bytes', 1000,
                     'file_key', 'v/10000000-0000-0000-0000-000000000001/d/' || tests.doc(1) || '.pdf'),
  'a member can, and gets what the row says');
select is(public.file_upload_start(tests.doc(1))->>'outcome', 'ok', 'asking again is fine');
select is((public.storage_usage()->>'used')::bigint, 0::bigint, 'the member''s own space is untouched');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.storage_usage(), jsonb_build_object('used', 1000, 'limit', 1073741824),
          'the owner''s counts it once, from the start');
select is(public.file_upload_start(tests.doc(99))->>'outcome', 'not_found', 'no such document');
select throws_ok('select * from public.file_uploads', '42501', null, 'uploads under way are the server''s business');
select throws_ok('select public.file_upload_done(tests.doc(1), ''x'')', '42501', null, 'nobody can say a file arrived');
select throws_ok('select public.files_to_remove()', '42501', null, 'or list files to delete');
select throws_ok('select * from public.storage_held(''00000000-0000-0000-0000-00000000000b'')', '42501', null,
                 'or look up someone else''s space');

-- Arrived ------------------------------------------------------------------------------------------------

select tests.as_role('service_role');
select is(public.file_upload_done(tests.doc(1), 'v/other.pdf'), false, 'a key the row doesn''t have is refused');
create temp table before as select server_seq, updated_at from public.documents where id = tests.doc(1);
select is(public.file_upload_done(tests.doc(1), (select file_key from public.documents where id = tests.doc(1))), true, 'the file is there');
select is((select upload_state from public.documents where id = tests.doc(1)), 'uploaded', 'the document says so');
select ok((select d.server_seq > b.server_seq and d.updated_at = b.updated_at from public.documents d, before b where d.id = tests.doc(1)),
          'other phones hear of it, and it doesn''t count as an edit');
select is((select count(*)::int from public.file_uploads where document_id = tests.doc(1)), 0, 'the upload is over');
select is(public.file_upload_done(tests.doc(1), (select file_key from public.documents where id = tests.doc(1))), true, 'told twice is fine');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.file_upload_start(tests.doc(1))->>'outcome', 'uploaded', 'nothing left to upload');

-- Space --------------------------------------------------------------------------------------------------

select tests.as_role('postgres');
select tests.add(n, 20971520, 'uploaded') from generate_series(100, 150) n;  -- 51 x 20 MB
select tests.add(2, 4200000);
select tests.add(3, 1000000);
select tests.as_user('00000000-0000-0000-0000-00000000000b');
select is(public.file_upload_start(tests.doc(2)) - 'used', jsonb_build_object('outcome', 'storage_full', 'limit', 1073741824, 'mine', false),
          'full: the member is told it is the owner''s space');
select is(public.file_upload_start(tests.doc(3))->>'outcome', 'ok', 'a smaller file still fits');
select tests.as_role('postgres');
update public.documents set deleted_at = now() where id = tests.doc(100);
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.file_upload_start(tests.doc(2))->>'outcome', 'ok', 'deleting a bill makes room at once');
select tests.as_role('postgres');
update public.entitlements set plan = 'plus' where user_id = '00000000-0000-0000-0000-00000000000a';
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is((public.storage_usage()->>'limit')::bigint, 5368709120, 'Plus has 5 GB');
select tests.as_role('postgres');
update public.entitlements set plan = 'free' where user_id = '00000000-0000-0000-0000-00000000000a';
update public.documents set deleted_at = now() where id between tests.doc(101) and tests.doc(150);
select tests.add(n, 20971520, 'uploaded') from generate_series(200, 250) n;
update public.documents set deleted_at = now() where id between tests.doc(200) and tests.doc(250);
select tests.add(4, 10000000);
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.file_upload_start(tests.doc(4))->>'outcome', 'storage_full', 'filling and deleting over and over has an end');

-- Moving -------------------------------------------------------------------------------------------------

select tests.as_role('postgres');
create temp table mine as select id from public.vaults where owner_id = '00000000-0000-0000-0000-00000000000a' and kind = 'personal';
grant select on mine to authenticated, service_role;
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select public.item_move('20000000-0000-0000-0000-000000000001', (select id from mine));
select is((select file_key from public.documents where id = tests.doc(1)),
          'v/10000000-0000-0000-0000-000000000001/d/' || tests.doc(1) || '.pdf', 'a file in storage keeps its key when its thing moves');
select is(public.file_upload_start(tests.doc(3))->>'file_key', 'v/' || (select id from mine) || '/d/' || tests.doc(3) || '.pdf',
          'one still on its way gets a new one');
select tests.as_role('postgres');
select ok(exists (select 1 from public.files_to_delete where file_key = 'v/10000000-0000-0000-0000-000000000001/d/' || tests.doc(3) || '.pdf'),
          'and what may have arrived under the old one is deleted');

-- Cleaning up --------------------------------------------------------------------------------------------

delete from public.files_to_delete;
update public.file_uploads set started_at = now() - interval '2 days' where document_id = tests.doc(3);
insert into public.files_to_delete (file_key) select file_key from public.documents where id = tests.doc(1);
select tests.as_role('service_role');
select results_eq('select public.files_to_remove()', format('values (%L)', 'v/' || (select id from mine) || '/d/' || tests.doc(3) || '.pdf'),
                  'an upload given up is deleted; a living bill''s file never is');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.file_upload_start(tests.doc(3))->>'outcome', 'wait', 'no new upload under a key about to be deleted');
select tests.as_role('service_role');
select public.files_removed(array(select public.files_to_remove()));
select is((select count(*)::int from public.files_to_delete), 0, 'done');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.file_upload_start(tests.doc(3))->>'outcome', 'ok', 'now it can be uploaded again');
select tests.as_role('anon');
select throws_ok('select public.file_upload_start(tests.doc(1))', '42501', null, 'not for people who are not signed in');

select * from finish();
rollback;
