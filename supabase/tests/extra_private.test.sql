-- Extra-private things (20261221120000_extra_private.sql)
begin;
create extension if not exists pgtap with schema extensions;
select plan(55);
-- What other tests left in this database is not counted (undone at the end)
delete from public.files_to_delete;
delete from public.files_retiring;
delete from public.file_uploads;

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'amit@example.com', '{"name":"Amit"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'priya@example.com', '{"name":"Priya"}', 'authenticated', 'authenticated');
insert into public.vaults (id, kind, name, owner_id) values
  ('10000000-0000-0000-0000-000000000009', 'family', 'Garg family', '00000000-0000-0000-0000-00000000000a');
insert into public.vault_members (vault_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-00000000000a', 'owner');
create temp table ids as select
  (select id from public.vaults where owner_id = '00000000-0000-0000-0000-00000000000a' and kind = 'personal') as mine,
  '10000000-0000-0000-0000-000000000009'::uuid as family,
  '20000000-0000-0000-0000-000000000001'::uuid as passport,
  '20000000-0000-0000-0000-000000000002'::uuid as fridge,
  'v1.c2VhbGVkLXNlYWxlZC1zZWFsZWQtc2VhbGVk' as seal;
grant select on ids to authenticated;

create schema tests;
grant usage on schema tests to authenticated;
create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant execute on all functions in schema tests to authenticated;

select tests.as_user('00000000-0000-0000-0000-00000000000a');

-- A private thing keeps no words the server can read
insert into public.items (id, vault_id, name, brand, serial_no, notes, price_paise, purchase_date, category, sealed)
  select passport, mine, 'Passport - Amit', 'Govt', 'Z1234567', 'Renew early', 150000, '2021-03-15', 'other', seal from ids;
select is((select name || '|' || coalesce(brand, '-') || coalesce(serial_no, '-') || coalesce(notes, '-')
                  || coalesce(price_paise::text, '-') || coalesce(purchase_date::text, '-')
           from public.items, ids where id = passport), 'Extra private|-----', 'only placeholders stay readable');
select is((select category from public.items, ids where id = passport), 'other', 'the kind of thing stays');
select is((select i.sealed from public.items i, ids where i.id = passport), (select seal from ids), 'and the sealed words');

-- What belongs to it must come sealed
select throws_ok($$insert into public.coverages (vault_id, item_id, kind, provider, policy_no, starts_on, ends_on)
  select mine, passport, 'warranty', 'Govt', 'P1', '2021-03-15', '2031-03-14' from ids$$,
  'P0001', 'must_be_sealed', 'a readable coverage of a private thing is refused');
insert into public.coverages (id, vault_id, item_id, kind, part_name, provider, policy_no, terms_text, starts_on, ends_on, sealed)
  select '30000000-0000-0000-0000-000000000001', mine, passport, 'part_warranty', 'Chip', 'Govt', 'P1', 'Terms',
         '2021-03-15', '2031-03-14', seal from ids;
select is((select coalesce(provider, '-') || coalesce(policy_no, '-') || coalesce(terms_text, '-') || part_name
           from public.coverages where id = '30000000-0000-0000-0000-000000000001'), '---Extra private',
          'a sealed coverage keeps its dates and kind only');
select is((select ends_on from public.coverages where id = '30000000-0000-0000-0000-000000000001'), '2031-03-14'::date,
          'so reminders still work');
select throws_ok($$insert into public.service_events (vault_id, item_id, happened_on, summary)
  select mine, passport, '2026-01-01', 'Visited' from ids$$, 'P0001', 'must_be_sealed', 'service records too');
insert into public.service_events (id, vault_id, item_id, happened_on, summary, provider, note, cost_paise, sealed)
  select '40000000-0000-0000-0000-000000000001', mine, passport, '2026-01-01', 'Visited', 'PSK', 'Note', 100, seal from ids;
select is((select summary || coalesce(provider, '-') || coalesce(note, '-') || coalesce(cost_paise::text, '-')
           from public.service_events where id = '40000000-0000-0000-0000-000000000001'), 'Extra private---',
          'a sealed service record keeps only its day');
select throws_ok($$insert into public.claims (vault_id, item_id, fault_text) select mine, passport, 'Torn' from ids$$,
  'P0001', 'must_be_sealed', 'claims too');
insert into public.claims (id, vault_id, item_id, fault_text, ticket_no, sealed)
  select '50000000-0000-0000-0000-000000000001', mine, passport, 'Torn', 'T1', seal from ids;
select is((select coalesce(fault_text, '-') || coalesce(ticket_no, '-') from public.claims
           where id = '50000000-0000-0000-0000-000000000001'), '--', 'a sealed claim keeps no words');
select throws_ok($$insert into public.claim_events (vault_id, claim_id, status, note)
  select mine, '50000000-0000-0000-0000-000000000001', 'open', 'Called' from ids$$,
  'P0001', 'must_be_sealed', 'and their events, through the claim');
select throws_ok($$insert into public.renewals (vault_id, item_id, kind, title, due_on)
  select mine, passport, 'other', 'Passport renewal', '2031-01-01' from ids$$,
  'P0001', 'must_be_sealed', 'and renewals of it');
insert into public.renewals (vault_id, item_id, kind, title, due_on, amount_paise, history, sealed)
  select mine, passport, 'other', 'Passport renewal', '2031-01-01', 150000,
         '[{"done_on":"2021-03-15","due_on":"2021-03-15","amount_paise":150000}]', seal from ids;
select is((select history::text || coalesce(amount_paise::text, '-') || title from public.renewals, ids
           where item_id = passport), '[]-Extra private', 'a sealed renewal keeps no amounts, past ones neither');
select lives_ok($$insert into public.renewals (vault_id, kind, title, due_on, sealed)
  select mine, 'other', 'Rent', '2031-01-01', null from ids$$, 'a renewal of nothing private is as before');

-- Bills: stored encrypted, so the size and fingerprint are the encrypted file's
select throws_ok($$insert into public.documents (vault_id, item_id, kind, file_key, mime_type, bytes, sha256, source)
  select mine, passport, 'other', 'x', 'application/pdf', 100, repeat('a', 64), 'scan' from ids$$,
  'P0001', 'must_be_sealed', 'a readable bill of a private thing is refused');
insert into public.documents (id, vault_id, item_id, kind, file_key, mime_type, bytes, sha256, source, extracted, sealed)
  select '60000000-0000-0000-0000-000000000001', mine, passport, 'other', 'x', 'application/pdf', 116,
         repeat('c', 64), 'scan', '{"store":"PSK"}', seal from ids;
select is((select e2e_encrypted::text || coalesce(extracted::text, '-') || upload_state
           from public.documents where id = '60000000-0000-0000-0000-000000000001'), 'true-pending',
          'a sealed bill is marked encrypted and keeps nothing read from it');

-- Not in a family vault, and no share links
select throws_ok($$update public.items set vault_id = family from ids where id = passport$$,
  'P0001', 'private_needs_personal', 'a private thing can''t go to a family vault');
select throws_ok($$insert into public.items (vault_id, name, sealed) select family, 'X', seal from ids$$,
  'P0001', 'private_needs_personal', 'nor be made in one');
select throws_ok($$select public.share_link_create(passport) from ids$$, 'P0001', 'private', 'nor shared by link');

-- A thing that becomes private: its links stop; its bills can change to the encrypted file
insert into public.items (id, vault_id, name, notes) select fridge, mine, 'LG Fridge', 'Kitchen' from ids;
insert into public.documents (id, vault_id, item_id, kind, file_key, mime_type, bytes, sha256, source)
  select '60000000-0000-0000-0000-000000000002', mine, fridge, 'invoice', 'x', 'application/pdf', 100,
         repeat('a', 64), 'scan' from ids;
reset role;
update public.documents set upload_state = 'uploaded' where id = '60000000-0000-0000-0000-000000000002';
select tests.as_user('00000000-0000-0000-0000-00000000000a');
update public.documents set sha256 = repeat('b', 64), bytes = 116 where id = '60000000-0000-0000-0000-000000000002';
select is((select sha256::text from public.documents where id = '60000000-0000-0000-0000-000000000002'), repeat('a', 64),
          'a fingerprint can''t change otherwise');
select public.share_link_create(fridge) from ids;
reset role;
select is((select count(*)::int from public.share_links, ids where item_id = fridge and revoked_at is null), 1, 'a link');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
update public.items set sealed = (select seal from ids) from ids where id = fridge;
reset role;
select is((select count(*)::int from public.share_links, ids where item_id = fridge and revoked_at is null), 0,
          'stops when the thing becomes private');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select throws_ok($$update public.documents set sha256 = repeat('b', 64)
  where id = '60000000-0000-0000-0000-000000000002'$$, 'P0001', 'must_be_sealed',
  'a readable bill of a thing now private can''t be changed');
update public.documents set sha256 = repeat('b', 64), bytes = 116, sealed = (select seal from ids)
  where id = '60000000-0000-0000-0000-000000000002';
select is((select sha256 || ' ' || bytes || ' ' || upload_state || ' ' || e2e_encrypted
           from public.documents where id = '60000000-0000-0000-0000-000000000002'),
          repeat('b', 64) || ' 116 pending true', 'but can as the bill becomes encrypted, which must then be sent again');
select matches((select file_key from public.documents where id = '60000000-0000-0000-0000-000000000002'),
  '^v/[0-9a-f-]+/d/60000000-0000-0000-0000-000000000002-[0-9a-f]{12}\.pdf$', 'under a new key');
select public.retire_files('60000000-0000-0000-0000-000000000001', array['v/other/d/x.pdf']);
select tests.as_user('00000000-0000-0000-0000-00000000000b');
select throws_ok($$select public.retire_files('60000000-0000-0000-0000-000000000002', array['x'])$$,
  '42501', null, 'nobody else can queue its files');
reset role;
select is((select count(*)::int from public.files_to_delete where file_key like '%/d/60000000-%'), 0,
          'the readable copy stays while the locked one is on its way, so the backup always has the bill');
select is((select string_agg(file_key, ' ') from public.files_retiring),
          (select format('v/%s/d/60000000-0000-0000-0000-000000000002.pdf', mine) from ids), 'it is retiring');
select ok(public.file_upload_done('60000000-0000-0000-0000-000000000002',
  (select file_key from public.documents where id = '60000000-0000-0000-0000-000000000002')), 'the locked one is in');
select is((select string_agg(file_key, ' ') || ' ' || (select count(*) from public.files_retiring)
           from public.files_to_delete where file_key like '%/d/60000000-%'),
          (select format('v/%s/d/60000000-0000-0000-0000-000000000002.pdf 0', mine) from ids),
          'and the readable copy goes at once');
select is((select count(*)::int from public.files_to_delete where file_key = 'v/other/d/x.pdf'), 0,
          'and only a document''s own keys can be queued');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
-- And back
update public.items set sealed = null, name = 'LG Fridge' from ids where id = fridge;
select is((select name from public.items, ids where id = fridge), 'LG Fridge', 'turned off, the words are readable again');

-- A sealed row takes no words without a new sealed copy: a phone that hadn't heard the thing was
-- private is refused, so it keeps its change and sends it again sealed
select throws_ok($$update public.items set store_name = 'Vijay Sales' from ids where id = passport$$,
  'P0001', 'must_be_sealed', 'words into a sealed thing are refused, not dropped');
select throws_ok($$update public.service_events set note = 'Changed'
  where id = '40000000-0000-0000-0000-000000000001'$$,
  'P0001', 'must_be_sealed', 'and into what belongs to it');
update public.items set status = 'sold' from ids where id = passport;
select is((select status || ' ' || name from public.items, ids where id = passport), 'sold Extra private',
          'its readable columns can change as before');
select is((select r->>'code' || ' ' || (r->'server_row'->>'name')
           from ids, jsonb_array_elements(public.sync_push(jsonb_build_array(jsonb_build_object(
             'table', 'items', 'op', 'upsert', 'base_seq', 0, 'base', jsonb_build_object('store_name', null),
             'row', jsonb_build_object('id', passport, 'vault_id', mine, 'store_name', 'Vijay Sales',
                                       'updated_at', now()))))->'rejected') r),
          'must_be_sealed Extra private', 'sync_push says so, with its row to merge into');

-- The server's copy of the key
select is(public.private_key_get(), null, 'no key before it is set up');
select is(public.private_key_save('v1.bG9ja2Vk', '0123456789abcdef')->>'outcome', 'saved', 'saved');
select is(public.private_key_save('v1.b3RoZXI', 'fedcba9876543210'),
          '{"outcome":"exists","key_id":"0123456789abcdef"}'::jsonb, 'a second phone can''t replace it');
select is(public.private_key_get()->>'locked', 'v1.bG9ja2Vk', 'read back');
select throws_ok('select * from public.private_keys', '42501', null, 'the table itself is closed');

-- A new phone asks (a commitment only); another phone offers; the new phone reveals; it answers
create temp table req as select public.key_request_new('CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC') as id;
grant select on req to authenticated;
select is(jsonb_array_length(public.key_requests_open()), 1, 'the other phone sees it');
select is(public.key_request_get((select id from req))->>'state', 'waiting', 'waiting');
select is(public.key_request_reveal((select id from req), 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
          'NNNNNNNNNNNNNNNNNNNNNN'), false, 'nothing is revealed before an offer');
select is(public.key_request_answer((select id from req), 'v1.Ym94'), false, 'nor answered');
select tests.as_user('00000000-0000-0000-0000-00000000000b');
select is(public.key_request_offer((select id from req), 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
          'OOOOOOOOOOOOOOOOOOOOOO'), false, 'nobody else can offer');
select is(public.key_request_get((select id from req))->>'state', 'expired', 'or read it');
select throws_ok($$select public.key_request_new('CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC')$$,
  'P0001', 'not_set_up', 'only an account with a key can ask');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.key_request_offer((select id from req), 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
          'OOOOOOOOOOOOOOOOOOOOOO'), true, 'the person''s other phone offers');
select is(public.key_request_offer((select id from req), 'DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD',
          'PPPPPPPPPPPPPPPPPPPPPP'), false, 'only once');
select is(public.key_request_get((select id from req)) - 'answer_box',
          '{"state":"offered","offer_public":"BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB","offer_nonce":"OOOOOOOOOOOOOOOOOOOOOO"}'::jsonb,
          'the new phone gets the offer');
select is(public.key_request_reveal((select id from req), 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
          'NNNNNNNNNNNNNNNNNNNNNN'), true, 'and reveals its key');
select is((select r->>'public_key' || ' ' || (r->>'nonce') from jsonb_array_elements(public.key_requests_open()) r),
          'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA NNNNNNNNNNNNNNNNNNNNNN', 'which the other phone sees');
select is(public.key_request_answer((select id from req), 'v1.Ym94'), true, 'and answers');
select is(public.key_request_get((select id from req))->>'state' || ' ' ||
          (public.key_request_get((select id from req))->>'answer_box'),
          'answered v1.Ym94', 'and the new phone gets the answer');

select * from finish();
rollback;
